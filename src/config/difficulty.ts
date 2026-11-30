export type DifficultyId = 'easy' | 'medium' | 'hard';

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  description: string;
  /** Multiplier applied to AI target speeds. */
  aiPaceMultiplier: number;
  /** Cornering efficiency (0.7 - 1.05). */
  aiCorneringSkill: number;
  /** How quickly AI reacts to obstacles and lane changes. */
  aiReactionRate: number;
  /** Subtle lateral grip boost for the player on easier levels. */
  playerGripAssist: number;
  /** Subtle catch-up/pack-tightening factor. */
  rubberBandStrength: number;
}

export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    description: 'Forgiving grip assist and relaxed AI pace for cruising the neon skyline.',
    aiPaceMultiplier: 0.78,
    aiCorneringSkill: 0.78,
    aiReactionRate: 0.68,
    playerGripAssist: 1.14,
    rubberBandStrength: 0.05,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    description: 'Balanced arcade-sim physics and competitive pack racing.',
    aiPaceMultiplier: 0.92,
    aiCorneringSkill: 0.92,
    aiReactionRate: 0.86,
    playerGripAssist: 1.0,
    rubberBandStrength: 0.07,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    description: 'Razor-edge grip, aggressive late-braking bots, and championship pace.',
    aiPaceMultiplier: 1.03,
    aiCorneringSkill: 1.02,
    aiReactionRate: 1.0,
    playerGripAssist: 0.95,
    rubberBandStrength: 0.04,
  },
};

export const DIFFICULTY_LIST: readonly DifficultyConfig[] = [
  DIFFICULTIES.easy,
  DIFFICULTIES.medium,
  DIFFICULTIES.hard,
];
