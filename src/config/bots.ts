import { CarId } from './cars';

export type BotPersonalityId = 'aggressive' | 'cautious' | 'erratic' | 'opportunist';

export interface BotProfile {
  id: string;
  name: string;
  personality: BotPersonalityId;
  title: string;
  description: string;
  carId: CarId;
  primaryColor: number;
  accentColor: number;
  neonHex: string;
  /** Base speed bias relative to difficulty pace. */
  paceBias: number;
  /** Higher values = brakes later into corners (0.8 - 1.2). */
  brakingAggression: number;
  /** Default lateral offset from centerline in meters. */
  preferredLineOffset: number;
  /** Lateral weaving amplitude in meters (for erratic bots). */
  laneWeaveAmplitude: number;
  /** Lateral weaving frequency in rad/s. */
  laneWeaveFrequency: number;
  /** Preference for drafting behind a car ahead (0 - 1). */
  slipstreamAffinity: number;
  /** Willingness to dive inside for overtakes (0 - 1). */
  overtakeAggression: number;
  /** Consistency factor (1 = steady, <1 = pace fluctuations). */
  consistency: number;
}

export const BOT_PROFILES: readonly BotProfile[] = [
  {
    id: 'bot-blitz',
    name: 'Blitz',
    personality: 'aggressive',
    title: 'Aggressive Charger',
    description: 'Brakes late, dives up the inside, and defends every inch of asphalt.',
    carId: 'titan',
    primaryColor: 0xb91c1c,
    accentColor: 0xff3b30,
    neonHex: '#ff3b30',
    paceBias: 1.02,
    brakingAggression: 1.18,
    preferredLineOffset: -2.2,
    laneWeaveAmplitude: 0.4,
    laneWeaveFrequency: 0.5,
    slipstreamAffinity: 0.35,
    overtakeAggression: 0.95,
    consistency: 0.92,
  },
  {
    id: 'bot-vanguard',
    name: 'Vanguard',
    personality: 'cautious',
    title: 'Precision Tactician',
    description: 'Hugs the ideal racing line with early, clean braking and zero wasted motion.',
    carId: 'valkyrie',
    primaryColor: 0x059669,
    accentColor: 0x00ff9d,
    neonHex: '#00ff9d',
    paceBias: 0.98,
    brakingAggression: 0.84,
    preferredLineOffset: 0.0,
    laneWeaveAmplitude: 0.1,
    laneWeaveFrequency: 0.2,
    slipstreamAffinity: 0.25,
    overtakeAggression: 0.4,
    consistency: 0.99,
  },
  {
    id: 'bot-glitch',
    name: 'Glitch',
    personality: 'erratic',
    title: 'Erratic Wildcard',
    description: 'Weaves unpredictably across lanes with sudden bursts of speed and wild lines.',
    carId: 'phantom',
    primaryColor: 0xca8a04,
    accentColor: 0xffe600,
    neonHex: '#ffe600',
    paceBias: 1.0,
    brakingAggression: 1.05,
    preferredLineOffset: 2.5,
    laneWeaveAmplitude: 4.2,
    laneWeaveFrequency: 1.35,
    slipstreamAffinity: 0.2,
    overtakeAggression: 0.72,
    consistency: 0.76,
  },
  {
    id: 'bot-shadow',
    name: 'Shadow',
    personality: 'opportunist',
    title: 'Slipstream Opportunist',
    description: 'Stalks the draft of cars ahead and slingshots past on long neon straights.',
    carId: 'valkyrie',
    primaryColor: 0x6d28d9,
    accentColor: 0xa855f7,
    neonHex: '#a855f7',
    paceBias: 0.99,
    brakingAggression: 0.95,
    preferredLineOffset: 1.8,
    laneWeaveAmplitude: 0.5,
    laneWeaveFrequency: 0.4,
    slipstreamAffinity: 0.96,
    overtakeAggression: 0.78,
    consistency: 0.94,
  },
];
