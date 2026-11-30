import { CarId } from '../config/cars';
import { DifficultyId } from '../config/difficulty';

export interface RaceRecord {
  id: string;
  difficulty: DifficultyId;
  carId: CarId;
  carName: string;
  position: number;
  totalTimeSec: number;
  bestLapSec: number | null;
  timestamp: number;
}

export interface DifficultyRecords {
  bestRaceTimeSec: number | null;
  bestLapTimeSec: number | null;
  wins: number;
  racesCompleted: number;
  history: RaceRecord[];
}

export type AllScoreRecords = Record<DifficultyId, DifficultyRecords>;

const STORAGE_KEY = 'neon_apex_racing_v1';
const MAX_HISTORY_PER_DIFFICULTY = 10;

function emptyDifficultyRecords(): DifficultyRecords {
  return {
    bestRaceTimeSec: null,
    bestLapTimeSec: null,
    wins: 0,
    racesCompleted: 0,
    history: [],
  };
}

export function createEmptyStore(): AllScoreRecords {
  return {
    easy: emptyDifficultyRecords(),
    medium: emptyDifficultyRecords(),
    hard: emptyDifficultyRecords(),
  };
}

export class ScoreStorage {
  private storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

  constructor(storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>) {
    this.storage = storage ?? window.localStorage;
  }

  public loadAll(): AllScoreRecords {
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return createEmptyStore();
      const parsed = JSON.parse(raw) as Partial<AllScoreRecords>;
      const base = createEmptyStore();
      for (const diff of ['easy', 'medium', 'hard'] as const) {
        if (parsed[diff]) {
          base[diff] = {
            bestRaceTimeSec:
              typeof parsed[diff]!.bestRaceTimeSec === 'number'
                ? parsed[diff]!.bestRaceTimeSec
                : null,
            bestLapTimeSec:
              typeof parsed[diff]!.bestLapTimeSec === 'number'
                ? parsed[diff]!.bestLapTimeSec
                : null,
            wins: typeof parsed[diff]!.wins === 'number' ? parsed[diff]!.wins : 0,
            racesCompleted:
              typeof parsed[diff]!.racesCompleted === 'number'
                ? parsed[diff]!.racesCompleted
                : 0,
            history: Array.isArray(parsed[diff]!.history) ? parsed[diff]!.history : [],
          };
        }
      }
      return base;
    } catch {
      return createEmptyStore();
    }
  }

  public saveRaceResult(entry: Omit<RaceRecord, 'id' | 'timestamp'>): {
    records: AllScoreRecords;
    isNewBestRace: boolean;
    isNewBestLap: boolean;
  } {
    const all = this.loadAll();
    const bucket = all[entry.difficulty];

    const record: RaceRecord = {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
    };

    let isNewBestRace = false;
    let isNewBestLap = false;

    if (bucket.bestRaceTimeSec === null || entry.totalTimeSec < bucket.bestRaceTimeSec) {
      bucket.bestRaceTimeSec = entry.totalTimeSec;
      isNewBestRace = true;
    }

    if (
      entry.bestLapSec !== null &&
      (bucket.bestLapTimeSec === null || entry.bestLapSec < bucket.bestLapTimeSec)
    ) {
      bucket.bestLapTimeSec = entry.bestLapSec;
      isNewBestLap = true;
    }

    bucket.racesCompleted += 1;
    if (entry.position === 1) {
      bucket.wins += 1;
    }

    bucket.history.push(record);
    bucket.history.sort((a, b) => a.totalTimeSec - b.totalTimeSec);
    if (bucket.history.length > MAX_HISTORY_PER_DIFFICULTY) {
      bucket.history.length = MAX_HISTORY_PER_DIFFICULTY;
    }

    this.storage.setItem(STORAGE_KEY, JSON.stringify(all));
    return { records: all, isNewBestRace, isNewBestLap };
  }

  public clearAll(): AllScoreRecords {
    const empty = createEmptyStore();
    this.storage.removeItem(STORAGE_KEY);
    return empty;
  }
}

export function formatTime(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return '--:--.--';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const hundredths = Math.floor((seconds * 100) % 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}
