import * as THREE from 'three';
import { CarBodyStyle } from '../config/cars';

export interface CarVisualRig {
  group: THREE.Group;
  frontWheels: THREE.Group[];
  allWheels: THREE.Group[];
  brakeLights: THREE.MeshStandardMaterial;
}

function createUnderglowTexture(hexColor: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const color = new THREE.Color(hexColor);
  const r = Math.round(color.r * 255);
  const g = Math.round(color.g * 255);
  const b = Math.round(color.b * 255);

  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.65)`);
  grad.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.22)`);
  grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

interface BodyStation {
  /** Normalized longitudinal position: -1 (front tip) to +1 (rear tail). */
  zNorm: number;
  /** Half-width at beltline. */
  halfWidth: number;
  /** Bottom sill height. */
  bottomY: number;
  /** Beltline / fender height at outer edge. */
  beltY: number;
  /** Centerline crown height (hood/deck arch). */
  crownY: number;
  /** How much the lower body tucks in at the bottom (rocker bevel). */
  lowerTuck: number;
  /** Nose/tail curve rounding factor (0 = flat across, 1 = pointed). */
  zRound: number;
}

/**
 * Lofts a smooth 3D automotive body shell with compound curvature across longitudinal stations.
 */
function buildLoftedCarBody(stations: BodyStation[], length: number): THREE.BufferGeometry {
  const halfL = length / 2;
  // Cross-section has 9 points around the upper & side perimeter (left-bottom -> left-mid -> left-belt -> center-crown -> right-belt -> right-mid -> right-bottom)
  const crossU = [-1.0, -1.0, -0.92, -0.5, 0.0, 0.5, 0.92, 1.0, 1.0];
  const cols = crossU.length;
  const rows = stations.length;

  const positions: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < rows; r++) {
    const st = stations[r];
    const baseZ = st.zNorm * halfL;
    const midY = (st.bottomY + st.beltY) * 0.52;

    for (let c = 0; c < cols; c++) {
      const u = crossU[c];
      const absU = Math.abs(u);
      const signU = Math.sign(u);

      let x = 0;
      let y = 0;
      // Curve the nose/tail in plan view
      const zCurve = baseZ - Math.sign(st.zNorm) * st.zRound * (absU * absU) * 0.38;

      if (c === 0 || c === cols - 1) {
        // Bottom rocker edge
        x = signU * (st.halfWidth - st.lowerTuck);
        y = st.bottomY;
      } else if (c === 1 || c === cols - 2) {
        // Mid-door / flared fender bulge
        x = signU * (st.halfWidth * 1.02);
        y = midY;
      } else if (c === 2 || c === cols - 3) {
        // Beltline shoulder
        x = signU * (st.halfWidth * 0.94);
        y = st.beltY;
      } else {
        // Upper hood / deck arch
        x = u * (st.halfWidth * 0.9);
        const arch = 1 - absU * absU;
        y = st.beltY + (st.crownY - st.beltY) * arch;
      }

      positions.push(x, y, zCurve);
    }
  }

  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      const b = r * cols + (c + 1);
      const d = (r + 1) * cols + c;
      const e = (r + 1) * cols + (c + 1);
      indices.push(a, d, b);
      indices.push(b, d, e);
    }
  }

  // Cap front & rear openings
  const frontCenterIdx = positions.length / 3;
  const fSt = stations[0];
  positions.push(0, (fSt.bottomY + fSt.crownY) * 0.48, fSt.zNorm * halfL - 0.04);
  for (let c = 0; c < cols - 1; c++) {
    indices.push(frontCenterIdx, c, c + 1);
  }

  const rearCenterIdx = positions.length / 3;
  const rSt = stations[rows - 1];
  const lastRowStart = (rows - 1) * cols;
  positions.push(0, (rSt.bottomY + rSt.crownY) * 0.5, rSt.zNorm * halfL + 0.03);
  for (let c = 0; c < cols - 1; c++) {
    indices.push(rearCenterIdx, lastRowStart + c + 1, lastRowStart + c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Lofts a realistic curved cabin greenhouse (windshield, roof, side glass, rear fastback).
 */
function buildLoftedCanopy(
  stations: Array<{ z: number; halfW: number; baseY: number; topY: number; zRound: number }>
): THREE.BufferGeometry {
  const crossU = [-1.0, -0.78, 0.0, 0.78, 1.0];
  const cols = crossU.length;
  const rows = stations.length;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < rows; r++) {
    const st = stations[r];
    for (let c = 0; c < cols; c++) {
      const u = crossU[c];
      const absU = Math.abs(u);
      const x = u * st.halfW;
      const y = absU > 0.9 ? st.baseY : st.topY - (absU * absU) * 0.05;
      const z = st.z + st.zRound * (absU * absU);
      positions.push(x, y, z);
    }
  }

  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      const b = r * cols + (c + 1);
      const d = (r + 1) * cols + c;
      const e = (r + 1) * cols + (c + 1);
      indices.push(a, d, b);
      indices.push(b, d, e);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildRealisticWheel(
  radius: number,
  width: number,
  tireMat: THREE.Material,
  alloyMat: THREE.Material,
  rotorMat: THREE.Material,
  caliperMat: THREE.Material,
  neonMat: THREE.Material
): { spinGroup: THREE.Group; caliperGroup: THREE.Group } {
  const spinGroup = new THREE.Group();
  const caliperGroup = new THREE.Group();

  // Tire with rounded shoulder via LatheGeometry
  const hw = width * 0.5;
  const innerR = radius * 0.65;
  const tireProfile = [
    new THREE.Vector2(innerR, -hw * 0.92),
    new THREE.Vector2(radius * 0.92, -hw),
    new THREE.Vector2(radius, -hw * 0.78),
    new THREE.Vector2(radius, hw * 0.78),
    new THREE.Vector2(radius * 0.92, hw),
    new THREE.Vector2(innerR, hw * 0.92),
  ];
  const tireGeo = new THREE.LatheGeometry(tireProfile, 28);
  tireGeo.rotateZ(Math.PI / 2);
  spinGroup.add(new THREE.Mesh(tireGeo, tireMat));

  // Brake rotor disc inside wheel
  const rotorGeo = new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, 0.04, 20);
  rotorGeo.rotateZ(Math.PI / 2);
  spinGroup.add(new THREE.Mesh(rotorGeo, rotorMat));

  // Alloy barrel
  const barrelGeo = new THREE.CylinderGeometry(innerR, innerR, width * 0.85, 20, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  spinGroup.add(new THREE.Mesh(barrelGeo, alloyMat));

  // 5 Y-split spokes (10 angled spokes)
  const spokeGeo = new THREE.BoxGeometry(0.04, innerR * 0.95, 0.032);
  for (let i = 0; i < 5; i++) {
    const baseAngle = (i / 5) * Math.PI * 2;
    for (const spread of [-0.14, 0.14]) {
      const spoke = new THREE.Mesh(spokeGeo, alloyMat);
      const angle = baseAngle + spread;
      spoke.position.set(0, Math.cos(angle) * innerR * 0.48, Math.sin(angle) * innerR * 0.48);
      spoke.rotation.x = angle;
      spinGroup.add(spoke);
    }
  }

  // Subtle rim accent ring
  const ringGeo = new THREE.TorusGeometry(innerR * 0.98, 0.014, 8, 28);
  ringGeo.rotateY(Math.PI / 2);
  for (const side of [-1, 1]) {
    const ring = new THREE.Mesh(ringGeo, neonMat);
    ring.position.x = side * (hw * 0.88);
    spinGroup.add(ring);
  }

  // Center cap
  const capGeo = new THREE.CylinderGeometry(0.08, 0.08, width * 0.92, 12);
  capGeo.rotateZ(Math.PI / 2);
  spinGroup.add(new THREE.Mesh(capGeo, alloyMat));

  // Non-spinning brake caliper
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.11), caliperMat);
  caliper.position.set(0, 0.05, -radius * 0.42);
  caliperGroup.add(caliper);

  return { spinGroup, caliperGroup };
}

