import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { computeBotInput } from '../ai/BotController';
import { WebAudioSynth } from '../audio/WebAudioSynth';
import { BOT_PROFILES } from '../config/bots';
import { CarId, CARS, getCarById } from '../config/cars';
import { DIFFICULTIES, DifficultyId } from '../config/difficulty';
import {
  CarControlInput,
  CarState,
  createInitialCarState,
  getCarForward,
  resolveCarCollisions,
  stepCarPhysics,
  updateSlipstreamStates,
} from '../physics/CarPhysics';
import { formatTime, ScoreStorage } from '../storage/ScoreStorage';
import { CircuitTrack } from '../track/CircuitTrack';
import { buildCarMesh, CarVisualRig } from '../world/CarMeshFactory';
import { CityEnvironment } from '../world/CityEnvironment';

export const DEFAULT_LAPS = 5;
export const MIN_LAPS = 1;
export const MAX_LAPS = 10;

export interface HudSnapshot {
  position: number;
  totalCars: number;
  lap: number;
  totalLaps: number;
  currentLapTime: number;
  bestLapTime: number | null;
  totalRaceTime: number;
  speedKmh: number;
  boosting: boolean;
  slipstreaming: boolean;
  wrongWay: boolean;
  countdownText: string | null;
}

export interface RaceFinishedData {
  standings: Array<{
    position: number;
    name: string;
    isPlayer: boolean;
    personalityLabel?: string;
    carName: string;
    neonHex: string;
    totalTimeSec: number | null;
    bestLapSec: number | null;
  }>;
  isNewBestRace: boolean;
  isNewBestLap: boolean;
}

export interface GameCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onRaceFinished: (data: RaceFinishedData) => void;
  onPauseToggle: (paused: boolean) => void;
}

interface CarEntity {
  state: CarState;
  rig: CarVisualRig;
}

export class GameController {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private track: CircuitTrack;
  private cityEnv: CityEnvironment;

  private entities: CarEntity[] = [];
  private garageGroup = new THREE.Group();
  private garageCarRig: CarVisualRig | null = null;

  private mode: 'garage' | 'countdown' | 'racing' | 'paused' | 'finished' = 'garage';
  private selectedCarId: CarId = 'valkyrie';
  private selectedDifficulty: DifficultyId = 'medium';
  private totalLaps = DEFAULT_LAPS;

  private raceTime = 0;
  private countdownTimer = 0;
  private lastCountdownStep = 4;
  private accumulator = 0;
  private lastFrameTime = 0;
  private animFrameId = 0;

  private keys = new Set<string>();
  private touchState = {
    left: false,
    right: false,
    gas: false,
    brake: false,
    drift: false,
  };
  private cameraPos = new THREE.Vector3(0, 6, 12);
  private cameraLookAt = new THREE.Vector3(0, 1, 0);

  private minimapCanvas: HTMLCanvasElement;
  private minimapCtx: CanvasRenderingContext2D;
  private minimapTrackPath: Array<{ x: number; y: number }> = [];

  public readonly audio = new WebAudioSynth();
  public readonly storage = new ScoreStorage();
  private callbacks: GameCallbacks;

