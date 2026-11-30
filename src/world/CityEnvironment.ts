import * as THREE from 'three';
import { CircuitTrack } from '../track/CircuitTrack';

function createRoadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Dark futuristic asphalt
  ctx.fillStyle = '#111522';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle surface grain
  for (let i = 0; i < 3000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 16 + Math.floor(Math.random() * 18);
    ctx.fillStyle = `rgb(${v},${v + 4},${v + 12})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Neon cyan & magenta edge lines
  ctx.fillStyle = '#00f0ff';
  ctx.fillRect(10, 0, 12, 512);
  ctx.fillStyle = '#ff2a85';
  ctx.fillRect(490, 0, 12, 512);

  // Dashed lane dividers
  ctx.fillStyle = 'rgba(200, 230, 255, 0.45)';
  for (let y = 0; y < 512; y += 64) {
    ctx.fillRect(170, y + 8, 5, 36);
    ctx.fillRect(337, y + 8, 5, 36);
  }

  // Center double-cyan guide
  ctx.fillStyle = 'rgba(0, 240, 255, 0.35)';
  ctx.fillRect(252, 0, 8, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function createWindowTexture(accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, 128, 256);

  for (let y = 8; y < 248; y += 14) {
    for (let x = 8; x < 120; x += 16) {
      const lit = Math.random();
      if (lit > 0.45) {
        ctx.fillStyle = lit > 0.88 ? accentHex : '#1b3554';
        ctx.fillRect(x, y, 10, 7);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createStartLineTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const cols = 16;
  const rows = 4;
  const cw = 512 / cols;
  const ch = 128 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#0b0e18';
      ctx.fillRect(c * cw, r * ch, cw, ch);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

export class CityEnvironment {
  public readonly group = new THREE.Group();

  constructor(track: CircuitTrack) {
    this.buildGroundPlane();
    this.buildRoadRibbon(track);
    this.buildStartGantry(track);
    this.buildBoostPads(track);
    this.buildTunnelArches(track);
    this.buildOverpassPillars(track);
    this.buildStreetlights(track);
    this.buildSkyscrapers(track);
  }

  private buildGroundPlane(): void {
    const groundGeo = new THREE.PlaneGeometry(12000, 12000);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x050811,
      roughness: 0.92,
      metalness: 0.15,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.25;
    this.group.add(ground);
  }

  private buildRoadRibbon(track: CircuitTrack): void {
    const samples = track.samples;
    const count = samples.length;
    const halfW = track.halfWidth;

    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    const barrierPositions: number[] = [];
    const barrierIndices: number[] = [];

    for (let i = 0; i <= count; i++) {
      const s = samples[i % count];
      const vCoord = (i / count) * (track.totalLength / 24);

      const left = s.position.clone().addScaledVector(s.right, -halfW);
      const right = s.position.clone().addScaledVector(s.right, halfW);

      positions.push(left.x, left.y + 0.02, left.z);
      positions.push(right.x, right.y + 0.02, right.z);

      normals.push(0, 1, 0, 0, 1, 0);
      uvs.push(0, vCoord, 1, vCoord);

      // Low barrier walls on both sides
      const bLeftBottom = s.position.clone().addScaledVector(s.right, -(halfW + 0.4));
      const bLeftTop = bLeftBottom.clone().add(new THREE.Vector3(0, 1.1, 0));
      const bRightBottom = s.position.clone().addScaledVector(s.right, halfW + 0.4);
      const bRightTop = bRightBottom.clone().add(new THREE.Vector3(0, 1.1, 0));

      barrierPositions.push(
        bLeftBottom.x, bLeftBottom.y, bLeftBottom.z,
        bLeftTop.x, bLeftTop.y, bLeftTop.z,
        bRightBottom.x, bRightBottom.y, bRightBottom.z,
        bRightTop.x, bRightTop.y, bRightTop.z
      );

      if (i < count) {
        const base = i * 2;
        indices.push(base, base + 1, base + 2);
        indices.push(base + 1, base + 3, base + 2);

        const bBase = i * 4;
        // Left barrier quad
        barrierIndices.push(bBase, bBase + 1, bBase + 4, bBase + 1, bBase + 5, bBase + 4);
        // Right barrier quad
        barrierIndices.push(bBase + 2, bBase + 6, bBase + 3, bBase + 3, bBase + 6, bBase + 7);
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    roadGeo.setIndex(indices);

    const roadMat = new THREE.MeshStandardMaterial({
      map: createRoadTexture(),
      roughness: 0.55,
      metalness: 0.25,
    });
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    this.group.add(roadMesh);

    const barrierGeo = new THREE.BufferGeometry();
    barrierGeo.setAttribute('position', new THREE.Float32BufferAttribute(barrierPositions, 3));
    barrierGeo.setIndex(barrierIndices);
    barrierGeo.computeVertexNormals();
    const barrierMat = new THREE.MeshStandardMaterial({
      color: 0x162038,
      emissive: 0x071a33,
      roughness: 0.4,
      metalness: 0.6,
      side: THREE.DoubleSide,
    });
    this.group.add(new THREE.Mesh(barrierGeo, barrierMat));
  }

  private buildStartGantry(track: CircuitTrack): void {
    const startSample = track.getSampleAtT(0);
    const gantry = new THREE.Group();
    gantry.position.copy(startSample.position);
    const lookTarget = startSample.position.clone().add(startSample.tangent);
    gantry.lookAt(lookTarget);

    // Checkered line on road
    const lineMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(track.halfWidth * 1.9, 5),
      new THREE.MeshBasicMaterial({ map: createStartLineTexture() })
    );
    lineMesh.rotation.x = -Math.PI / 2;
    lineMesh.position.y = 0.05;
    gantry.add(lineMesh);

    // Neon pillars + overhead arch
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x182238,
      metalness: 0.8,
      roughness: 0.2,
    });
    const neonArchMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x00f0ff,
      emissiveIntensity: 2.2,
    });

    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 11, 1.4), pillarMat);
      pillar.position.set(side * (track.halfWidth + 0.8), 5.5, 0);
      gantry.add(pillar);
    }

    const crossBeam = new THREE.Mesh(
      new THREE.BoxGeometry(track.halfWidth * 2 + 3.2, 2.2, 1.6),
      pillarMat
    );
    crossBeam.position.set(0, 10.5, 0);
    gantry.add(crossBeam);

    const neonStrip = new THREE.Mesh(
      new THREE.BoxGeometry(track.halfWidth * 2 + 1.5, 0.45, 1.75),
      neonArchMat
    );
    neonStrip.position.set(0, 9.6, 0);
    gantry.add(neonStrip);

    this.group.add(gantry);
  }

  private buildBoostPads(track: CircuitTrack): void {
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x00ffaa,
      emissive: 0x00ffaa,
      emissiveIntensity: 2.4,
      transparent: true,
      opacity: 0.88,
    });

    for (const pad of track.boostPads) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(pad.width, 0.08, pad.length), padMat);
      mesh.position.copy(pad.position);
      mesh.position.y += 0.06;
      mesh.lookAt(pad.position.clone().add(pad.tangent).setY(mesh.position.y));
      this.group.add(mesh);
    }
  }

  private buildTunnelArches(track: CircuitTrack): void {
    const archSamples = track.samples.filter((_, idx) => idx % 4 === 0 && track.isInTunnel(idx / track.sampleCount));
    if (archSamples.length === 0) return;

    const archGeo = new THREE.TorusGeometry(track.halfWidth + 1.2, 0.45, 8, 20, Math.PI);
    const archMat = new THREE.MeshStandardMaterial({
      color: 0x182644,
      emissive: 0x00d8ff,
      emissiveIntensity: 0.85,
      metalness: 0.7,
      roughness: 0.3,
    });

    const inst = new THREE.InstancedMesh(archGeo, archMat, archSamples.length);
    const dummy = new THREE.Object3D();

    archSamples.forEach((s, i) => {
      dummy.position.copy(s.position);
      dummy.lookAt(s.position.clone().add(s.tangent));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });

    this.group.add(inst);
  }

  private buildOverpassPillars(track: CircuitTrack): void {
    const elevated = track.samples.filter((_, idx) => idx % 18 === 0 && track.samples[idx].position.y > 1.8);
    if (elevated.length === 0) return;

    const pillarGeo = new THREE.BoxGeometry(2.8, 1, 2.8);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x141b2d,
      metalness: 0.6,
      roughness: 0.4,
    });

    const inst = new THREE.InstancedMesh(pillarGeo, pillarMat, elevated.length);
    const dummy = new THREE.Object3D();

    elevated.forEach((s, i) => {
      const h = s.position.y + 0.5;
      dummy.position.set(s.position.x, h / 2 - 0.3, s.position.z);
      dummy.scale.set(1, h, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });

    this.group.add(inst);
  }

  private buildStreetlights(track: CircuitTrack): void {
    const lightSamples = track.samples.filter((_, idx) => idx % 20 === 0);
    const count = lightSamples.length * 2;

    const poleGeo = new THREE.BoxGeometry(0.32, 7.5, 0.32);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7 });
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, count);

    const bulbGeo = new THREE.BoxGeometry(1.6, 0.25, 0.45);
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x00f0ff,
      emissiveIntensity: 2.2,
    });
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, count);

    const dummy = new THREE.Object3D();
    let idx = 0;

    for (const s of lightSamples) {
      for (const side of [-1, 1]) {
        const basePos = s.position.clone().addScaledVector(s.right, side * (track.halfWidth + 1.2));
        dummy.position.set(basePos.x, basePos.y + 3.75, basePos.z);
        dummy.lookAt(dummy.position.clone().add(s.tangent));
        dummy.updateMatrix();
        poles.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(basePos.x, basePos.y + 7.5, basePos.z).addScaledVector(s.right, -side * 0.6);
        dummy.updateMatrix();
        bulbs.setMatrixAt(idx, dummy.matrix);
        idx++;
      }
    }

    this.group.add(poles, bulbs);
  }

  private buildSkyscrapers(track: CircuitTrack): void {
    // Downsample track points for fast clearance checks
    const checkPoints: THREE.Vector3[] = [];
    for (let i = 0; i < track.samples.length; i += 8) {
      checkPoints.push(track.samples[i].position);
    }

    const placements: Array<{ x: number; z: number; w: number; d: number; h: number }> = [];
    // Deterministic pseudo-random generator for consistent city skyline
    let seed = 421337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const minClearanceSq = 34 * 34;

    for (let attempt = 0; attempt < 1600 && placements.length < 480; attempt++) {
      // Pick a random point near some track segment so buildings frame the circuit
      const ref = checkPoints[Math.floor(rand() * checkPoints.length)];
      const angle = rand() * Math.PI * 2;
      const dist = 38 + rand() * 240;
      const x = ref.x + Math.cos(angle) * dist;
      const z = ref.z + Math.sin(angle) * dist;
      const w = 18 + rand() * 30;
      const d = 18 + rand() * 30;
      const h = 45 + Math.pow(rand(), 1.4) * 240;

      // Ensure no overlap with any track segment
      let clear = true;
      const rSq = (Math.max(w, d) * 0.7 + 26) ** 2;
      const requiredSq = Math.max(minClearanceSq, rSq);

      for (let j = 0; j < checkPoints.length; j++) {
        const cp = checkPoints[j];
        const dx = x - cp.x;
        const dz = z - cp.z;
        if (dx * dx + dz * dz < requiredSq) {
          clear = false;
          break;
        }
      }

      if (clear) {
        placements.push({ x, z, w, d, h });
      }
    }

    const palettes = ['#00f0ff', '#ff2a85', '#ffd166'];
    const buckets: typeof placements[] = [[], [], []];
    placements.forEach((p, idx) => buckets[idx % 3].push(p));

    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const dummy = new THREE.Object3D();

    buckets.forEach((list, bIdx) => {
      if (list.length === 0) return;
      const mat = new THREE.MeshStandardMaterial({
        map: createWindowTexture(palettes[bIdx]),
        emissive: new THREE.Color(palettes[bIdx]),
        emissiveMap: createWindowTexture(palettes[bIdx]),
        emissiveIntensity: 0.75,
        roughness: 0.35,
        metalness: 0.65,
      });

      const inst = new THREE.InstancedMesh(boxGeo, mat, list.length);
      list.forEach((p, i) => {
        dummy.position.set(p.x, p.h / 2 - 0.5, p.z);
        dummy.scale.set(p.w, p.h, p.d);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      this.group.add(inst);
    });
  }
}