export function buildCarMesh(
  bodyStyle: CarBodyStyle,
  primaryColor: number,
  accentColor: number
): CarVisualRig {
  const group = new THREE.Group();

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: primaryColor,
    metalness: 0.45,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.35,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x0b0e14,
    metalness: 0.35,
    roughness: 0.52,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x101216,
    metalness: 0.1,
    roughness: 0.82,
  });

  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0x9aa6b8,
    metalness: 0.9,
    roughness: 0.22,
  });

  const rotorMat = new THREE.MeshStandardMaterial({
    color: 0x5c6470,
    metalness: 0.85,
    roughness: 0.38,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x060d18,
    metalness: 0.15,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });

  const neonMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 2.0,
    roughness: 0.2,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf4fbff,
    emissive: 0xe6f8ff,
    emissiveIntensity: 2.8,
  });

  const brakeLights = new THREE.MeshStandardMaterial({
    color: 0xff1e38,
    emissive: 0xff1e38,
    emissiveIntensity: 1.0,
  });

  const isInterceptor = bodyStyle === 'interceptor';
  const isSprint = bodyStyle === 'sprint';

  const width = isInterceptor ? 2.18 : isSprint ? 2.02 : 2.12;
  const length = isInterceptor ? 4.82 : isSprint ? 4.52 : 4.72;
  const halfW = width / 2;
  const halfL = length / 2;

  // 1. Lofted Realistic Car Body
  const stations: BodyStation[] = isInterceptor
    ? [
        { zNorm: -1.0, halfWidth: halfW * 0.72, bottomY: 0.22, beltY: 0.44, crownY: 0.48, lowerTuck: 0.06, zRound: 0.22 },
        { zNorm: -0.84, halfWidth: halfW * 0.96, bottomY: 0.20, beltY: 0.64, crownY: 0.69, lowerTuck: 0.05, zRound: 0.14 },
        { zNorm: -0.58, halfWidth: halfW * 1.02, bottomY: 0.19, beltY: 0.78, crownY: 0.82, lowerTuck: 0.06, zRound: 0.05 },
        { zNorm: -0.32, halfWidth: halfW * 0.98, bottomY: 0.18, beltY: 0.76, crownY: 0.80, lowerTuck: 0.07, zRound: 0 },
        { zNorm: 0.05, halfWidth: halfW * 0.96, bottomY: 0.18, beltY: 0.77, crownY: 0.80, lowerTuck: 0.07, zRound: 0 },
        { zNorm: 0.42, halfWidth: halfW * 1.03, bottomY: 0.19, beltY: 0.84, crownY: 0.86, lowerTuck: 0.06, zRound: 0 },
        { zNorm: 0.72, halfWidth: halfW * 1.01, bottomY: 0.21, beltY: 0.82, crownY: 0.84, lowerTuck: 0.05, zRound: 0.06 },
        { zNorm: 0.94, halfWidth: halfW * 0.92, bottomY: 0.26, beltY: 0.76, crownY: 0.78, lowerTuck: 0.06, zRound: 0.14 },
        { zNorm: 1.0, halfWidth: halfW * 0.82, bottomY: 0.30, beltY: 0.68, crownY: 0.70, lowerTuck: 0.06, zRound: 0.18 },
      ]
    : [
        { zNorm: -1.0, halfWidth: halfW * 0.66, bottomY: 0.20, beltY: 0.38, crownY: 0.42, lowerTuck: 0.05, zRound: 0.28 },
        { zNorm: -0.82, halfWidth: halfW * 0.95, bottomY: 0.19, beltY: 0.62, crownY: 0.64, lowerTuck: 0.05, zRound: 0.15 },
        { zNorm: -0.55, halfWidth: halfW * 1.01, bottomY: 0.18, beltY: 0.72, crownY: 0.73, lowerTuck: 0.07, zRound: 0.05 },
        { zNorm: -0.28, halfWidth: halfW * 0.96, bottomY: 0.18, beltY: 0.69, crownY: 0.71, lowerTuck: 0.08, zRound: 0 },
        { zNorm: 0.08, halfWidth: halfW * 0.95, bottomY: 0.18, beltY: 0.71, crownY: 0.73, lowerTuck: 0.08, zRound: 0 },
        { zNorm: 0.44, halfWidth: halfW * 1.04, bottomY: 0.19, beltY: 0.79, crownY: 0.80, lowerTuck: 0.06, zRound: 0 },
        { zNorm: 0.74, halfWidth: halfW * 1.0, bottomY: 0.22, beltY: 0.76, crownY: 0.78, lowerTuck: 0.06, zRound: 0.08 },
        { zNorm: 0.94, halfWidth: halfW * 0.90, bottomY: 0.28, beltY: 0.68, crownY: 0.70, lowerTuck: 0.06, zRound: 0.16 },
        { zNorm: 1.0, halfWidth: halfW * 0.80, bottomY: 0.32, beltY: 0.60, crownY: 0.62, lowerTuck: 0.06, zRound: 0.2 },
      ];

  const mainBody = new THREE.Mesh(buildLoftedCarBody(stations, length), paintMat);
  mainBody.castShadow = true;
  group.add(mainBody);

  // 2. Sculpted Glass Canopy + Painted Roof Shell
  const canopyHalfW = isSprint ? halfW * 0.62 : halfW * 0.68;
  const glassCanopy = new THREE.Mesh(
    buildLoftedCanopy([
      { z: -halfL * 0.38, halfW: canopyHalfW * 0.92, baseY: 0.68, topY: 0.72, zRound: 0.14 },
      { z: -halfL * 0.12, halfW: canopyHalfW * 0.84, baseY: 0.72, topY: 1.08, zRound: 0.1 },
      { z: halfL * 0.22, halfW: canopyHalfW * 0.80, baseY: 0.73, topY: 1.07, zRound: -0.06 },
      { z: halfL * 0.60, halfW: canopyHalfW * 0.68, baseY: 0.74, topY: 0.79, zRound: -0.1 },
    ]),
    glassMat
  );
  group.add(glassCanopy);

  // Painted Roof Panel
  const roofPanel = new THREE.Mesh(
    buildLoftedCanopy([
      { z: -halfL * 0.10, halfW: canopyHalfW * 0.74, baseY: 1.05, topY: 1.095, zRound: 0.05 },
      { z: halfL * 0.20, halfW: canopyHalfW * 0.70, baseY: 1.04, topY: 1.085, zRound: -0.04 },
    ]),
    paintMat
  );
  group.add(roofPanel);

  // 3. Front Grille, Carbon Splitter & Side Skirts
  const frontGrille = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.56, 0.18, 0.12),
    carbonMat
  );
  frontGrille.position.set(0, 0.30, -halfL + 0.02);
  group.add(frontGrille);

  const splitter = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.96, 0.045, 0.42),
    carbonMat
  );
  splitter.position.set(0, 0.18, -halfL + 0.16);
  group.add(splitter);

  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.05, length * 0.52),
      carbonMat
    );
    skirt.position.set(side * (halfW - 0.03), 0.18, 0);
    group.add(skirt);

    // Subtle neon pinstripe along side skirt
    const pin = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, 0.02, length * 0.48),
      neonMat
    );
    pin.position.set(side * (halfW + 0.02), 0.19, 0);
    group.add(pin);

    // Sculpted side mirror on stalk
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, 0.06), carbonMat);
    stalk.position.set(side * (halfW * 0.82), 0.76, -halfL * 0.25);
    group.add(stalk);

    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.085, 0.13), paintMat);
    housing.position.set(side * (halfW * 0.91), 0.78, -halfL * 0.23);
    group.add(housing);
  }

  // 4. Rear Fascia, Diffuser & Exhaust Tips
  const rearMesh = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.76, 0.22, 0.08),
    carbonMat
  );
  rearMesh.position.set(0, 0.46, halfL - 0.02);
  group.add(rearMesh);

  const diffuser = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.82, 0.12, 0.34),
    carbonMat
  );
  diffuser.position.set(0, 0.24, halfL - 0.08);
  group.add(diffuser);

  for (const xOff of [-0.46, -0.16, 0.16, 0.46]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.16, 0.32), carbonMat);
    fin.position.set(xOff, 0.23, halfL - 0.06);
    group.add(fin);
  }

  const exhaustGeo = new THREE.CylinderGeometry(0.085, 0.095, 0.2, 14);
  exhaustGeo.rotateX(Math.PI / 2);
  const exhaustOffsets = isInterceptor ? [-0.62, -0.4, 0.4, 0.62] : [-0.26, 0.26];
  for (const ex of exhaustOffsets) {
    const pipe = new THREE.Mesh(exhaustGeo, alloyMat);
    pipe.position.set(ex, 0.32, halfL + 0.01);
    group.add(pipe);

    const inner = new THREE.Mesh(new THREE.CircleGeometry(0.062, 12), neonMat);
    inner.position.set(ex, 0.32, halfL + 0.115);
    group.add(inner);
  }

  // 5. Style-Specific Aero
  if (isInterceptor) {
    // Vented power-dome hood scoop
    const bulge = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.07, 1.05), paintMat);
    bulge.position.set(0, 0.78, -halfL * 0.56);
    bulge.rotation.x = 0.09;
    group.add(bulge);

    const ducktail = new THREE.Mesh(new THREE.BoxGeometry(width * 0.86, 0.12, 0.26), paintMat);
    ducktail.position.set(0, 0.80, halfL * 0.90);
    ducktail.rotation.x = -0.38;
    group.add(ducktail);
  } else {
    if (isSprint) {
      // Roof intake scoop + LMP shark fin
      const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.45), carbonMat);
      scoop.position.set(0, 1.11, 0.15);
      group.add(scoop);

      const sharkFin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.95), paintMat);
      sharkFin.position.set(0, 0.95, halfL * 0.48);
      group.add(sharkFin);
    }

    // Swan-neck GT Wing
    const wingY = isSprint ? 1.12 : 1.02;
    const wingZ = halfL * 0.86;
    const mainPlane = new THREE.Mesh(new THREE.BoxGeometry(width * 1.02, 0.045, 0.34), carbonMat);
    mainPlane.position.set(0, wingY, wingZ);
    mainPlane.rotation.x = 0.12;
    group.add(mainPlane);

    for (const side of [-1, 1]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.32, 0.2), carbonMat);
      pylon.position.set(side * 0.38, wingY - 0.16, wingZ - 0.04);
      group.add(pylon);

      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.22, 0.42), paintMat);
      endplate.position.set(side * (width * 0.51), wingY - 0.02, wingZ);
      group.add(endplate);
    }
  }

  // 6. Realistic LED Headlights & Wrap-around Taillights
  for (const side of [-1, 1]) {
    const hlHousing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.24), carbonMat);
    hlHousing.position.set(side * (halfW * 0.64), 0.49, -halfL + 0.22);
    hlHousing.rotation.y = side * -0.28;
    group.add(hlHousing);

    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.035, 0.12), headlightMat);
    drl.position.set(side * (halfW * 0.65), 0.50, -halfL + 0.16);
    drl.rotation.y = side * -0.28;
    group.add(drl);
  }

  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(width * 0.80, 0.055, 0.06), brakeLights);
  tailBar.position.set(0, 0.60, halfL - 0.01);
  group.add(tailBar);

  // 7. Wheel Wells, Arch Flares & Detailed Multi-Spoke Wheels
  const wheelRadius = 0.37;
  const wheelWidth = 0.31;
  const wheelPositions: Array<{ x: number; z: number; isFront: boolean }> = [
    { x: -halfW + 0.08, z: -halfL * 0.62, isFront: true },
    { x: halfW - 0.08, z: -halfL * 0.62, isFront: true },
    { x: -halfW + 0.08, z: halfL * 0.58, isFront: false },
    { x: halfW - 0.08, z: halfL * 0.58, isFront: false },
  ];

  const wellGeo = new THREE.CylinderGeometry(wheelRadius + 0.09, wheelRadius + 0.09, wheelWidth + 0.08, 20, 1, true, 0, Math.PI);
  wellGeo.rotateZ(Math.PI / 2);
  const wellMat = new THREE.MeshStandardMaterial({
    color: 0x07090d,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });

  const archGeo = new THREE.TorusGeometry(wheelRadius + 0.08, 0.028, 8, 24, Math.PI);
  archGeo.rotateY(Math.PI / 2);

  const frontWheels: THREE.Group[] = [];
  const allWheels: THREE.Group[] = [];

  for (const wp of wheelPositions) {
    // Open-ended dark wheel well liner
    const well = new THREE.Mesh(wellGeo, wellMat);
    well.position.set(wp.x * 0.9, wheelRadius, wp.z);
    group.add(well);

    // Sleek wheel arch lip
    const arch = new THREE.Mesh(archGeo, paintMat);
    arch.position.set(wp.x + Math.sign(wp.x) * 0.09, wheelRadius, wp.z);
    group.add(arch);

    const pivot = new THREE.Group();
    pivot.position.set(wp.x, wheelRadius, wp.z);

    const { spinGroup, caliperGroup } = buildRealisticWheel(
      wheelRadius,
      wheelWidth,
      tireMat,
      alloyMat,
      rotorMat,
      neonMat,
      neonMat
    );
    pivot.add(spinGroup, caliperGroup);
    group.add(pivot);

    allWheels.push(spinGroup);
    if (wp.isFront) {
      frontWheels.push(pivot);
    }
  }

  // 8. Soft Ground Underglow
  const glowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 1.9, length * 1.3),
    new THREE.MeshBasicMaterial({
      map: createUnderglowTexture(accentColor),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  glowPlane.rotation.x = -Math.PI / 2;
  glowPlane.position.y = 0.03;
  group.add(glowPlane);

  return { group, frontWheels, allWheels, brakeLights };
}
