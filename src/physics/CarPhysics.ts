import * as THREE from 'three';
import { CarSpec } from '../config/cars';
import { CircuitTrack, TrackProjection } from '../track/CircuitTrack';

export interface CarControlInput {
  /** 0..1 */
  throttle: number;
  /** 0..1 */
  brake: number;
  /** -1 (right) .. +1 (left) */
  steer: number;
  handbrake: boolean;
}

export interface CarState {
  id: string;
  name: string;
  isPlayer: boolean;
  personalityLabel?: string;
  spec: CarSpec;
  accentColor: number;
  neonHex: string;

  position: THREE.Vector3;
  velocity: THREE.Vector3;
  /** Radians. 0 = -Z, +PI/2 = -X (left). */
  heading: number;
  steerAngle: number;
  speedMs: number;
  isBraking: boolean;
  isDrifting: boolean;
  boostTimer: number;
  slipstreaming: boolean;

  lastSampleIndex: number;
  projection: TrackProjection;

  // Lap & race progression
  lap: number; // 1-based current lap (1..totalLaps)
  highestSector: number;
  sectorsCleared: number;
  lapStartTime: number;
  currentLapTime: number;
  bestLapTime: number | null;
  lapTimes: number[];
  finished: boolean;
  finishTime: number | null;
  totalProgress: number;
  wrongWay: boolean;
}

export function createInitialCarState(params: {
  id: string;
  name: string;
  isPlayer: boolean;
  personalityLabel?: string;
  spec: CarSpec;
  accentColor: number;
  neonHex: string;
  track: CircuitTrack;
  gridDistanceBehindStart: number;
  lateralOffset: number;
}): CarState {
  const { track, gridDistanceBehindStart, lateralOffset } = params;
  const startDist = (track.totalLength - gridDistanceBehindStart) % track.totalLength;
  const sample = track.getSampleAtDistance(startDist);
  const pos = sample.position.clone().addScaledVector(sample.right, lateralOffset);
  // Compute heading so (-sin(h), 0, -cos(h)) aligns with sample.tangent
  const heading = Math.atan2(-sample.tangent.x, -sample.tangent.z);

  const projection = track.projectPosition(pos, sample.index);

  return {
    id: params.id,
    name: params.name,
    isPlayer: params.isPlayer,
    personalityLabel: params.personalityLabel,
    spec: params.spec,
    accentColor: params.accentColor,
    neonHex: params.neonHex,
    position: pos,
    velocity: new THREE.Vector3(),
    heading,
    steerAngle: 0,
    speedMs: 0,
    isBraking: false,
    isDrifting: false,
    boostTimer: 0,
    slipstreaming: false,
    lastSampleIndex: sample.index,
    projection,
    lap: 1,
    highestSector: 0,
    sectorsCleared: 0,
    lapStartTime: 0,
    currentLapTime: 0,
    bestLapTime: null,
    lapTimes: [],
    finished: false,
    finishTime: null,
    totalProgress: projection.t - 1, // Slightly negative behind start line
    wrongWay: false,
  };
}

export function getCarForward(heading: number, out = new THREE.Vector3()): THREE.Vector3 {
  return out.set(-Math.sin(heading), 0, -Math.cos(heading));
}

export function getCarRight(heading: number, out = new THREE.Vector3()): THREE.Vector3 {
  return out.set(Math.cos(heading), 0, -Math.sin(heading));
}

const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();

