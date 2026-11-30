import { describe, expect, it } from 'vitest';
import { computeBotInput } from '../src/ai/BotController';
import { BOT_PROFILES } from '../src/config/bots';
import { CARS, getCarById } from '../src/config/cars';
import { DIFFICULTIES } from '../src/config/difficulty';
import { createInitialCarState, stepCarPhysics } from '../src/physics/CarPhysics';
import { formatTime, ScoreStorage } from '../src/storage/ScoreStorage';
import { CircuitTrack } from '../src/track/CircuitTrack';

describe('CircuitTrack', () => {
  it('builds a ~8.7km closed loop calibrated for 2-3 minute laps', () => {
    const track = new CircuitTrack();
    expect(track.totalLength).toBeGreaterThan(8200);
    expect(track.totalLength).toBeLessThan(9200);
    expect(track.samples.length).toBe(2000);
    expect(track.boostPads.length).toBeGreaterThanOrEqual(4);

    const first = track.samples[0].position;
    const last = track.samples[track.samples.length - 1].position;
    expect(first.distanceTo(last)).toBeLessThan(12);
  });
});

describe('Cars, Bots & Difficulty Configs', () => {
  it('defines 3 distinct player cars and 4 unique bot personalities', () => {
    expect(CARS).toHaveLength(3);
    expect(BOT_PROFILES).toHaveLength(4);
    const personalities = new Set(BOT_PROFILES.map((b) => b.personality));
    expect(personalities.size).toBe(4);
  });

  it('scales AI pace across easy < medium < hard', () => {
    expect(DIFFICULTIES.easy.aiPaceMultiplier).toBeLessThan(DIFFICULTIES.medium.aiPaceMultiplier);
    expect(DIFFICULTIES.medium.aiPaceMultiplier).toBeLessThan(DIFFICULTIES.hard.aiPaceMultiplier);
  });
});

describe('CarPhysics & Lap Time Calibration', () => {
  it('completes 1 full lap in between 120s and 180s (2-3 minutes)', () => {
    const track = new CircuitTrack();
    const bot = BOT_PROFILES[1]; // Vanguard (consistent precision)
    const spec = getCarById('valkyrie');
    const car = createInitialCarState({
      id: bot.id,
      name: bot.name,
      isPlayer: false,
      spec,
      accentColor: bot.accentColor,
      neonHex: bot.neonHex,
      track,
      gridDistanceBehindStart: 5,
      lateralOffset: 0,
    });

    const dt = 1 / 60;
    let raceTime = 0;
    let completed = false;
    const maxSimTime = 220;

    while (raceTime < maxSimTime && !completed) {
      raceTime += dt;
      const { input, paceMultiplier } = computeBotInput({
        profile: bot,
        difficulty: DIFFICULTIES.medium,
        car,
        allCars: [car],
        playerProgress: car.totalProgress,
        track,
        raceTime,
      });
      const res = stepCarPhysics(car, input, track, dt, raceTime, 5, 1.0, paceMultiplier);
      if (res.completedLap) {
        completed = true;
      }
    }

    expect(completed).toBe(true);
    expect(car.lapTimes[0]).toBeGreaterThanOrEqual(120);
    expect(car.lapTimes[0]).toBeLessThanOrEqual(180);
  });
});

describe('ScoreStorage (localStorage)', () => {
  function createMemoryStorage() {
    const map = new Map<string, string>();
    return {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
      removeItem: (k: string) => {
        map.delete(k);
      },
    };
  }

  it('persists records per difficulty, tracks best times, and recovers from corrupt JSON', () => {
    const mem = createMemoryStorage();
    const store = new ScoreStorage(mem);

    const r1 = store.saveRaceResult({
      difficulty: 'medium',
      carId: 'valkyrie',
      carName: 'Valkyrie X1',
      position: 2,
      totalTimeSec: 740.5,
      bestLapSec: 145.2,
    });
    expect(r1.isNewBestRace).toBe(true);
    expect(r1.isNewBestLap).toBe(true);
    expect(r1.records.medium.wins).toBe(0);

    const r2 = store.saveRaceResult({
      difficulty: 'medium',
      carId: 'titan',
      carName: 'Apex Titan',
      position: 1,
      totalTimeSec: 710.1,
      bestLapSec: 139.8,
    });
    expect(r2.isNewBestRace).toBe(true);
    expect(r2.records.medium.wins).toBe(1);
    expect(r2.records.medium.history[0].carId).toBe('titan');

    // Corrupt data fallback
    mem.setItem('neon_apex_racing_v1', '{not-valid-json');
    const recovered = store.loadAll();
    expect(recovered.medium.racesCompleted).toBe(0);

    expect(formatTime(145.25)).toBe('02:25.25');
  });
});