  constructor(
    canvas: HTMLCanvasElement,
    minimapCanvas: HTMLCanvasElement,
    callbacks: GameCallbacks
  ) {
    this.callbacks = callbacks;
    this.minimapCanvas = minimapCanvas;
    this.minimapCtx = minimapCanvas.getContext('2d')!;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    const isCoarsePointer = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, isCoarsePointer ? 1.5 : 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060915);
    this.scene.fog = new THREE.FogExp2(0x060915, 0.00145);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.5, 1600);

    // Lighting
    const hemi = new THREE.HemisphereLight(0x4cc9f0, 0x0b0c18, 0.9);
    this.scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xdbeafe, 1.35);
    dir.position.set(160, 280, 120);
    this.scene.add(dir);

    const rim = new THREE.DirectionalLight(0xff2a85, 0.45);
    rim.position.set(-180, 90, -160);
    this.scene.add(rim);

    // Build track & city
    this.track = new CircuitTrack();
    this.cityEnv = new CityEnvironment(this.track);
    this.scene.add(this.cityEnv.group);

    this.buildMinimapProjection();
    this.setupGaragePreview();

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    this.lastFrameTime = performance.now();
    this.loop(this.lastFrameTime);
  }

  private buildMinimapProjection(): void {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < this.track.samples.length; i += 8) {
      const p = this.track.samples[i].position;
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }

    const pad = 16;
    const w = this.minimapCanvas.width - pad * 2;
    const h = this.minimapCanvas.height - pad * 2;
    const scale = Math.min(w / (maxX - minX), h / (maxZ - minZ));
    const offsetX = pad + (w - (maxX - minX) * scale) / 2;
    const offsetY = pad + (h - (maxZ - minZ) * scale) / 2;

    this.minimapTrackPath = [];
    for (let i = 0; i < this.track.samples.length; i += 8) {
      const p = this.track.samples[i].position;
      this.minimapTrackPath.push({
        x: offsetX + (p.x - minX) * scale,
        y: offsetY + (p.z - minZ) * scale,
      });
    }
    this.worldToMinimap = (x: number, z: number) => ({
      x: offsetX + (x - minX) * scale,
      y: offsetY + (z - minZ) * scale,
    });
  }

  private worldToMinimap: (x: number, z: number) => { x: number; y: number } = () => ({ x: 0, y: 0 });

  private setupGaragePreview(): void {
    this.scene.add(this.garageGroup);
    const padGeo = new THREE.CylinderGeometry(3.8, 4.1, 0.25, 48);
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x0d1526,
      metalness: 0.8,
      roughness: 0.2,
    });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(0, 0.12, 0);
    this.garageGroup.add(pad);

    const ringGeo = new THREE.RingGeometry(3.85, 4.05, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.26;
    this.garageGroup.add(ring);

    this.setGarageCar(this.selectedCarId);
  }

  public setGarageCar(carId: CarId): void {
    this.selectedCarId = carId;
    if (this.garageCarRig) {
      this.garageGroup.remove(this.garageCarRig.group);
    }
    const spec = getCarById(carId);
    this.garageCarRig = buildCarMesh(spec.bodyStyle, spec.primaryColor, spec.accentColor);
    this.garageCarRig.group.position.set(0, 0.25, 0);
    this.garageGroup.add(this.garageCarRig.group);
  }

  public setDifficulty(diff: DifficultyId): void {
    this.selectedDifficulty = diff;
  }

  public setTotalLaps(laps: number): void {
    this.totalLaps = Math.max(MIN_LAPS, Math.min(MAX_LAPS, Math.round(laps)));
  }

  public getTotalLaps(): number {
    return this.totalLaps;
  }

  public getTrackLengthKm(): string {
    return (this.track.totalLength / 1000).toFixed(2);
  }

  public startRace(): void {
    this.clearRaceEntities();
    this.garageGroup.visible = false;
    this.audio.startEngine();

    const playerSpec = getCarById(this.selectedCarId);
    // Starting grid: staggered 2-by-2 behind start line
    const gridSlots = [
      { dist: 16, lat: -4.2 },
      { dist: 24, lat: 4.2 },
      { dist: 32, lat: -4.2 },
      { dist: 40, lat: 4.2 },
      { dist: 48, lat: 0.0 }, // Player starts P5!
    ];

    // Spawn 4 bots with distinct personalities
    BOT_PROFILES.forEach((bot, idx) => {
      const botSpec = getCarById(bot.carId);
      const slot = gridSlots[idx];
      const state = createInitialCarState({
        id: bot.id,
        name: bot.name,
        isPlayer: false,
        personalityLabel: bot.title,
        spec: botSpec,
        accentColor: bot.accentColor,
        neonHex: bot.neonHex,
        track: this.track,
        gridDistanceBehindStart: slot.dist,
        lateralOffset: slot.lat,
      });
      const rig = buildCarMesh(botSpec.bodyStyle, bot.primaryColor, bot.accentColor);
      this.scene.add(rig.group);
      this.entities.push({ state, rig });
    });

    // Spawn player
    const pSlot = gridSlots[4];
    const playerState = createInitialCarState({
      id: 'player',
      name: 'You',
      isPlayer: true,
      spec: playerSpec,
      accentColor: playerSpec.accentColor,
      neonHex: playerSpec.neonHex,
      track: this.track,
      gridDistanceBehindStart: pSlot.dist,
      lateralOffset: pSlot.lat,
    });
    const playerRig = buildCarMesh(playerSpec.bodyStyle, playerSpec.primaryColor, playerSpec.accentColor);
    this.scene.add(playerRig.group);
    this.entities.push({ state: playerState, rig: playerRig });

    this.syncCarMeshes(0);
    this.snapCameraBehindPlayer(playerState);

    this.raceTime = 0;
    this.countdownTimer = 3.2;
    this.lastCountdownStep = 4;
    this.mode = 'countdown';
  }

  public togglePause(): void {
    if (this.mode === 'racing') {
      this.mode = 'paused';
      this.audio.stopEngine();
      this.callbacks.onPauseToggle(true);
    } else if (this.mode === 'paused') {
      this.mode = 'racing';
      this.audio.startEngine();
      this.callbacks.onPauseToggle(false);
    }
  }

  public returnToGarage(): void {
    this.clearRaceEntities();
    this.audio.stopEngine();
    this.garageGroup.visible = true;
    this.setGarageCar(this.selectedCarId);
    this.mode = 'garage';
  }

  private clearRaceEntities(): void {
    for (const ent of this.entities) {
      this.scene.remove(ent.rig.group);
    }
    this.entities = [];
  }

  private getPlayerEntity(): CarEntity | undefined {
    return this.entities.find((e) => e.state.isPlayer);
  }

  private readPlayerInput(): CarControlInput {
    const kbThrottle = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
    const kbBrake = this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0;
    const kbLeft = this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0;
    const kbRight = this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0;
    const kbHandbrake = this.keys.has('Space');

    const throttle = Math.max(kbThrottle, this.touchState.gas ? 1 : 0);
    const brake = Math.max(kbBrake, this.touchState.brake ? 1 : 0);
    const left = kbLeft || this.touchState.left ? 1 : 0;
    const right = kbRight || this.touchState.right ? 1 : 0;

    return {
      throttle,
      brake,
      steer: left - right,
      handbrake: kbHandbrake || this.touchState.drift,
    };
  }

  public setTouchControl(
    control: 'left' | 'right' | 'gas' | 'brake' | 'drift',
    active: boolean
  ): void {
    this.touchState[control] = active;
  }

  public triggerReset(): void {
    this.resetPlayerToTrack();
  }

  private resetPlayerToTrack(): void {
    const player = this.getPlayerEntity();
    if (!player || this.mode !== 'racing') return;
    const s = player.state.projection.sample;
    player.state.position.copy(s.position);
    player.state.velocity.set(0, 0, 0);
    player.state.heading = Math.atan2(-s.tangent.x, -s.tangent.z);
  }

  private handleResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.keys.add(e.code);
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.mode === 'racing' || this.mode === 'paused') {
        this.togglePause();
      }
    } else if (e.code === 'KeyR') {
      this.resetPlayerToTrack();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private loop = (now: number): void => {
    this.animFrameId = requestAnimationFrame(this.loop);
    const rawDt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    if (this.mode === 'garage') {
      this.updateGarageCamera(rawDt, now / 1000);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.mode === 'paused') {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.mode === 'countdown') {
      this.countdownTimer -= rawDt;
      const step = Math.ceil(this.countdownTimer);
      if (step < this.lastCountdownStep && step >= 1) {
        this.lastCountdownStep = step;
        this.audio.playCountdownBeep(false);
      }
      if (this.countdownTimer <= 0) {
        this.mode = 'racing';
        this.audio.playCountdownBeep(true);
      }
      this.updateRaceCamera(rawDt);
      this.pushHudUpdate(
        this.countdownTimer > 0.2 ? String(Math.max(1, Math.ceil(this.countdownTimer))) : 'GO!'
      );
      this.renderer.render(this.scene, this.camera);
      return;
    }

    // Fixed-timestep physics simulation
    const fixedDt = 1 / 60;
    this.accumulator += rawDt;
    let steps = 0;
    while (this.accumulator >= fixedDt && steps < 4) {
      if (this.mode === 'racing') {
        this.stepSimulation(fixedDt);
      }
      this.accumulator -= fixedDt;
      steps++;
    }

    this.syncCarMeshes(rawDt);
    this.updateRaceCamera(rawDt);
    this.drawMinimap();

    if (this.mode === 'racing') {
      this.pushHudUpdate(null);
    }

    this.renderer.render(this.scene, this.camera);
  };

  private stepSimulation(dt: number): void {
    this.raceTime += dt;
    const diff = DIFFICULTIES[this.selectedDifficulty];
    const playerEnt = this.getPlayerEntity();
    const playerProgress = playerEnt ? playerEnt.state.totalProgress : 0;

    updateSlipstreamStates(this.entities.map((e) => e.state));

    for (const ent of this.entities) {
      if (ent.state.finished) continue;

      if (ent.state.isPlayer) {
        const input = this.readPlayerInput();
        const res = stepCarPhysics(
          ent.state,
          input,
          this.track,
          dt,
          this.raceTime,
          this.totalLaps,
          diff.playerGripAssist,
          1.0
        );
        if (res.hitWall) {
          this.audio.playCollision();
        }
        if (res.completedLap && !res.finishedRace) {
          this.audio.playLapChime();
        }
        if (res.finishedRace) {
          this.handlePlayerFinished();
        }
        this.audio.updateEngine(
          ent.state.speedMs,
          ent.state.spec.topSpeedMs,
          ent.state.boostTimer > 0
        );
      } else {
        const profile = BOT_PROFILES.find((b) => b.id === ent.state.id) ?? BOT_PROFILES[0];
        const { input, paceMultiplier } = computeBotInput({
          profile,
          difficulty: diff,
          car: ent.state,
          allCars: this.entities.map((e) => e.state),
          playerProgress,
          track: this.track,
          raceTime: this.raceTime,
        });
        stepCarPhysics(
          ent.state,
          input,
          this.track,
          dt,
          this.raceTime,
          this.totalLaps,
          1.0,
          paceMultiplier
        );
      }
    }

    const collided = resolveCarCollisions(this.entities.map((e) => e.state));
    if (collided && playerEnt && playerEnt.state.speedMs > 12) {
      this.audio.playCollision();
    }
  }

  private handlePlayerFinished(): void {
    this.mode = 'finished';
    this.audio.stopEngine();

    const sorted = this.getSortedStandings();
    const playerIndex = sorted.findIndex((c) => c.isPlayer);
    const playerPos = playerIndex >= 0 ? playerIndex + 1 : 5;
    const player = sorted[playerIndex];

    const saveRes = this.storage.saveRaceResult({
      difficulty: this.selectedDifficulty,
      carId: this.selectedCarId,
      carName: player.spec.name,
      position: playerPos,
      totalTimeSec: player.finishTime ?? this.raceTime,
      bestLapSec: player.bestLapTime,
    });

    this.callbacks.onRaceFinished({
      standings: sorted.map((c, idx) => ({
        position: idx + 1,
        name: c.name,
        isPlayer: c.isPlayer,
        personalityLabel: c.personalityLabel,
        carName: c.spec.name,
        neonHex: c.neonHex,
        totalTimeSec: c.finishTime,
        bestLapSec: c.bestLapTime,
      })),
      isNewBestRace: saveRes.isNewBestRace,
      isNewBestLap: saveRes.isNewBestLap,
    });
  }

  private getSortedStandings(): CarState[] {
    return [...this.entities.map((e) => e.state)].sort((a, b) => {
      if (a.finished && b.finished) {
        return (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity);
      }
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
  }

  private syncCarMeshes(dt: number): void {
    for (const ent of this.entities) {
      ent.rig.group.position.copy(ent.state.position);
      ent.rig.group.rotation.y = ent.state.heading;
      ent.rig.brakeLights.emissiveIntensity = ent.state.isBraking ? 3.2 : 0.9;

      const wheelSpin = ent.state.speedMs * dt * 2.5;
      for (const w of ent.rig.allWheels) {
        w.rotation.x -= wheelSpin;
      }
      for (const fw of ent.rig.frontWheels) {
        fw.rotation.y = ent.state.steerAngle * 0.25;
      }
    }
  }

  private snapCameraBehindPlayer(player: CarState): void {
    const fwd = getCarForward(player.heading);
    this.cameraPos.copy(player.position).addScaledVector(fwd, -9.5).add(new THREE.Vector3(0, 4.2, 0));
    this.cameraLookAt.copy(player.position).addScaledVector(fwd, 10).add(new THREE.Vector3(0, 1.4, 0));
    this.camera.position.copy(this.cameraPos);
    this.camera.lookAt(this.cameraLookAt);
  }

  private updateGarageCamera(dt: number, t: number): void {
    if (this.garageCarRig) {
      this.garageCarRig.group.rotation.y += dt * 0.45;
    }
    const radius = 8.4;
    this.camera.position.set(Math.sin(t * 0.2) * radius, 3.4, Math.cos(t * 0.2) * radius);
    this.camera.lookAt(0, 0.85, 0);
    if (this.camera.fov !== 50) {
      this.camera.fov = 50;
      this.camera.updateProjectionMatrix();
    }
  }

  private updateRaceCamera(dt: number): void {
    const playerEnt = this.getPlayerEntity();
    if (!playerEnt) return;
    const p = playerEnt.state;
    const fwd = getCarForward(p.heading);

    const desiredPos = p.position
      .clone()
      .addScaledVector(fwd, -9.2 - Math.min(2.5, p.speedMs * 0.03))
      .add(new THREE.Vector3(0, 3.8 + Math.min(1.0, p.speedMs * 0.012), 0));

    const desiredLook = p.position
      .clone()
      .addScaledVector(fwd, 12)
      .add(new THREE.Vector3(0, 1.35, 0));

    const smooth = 1 - Math.exp(-9.5 * dt);
    this.cameraPos.lerp(desiredPos, smooth);
    this.cameraLookAt.lerp(desiredLook, smooth);

    this.camera.position.copy(this.cameraPos);
    this.camera.lookAt(this.cameraLookAt);

    const targetFov = 64 + Math.min(16, (p.speedMs / 80) * 14) + (p.boostTimer > 0 ? 5 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.updateProjectionMatrix();
    }
  }

  private drawMinimap(): void {
    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    ctx.clearRect(0, 0, w, h);

    if (this.minimapTrackPath.length > 1) {
      ctx.beginPath();
      ctx.moveTo(this.minimapTrackPath[0].x, this.minimapTrackPath[0].y);
      for (let i = 1; i < this.minimapTrackPath.length; i++) {
        ctx.lineTo(this.minimapTrackPath[i].x, this.minimapTrackPath[i].y);
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.45)';
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    for (const ent of this.entities) {
      const pt = this.worldToMinimap(ent.state.position.x, ent.state.position.z);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, ent.state.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = ent.state.isPlayer ? '#ffffff' : ent.state.neonHex;
      ctx.fill();
      if (ent.state.isPlayer) {
        ctx.strokeStyle = '#00f0ff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  private pushHudUpdate(countdownText: string | null): void {
    const playerEnt = this.getPlayerEntity();
    if (!playerEnt) return;
    const sorted = this.getSortedStandings();
    const pos = sorted.findIndex((c) => c.isPlayer) + 1;

    this.callbacks.onHudUpdate({
      position: pos,
      totalCars: this.entities.length,
      lap: playerEnt.state.lap,
      totalLaps: this.totalLaps,
      currentLapTime: playerEnt.state.currentLapTime,
      bestLapTime: playerEnt.state.bestLapTime,
      totalRaceTime: this.raceTime,
      speedKmh: Math.round(playerEnt.state.speedMs * 3.6),
      boosting: playerEnt.state.boostTimer > 0,
      slipstreaming: playerEnt.state.slipstreaming,
      wrongWay: playerEnt.state.wrongWay,
      countdownText,
    });
  }

  public dispose(): void {
    cancelAnimationFrame(this.animFrameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.audio.stopEngine();
    this.renderer.dispose();
  }
}

export { CARS, formatTime };