export function stepCarPhysics(
  state: CarState,
  input: CarControlInput,
  track: CircuitTrack,
  dt: number,
  raceTime: number,
  totalLaps: number,
  gripAssist = 1.0,
  extraSpeedMultiplier = 1.0
): { hitWall: boolean; completedLap: boolean; finishedRace: boolean } {
  let hitWall = false;
  let completedLap = false;
  let finishedRace = false;

  if (state.boostTimer > 0) {
    state.boostTimer = Math.max(0, state.boostTimer - dt);
  }

  const boostSpeedMult = state.boostTimer > 0 ? 1.18 : 1.0;
  const boostAccelMult = state.boostTimer > 0 ? 1.42 : 1.0;
  const slipstreamMult = state.slipstreaming ? 1.08 : 1.0;

  const effectiveTopSpeed =
    state.spec.topSpeedMs * extraSpeedMultiplier * boostSpeedMult * slipstreamMult;

  const forward = getCarForward(state.heading, _fwd);
  const right = getCarRight(state.heading, _right);

  let forwardSpeed = state.velocity.dot(forward);
  let lateralSpeed = state.velocity.dot(right);

  // Steering
  const speedRatio = Math.min(1, Math.abs(forwardSpeed) / 16);
  const reverseSign = forwardSpeed >= -0.5 ? 1 : -1;
  const highSpeedDamp = 1 - 0.35 * Math.min(1, Math.abs(forwardSpeed) / effectiveTopSpeed);
  const targetSteer = input.steer * state.spec.turnRate * highSpeedDamp;
  state.steerAngle += (targetSteer - state.steerAngle) * Math.min(1, dt * 12);

  const yawDelta = state.steerAngle * speedRatio * reverseSign * dt;
  state.heading += yawDelta;

  // Recompute basis after yaw update
  getCarForward(state.heading, forward);
  getCarRight(state.heading, right);

  // Longitudinal forces
  state.isBraking = input.brake > 0.1 && forwardSpeed > 1.5;
  if (input.throttle > 0) {
    const accel = state.spec.acceleration * input.throttle * boostAccelMult;
    forwardSpeed += accel * dt;
  }

  if (input.brake > 0) {
    if (forwardSpeed > 0.5) {
      forwardSpeed = Math.max(0, forwardSpeed - state.spec.braking * input.brake * dt);
    } else {
      forwardSpeed = Math.max(-20, forwardSpeed - 18 * input.brake * dt);
    }
  }

  // Aerodynamic drag & rolling resistance tuned so steady-state max == effectiveTopSpeed
  if (forwardSpeed > 0) {
    const dragFactor = (state.spec.acceleration / (effectiveTopSpeed * effectiveTopSpeed));
    forwardSpeed -= dragFactor * forwardSpeed * forwardSpeed * dt;
    if (input.throttle < 0.05) {
      forwardSpeed = Math.max(0, forwardSpeed - 4.5 * dt);
    }
  } else if (forwardSpeed < 0 && input.brake < 0.05) {
    forwardSpeed = Math.min(0, forwardSpeed + 8.0 * dt);
  }

  // Lateral grip & drift
  const lateralGrip = (input.handbrake ? 2.5 : 8.2) * state.spec.handling * gripAssist;
  lateralSpeed *= Math.exp(-lateralGrip * dt);
  state.isDrifting = Math.abs(lateralSpeed) > 6.5 && Math.abs(forwardSpeed) > 18;

  // Reconstruct world velocity
  state.velocity
    .copy(forward)
    .multiplyScalar(forwardSpeed)
    .addScaledVector(right, lateralSpeed);

  state.position.addScaledVector(state.velocity, dt);
  state.speedMs = Math.abs(forwardSpeed);

  // Project onto track
  const proj = track.projectPosition(state.position, state.lastSampleIndex);
  state.lastSampleIndex = proj.sampleIndex;
  state.projection = proj;

  // Follow track elevation smoothly
  state.position.y = THREE.MathUtils.lerp(state.position.y, proj.sample.position.y, Math.min(1, dt * 18));

  // Barrier collision containment
  const maxLat = track.halfWidth - 1.2;
  if (Math.abs(proj.lateralOffset) > maxLat) {
    hitWall = true;
    const sign = Math.sign(proj.lateralOffset);
    const excess = Math.abs(proj.lateralOffset) - maxLat;
    state.position.addScaledVector(proj.sample.right, -sign * excess);

    // Deflect velocity back into track
    const outwardVel = state.velocity.dot(proj.sample.right) * sign;
    if (outwardVel > 0) {
      state.velocity.addScaledVector(proj.sample.right, -sign * outwardVel * 1.35);
      state.velocity.multiplyScalar(0.88);
    }
  }

  // Boost pad detection
  for (const pad of track.boostPads) {
    const dx = state.position.x - pad.position.x;
    const dz = state.position.z - pad.position.z;
    if (dx * dx + dz * dz < 64) {
      const along = dx * pad.tangent.x + dz * pad.tangent.z;
      const across = dx * pad.right.x + dz * pad.right.z;
      if (Math.abs(along) < pad.length * 0.55 && Math.abs(across) < pad.width * 0.65) {
        state.boostTimer = Math.max(state.boostTimer, 1.35);
      }
    }
  }

  // Wrong-way check
  const dotTrack = forward.dot(proj.sample.tangent);
  state.wrongWay = dotTrack < -0.35 && state.speedMs > 5;

  // Sector & Lap progression
  if (!state.finished) {
    state.currentLapTime = Math.max(0, raceTime - state.lapStartTime);
    const currentSector = Math.floor(proj.t * track.sectorCount) % track.sectorCount;
    const nextExpected = (state.highestSector + 1) % track.sectorCount;

    if (currentSector === nextExpected) {
      if (currentSector === 0 && state.sectorsCleared >= track.sectorCount - 1) {
        const lapDuration = raceTime - state.lapStartTime;
        state.lapTimes.push(lapDuration);
        if (state.bestLapTime === null || lapDuration < state.bestLapTime) {
          state.bestLapTime = lapDuration;
        }
        state.lapStartTime = raceTime;
        state.currentLapTime = 0;
        completedLap = true;

        if (state.lap >= totalLaps) {
          state.finished = true;
          state.finishTime = raceTime;
          finishedRace = true;
        } else {
          state.lap += 1;
        }
        state.highestSector = 0;
        state.sectorsCleared = 0;
      } else if (currentSector !== 0) {
        state.highestSector = currentSector;
        state.sectorsCleared += 1;
      }
    }

    // Continuous progress metric for live race standings
    if (state.lap === 1 && state.sectorsCleared === 0 && proj.t > 0.85) {
      state.totalProgress = proj.t - 1;
    } else {
      state.totalProgress = (state.lap - 1) + proj.t;
    }
  }

  return { hitWall, completedLap, finishedRace };
}

