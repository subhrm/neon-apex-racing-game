import * as THREE from 'three';

export interface TrackSample {
  index: number;
  t: number;
  distance: number;
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  /** Signed horizontal curvature (rad/m). Positive = right turn, negative = left turn. */
  curvature: number;
}

export interface TrackProjection {
  sampleIndex: number;
  t: number;
  distance: number;
  lateralOffset: number;
  heightDiff: number;
  sample: TrackSample;
}

export interface BoostPad {
  t: number;
  distance: number;
  lateralOffset: number;
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  width: number;
  length: number;
}

export interface TunnelRange {
  startT: number;
  endT: number;
  name: string;
}

/**
 * Closed-loop futuristic city circuit (~8.7 km) calibrated for 2-3 minute laps.
 */
export class CircuitTrack {
  public readonly curve: THREE.CatmullRomCurve3;
  public readonly samples: TrackSample[] = [];
  public readonly sampleCount = 2000;
  public readonly totalLength: number;
  public readonly halfWidth = 12.0; // 24m wide road
  public readonly sectorCount = 8;
  public readonly boostPads: BoostPad[] = [];
  public readonly tunnelRanges: TunnelRange[] = [
    { startT: 0.52, endT: 0.60, name: 'Neon Sub-Sector Tunnel' },
  ];

  constructor() {
    // Control points in meters (scaled to yield ~8,700 m total arc length)
    // Loop runs clockwise in XZ plane with an elevated orbital overpass around t=0.28..0.44
    const rawPoints: [number, number, number][] = [
      [0, 0, 0],           // Start/Finish Grandstand
      [0, 0, -520],        // End of main straight
      [180, 0, -960],      // Turn 1: Fast sweeping right
      [620, 0, -1120],     // North Skyline Straight
      [1040, 0, -950],     // Turn 2: Chicane entry
      [1120, 4, -560],     // Chicane exit, climbing
      [1480, 14, -360],    // Orbital Overpass climb
      [1820, 18, 40],      // Elevated Apex
      [1680, 16, 520],     // Overpass sweep
      [1260, 8, 760],      // Descending back to street level
      [880, 0, 560],       // Cyber-Tunnel entry
      [560, 0, 820],       // Cyber-Tunnel exit
      [220, 0, 1140],      // South Boulevard
      [-340, 0, 1160],     // Downtown Canyon entry
      [-740, 0, 840],      // Canyon S-bend 1
      [-580, 0, 420],      // Canyon S-bend 2
      [-860, 0, 80],       // Apex Plaza approach
      [-780, 0, -340],     // Apex Plaza Hairpin
      [-420, 0, -480],     // Final corner entry
      [-260, 0, -140],     // Short chute
      [-140, 0, 260],      // Final sweeping turn onto main straight
      [0, 0, 340],         // Main straight entry
    ];

    const baseCurve = new THREE.CatmullRomCurve3(
      rawPoints.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
      true,
      'catmullrom',
      0.45
    );

    // Measure and scale control points so total length is ~8,700m (8.7 km)
    const rawLength = baseCurve.getLength();
    const targetLength = 8700;
    const scale = targetLength / rawLength;

    this.curve = new THREE.CatmullRomCurve3(
      rawPoints.map(([x, y, z]) => new THREE.Vector3(x * scale, y, z * scale)),
      true,
      'catmullrom',
      0.45
    );

    this.totalLength = this.curve.getLength();
    this.buildSamples();
    this.buildBoostPads();
  }

  private buildSamples(): void {
    const worldUp = new THREE.Vector3(0, 1, 0);
    const points: THREE.Vector3[] = [];
    const tangents: THREE.Vector3[] = [];

    for (let i = 0; i < this.sampleCount; i++) {
      const t = i / this.sampleCount;
      points.push(this.curve.getPointAt(t));
      tangents.push(this.curve.getTangentAt(t).normalize());
    }

    const ds = this.totalLength / this.sampleCount;

    for (let i = 0; i < this.sampleCount; i++) {
      const t = i / this.sampleCount;
      const pos = points[i];
      const tan = tangents[i];
      const right = new THREE.Vector3().crossVectors(tan, worldUp).normalize();
      const up = new THREE.Vector3().crossVectors(right, tan).normalize();

      // Horizontal curvature using central difference
      const prevTan = tangents[(i - 1 + this.sampleCount) % this.sampleCount];
      const nextTan = tangents[(i + 1) % this.sampleCount];
      const dTan = new THREE.Vector3().subVectors(nextTan, prevTan);
      const signedCurvature = dTan.dot(right) / (2 * ds);

      this.samples.push({
        index: i,
        t,
        distance: t * this.totalLength,
        position: pos,
        tangent: tan,
        right,
        up,
        curvature: signedCurvature,
      });
    }
  }

  private buildBoostPads(): void {
    const padSpecs: Array<{ t: number; lateralOffset: number }> = [
      { t: 0.05, lateralOffset: -3.5 },
      { t: 0.24, lateralOffset: 3.0 },
      { t: 0.44, lateralOffset: 0.0 },
      { t: 0.65, lateralOffset: -3.0 },
      { t: 0.86, lateralOffset: 3.5 },
    ];

    for (const spec of padSpecs) {
      const sample = this.getSampleAtT(spec.t);
      const pos = sample.position
        .clone()
        .addScaledVector(sample.right, spec.lateralOffset);
      this.boostPads.push({
        t: spec.t,
        distance: sample.distance,
        lateralOffset: spec.lateralOffset,
        position: pos,
        tangent: sample.tangent.clone(),
        right: sample.right.clone(),
        width: 4.6,
        length: 16.0,
      });
    }
  }

  public getSampleAtT(t: number): TrackSample {
    const wrapped = ((t % 1) + 1) % 1;
    const idx = Math.floor(wrapped * this.sampleCount) % this.sampleCount;
    return this.samples[idx];
  }

  public getSampleAtDistance(distance: number): TrackSample {
    const wrapped = ((distance % this.totalLength) + this.totalLength) % this.totalLength;
    const t = wrapped / this.totalLength;
    return this.getSampleAtT(t);
  }

  /**
   * Projects a 3D world position onto the nearest track sample.
   * Uses a local search window if `hintIndex` is provided, falling back to full scan if needed.
   */
  public projectPosition(pos: THREE.Vector3, hintIndex?: number): TrackProjection {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintIndex !== undefined) {
      const windowRadius = 45;
      for (let offset = -windowRadius; offset <= windowRadius; offset++) {
        const idx = (hintIndex + offset + this.sampleCount) % this.sampleCount;
        const s = this.samples[idx];
        const dx = pos.x - s.position.x;
        const dz = pos.z - s.position.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
    }

    // Fallback to global search if no hint or too far from track
    if (hintIndex === undefined || bestDistSq > 900) {
      bestDistSq = Infinity;
      for (let i = 0; i < this.sampleCount; i++) {
        const s = this.samples[i];
        const dx = pos.x - s.position.x;
        const dz = pos.z - s.position.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
    }

    const sample = this.samples[bestIdx];
    const delta = new THREE.Vector3().subVectors(pos, sample.position);
    const lateralOffset = delta.dot(sample.right);
    const heightDiff = pos.y - sample.position.y;

    return {
      sampleIndex: bestIdx,
      t: sample.t,
      distance: sample.distance,
      lateralOffset,
      heightDiff,
      sample,
    };
  }

  public isInTunnel(t: number): boolean {
    const wrapped = ((t % 1) + 1) % 1;
    return this.tunnelRanges.some((r) => wrapped >= r.startT && wrapped <= r.endT);
  }
}
