import * as THREE from 'three';
import { BotProfile } from '../config/bots';
import { DifficultyConfig } from '../config/difficulty';
import { CarControlInput, CarState, getCarForward, getCarRight } from '../physics/CarPhysics';
import { CircuitTrack } from '../track/CircuitTrack';

export interface BotDecisionContext {
  profile: BotProfile;
  difficulty: DifficultyConfig;
  car: CarState;
  allCars: CarState[];
  playerProgress: number;
  track: CircuitTrack;
  raceTime: number;
}

export function computeBotInput(ctx: BotDecisionContext): {
  input: CarControlInput;
  paceMultiplier: number;
} {
  const { profile, difficulty, car, allCars, playerProgress, track, raceTime } = ctx;

  // 1. Determine desired lateral offset based on personality
  let targetLat = profile.preferredLineOffset;

  // Erratic weaving (Glitch)
  if (profile.laneWeaveAmplitude > 0.5) {
    targetLat +=
      Math.sin(raceTime * profile.laneWeaveFrequency + car.lastSampleIndex * 0.02) *
      profile.laneWeaveAmplitude;
  }

  // Find nearest car ahead within 45m
  const fwd = getCarForward(car.heading, new THREE.Vector3());
  const right = getCarRight(car.heading, new THREE.Vector3());
  let nearestAhead: { other: CarState; along: number; across: number } | null = null;

  for (const other of allCars) {
    if (other.id === car.id) continue;
    const dx = other.position.x - car.position.x;
    const dz = other.position.z - car.position.z;
    const along = dx * fwd.x + dz * fwd.z;
    if (along > 2 && along < 45) {
      const across = dx * right.x + dz * right.z;
      if (!nearestAhead || along < nearestAhead.along) {
        nearestAhead = { other, along, across };
      }
    }
  }

  if (nearestAhead) {
    // Opportunist (Shadow): seek slipstream until close, then slingshot past
    if (profile.slipstreamAffinity > 0.7 && nearestAhead.along > 10) {
      targetLat = nearestAhead.other.projection.lateralOffset;
    } else if (nearestAhead.along < 18 && Math.abs(nearestAhead.across) < 3.2) {
      // Overtake / avoidance maneuver
      const evadeDir = nearestAhead.other.projection.lateralOffset > 0 ? -1 : 1;
      const aggressionShift = 3.6 + profile.overtakeAggression * 2.0;
      targetLat = nearestAhead.other.projection.lateralOffset + evadeDir * aggressionShift;
    }
  }

  // Clamp lateral target safely inside barriers
  const safeMaxLat = track.halfWidth - 2.4;
  targetLat = THREE.MathUtils.clamp(targetLat, -safeMaxLat, safeMaxLat);

  // 2. Lookahead point along track
  const lookaheadDist = THREE.MathUtils.clamp(22 + car.speedMs * 0.62, 22, 72);
  const targetSample = track.getSampleAtDistance(car.projection.distance + lookaheadDist);
  const targetPoint = targetSample.position
    .clone()
    .addScaledVector(targetSample.right, targetLat);

  // Compute steering angle to targetPoint
  const toTargetX = targetPoint.x - car.position.x;
  const toTargetZ = targetPoint.z - car.position.z;
  const desiredHeading = Math.atan2(-toTargetX, -toTargetZ);
  let headingError = desiredHeading - car.heading;
  while (headingError > Math.PI) headingError -= Math.PI * 2;
  while (headingError < -Math.PI) headingError += Math.PI * 2;

  const steer = THREE.MathUtils.clamp(
    headingError * (1.8 + difficulty.aiReactionRate * 0.9),
    -1,
    1
  );

  // 3. Scan upcoming curvature for cornering speed
  let maxCurvature = 0;
  for (let d = 25; d <= 135; d += 15) {
    const s = track.getSampleAtDistance(car.projection.distance + d);
    maxCurvature = Math.max(maxCurvature, Math.abs(s.curvature));
  }

  const baseMaxSpeed = car.spec.topSpeedMs * difficulty.aiPaceMultiplier * profile.paceBias;
  let targetSpeed = baseMaxSpeed;

  if (maxCurvature > 0.0022) {
    const cornerSpeed =
      Math.sqrt(18.5 / maxCurvature) *
      difficulty.aiCorneringSkill *
      profile.brakingAggression;
    targetSpeed = Math.min(targetSpeed, Math.max(26, cornerSpeed));
  }

  // Consistency / erratic pace modulation
  if (profile.consistency < 0.9) {
    const wave = 1 + (1 - profile.consistency) * 0.32 * Math.sin(raceTime * 0.85);
    targetSpeed *= wave;
  }

  // Subtle rubber-banding relative to player
  const progressGap = playerProgress - car.totalProgress; // +ve if player is ahead
  const rubberBand = THREE.MathUtils.clamp(
    progressGap * difficulty.rubberBandStrength * 2.5,
    -difficulty.rubberBandStrength,
    difficulty.rubberBandStrength
  );

  const paceMultiplier =
    difficulty.aiPaceMultiplier * profile.paceBias * (1 + rubberBand);

  // 4. Throttle / Brake control
  const speedError = targetSpeed - car.speedMs;
  let throttle = 1.0;
  let brake = 0.0;

  if (speedError < -4.0) {
    throttle = 0.0;
    brake = THREE.MathUtils.clamp((-speedError - 4.0) / 18, 0.15, 0.95);
  } else if (speedError < 0) {
    throttle = 0.25;
  }

  return {
    input: {
      throttle,
      brake,
      steer,
      handbrake: Math.abs(headingError) > 0.55 && car.speedMs > 38,
    },
    paceMultiplier,
  };
}