export function resolveCarCollisions(cars: CarState[]): boolean {
  let collided = false;
  const minRadius = 2.35;
  const minDistSq = minRadius * minRadius;

  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.position.x - a.position.x;
      const dz = b.position.z - a.position.z;
      const distSq = dx * dx + dz * dz;

      if (distSq > 0.0001 && distSq < minDistSq) {
        collided = true;
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minRadius - dist;

        const totalMass = a.spec.mass + b.spec.mass;
        const aShare = b.spec.mass / totalMass;
        const bShare = a.spec.mass / totalMass;

        a.position.x -= nx * overlap * aShare;
        a.position.z -= nz * overlap * aShare;
        b.position.x += nx * overlap * bShare;
        b.position.z += nz * overlap * bShare;

        const rvx = b.velocity.x - a.velocity.x;
        const rvz = b.velocity.z - a.velocity.z;
        const velAlongNormal = rvx * nx + rvz * nz;

        if (velAlongNormal < 0) {
          const restitution = 0.45;
          const jImpulse = -(1 + restitution) * velAlongNormal / (1 / a.spec.mass + 1 / b.spec.mass);
          a.velocity.x -= (jImpulse / a.spec.mass) * nx;
          a.velocity.z -= (jImpulse / a.spec.mass) * nz;
          b.velocity.x += (jImpulse / b.spec.mass) * nx;
          b.velocity.z += (jImpulse / b.spec.mass) * nz;
        }
      }
    }
  }

  return collided;
}

export function updateSlipstreamStates(cars: CarState[]): void {
  const fwd = new THREE.Vector3();
  for (const car of cars) {
    car.slipstreaming = false;
    if (car.speedMs < 25) continue;

    getCarForward(car.heading, fwd);
    for (const other of cars) {
      if (other === car) continue;
      const dx = other.position.x - car.position.x;
      const dz = other.position.z - car.position.z;
      const along = dx * fwd.x + dz * fwd.z;
      if (along > 6 && along < 34) {
        const lateralSq = dx * dx + dz * dz - along * along;
        if (lateralSq < 7.5) {
          car.slipstreaming = true;
          break;
        }
      }
    }
  }
}
