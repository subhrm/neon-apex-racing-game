export type CarId = 'valkyrie' | 'titan' | 'phantom';

export type CarBodyStyle = 'hypercar' | 'interceptor' | 'sprint';

export interface CarSpec {
  id: CarId;
  name: string;
  tagline: string;
  bodyStyle: CarBodyStyle;
  primaryColor: number;
  accentColor: number;
  neonHex: string;
  /** Maximum speed in meters per second (1 m/s = 3.6 km/h). */
  topSpeedMs: number;
  /** Forward acceleration in m/s^2. */
  acceleration: number;
  /** Braking deceleration in m/s^2. */
  braking: number;
  /** Lateral grip and steering responsiveness multiplier. */
  handling: number;
  /** Steering angle speed in rad/s. */
  turnRate: number;
  /** Mass used in car-to-car collision impulse resolution. */
  mass: number;
  /** UI display ratings (0-100). */
  stats: {
    speed: number;
    acceleration: number;
    handling: number;
  };
}

export const CARS: readonly CarSpec[] = [
  {
    id: 'valkyrie',
    name: 'Valkyrie X1',
    tagline: 'Balanced Cyber-Hypercar',
    bodyStyle: 'hypercar',
    primaryColor: 0x1e64c8,
    accentColor: 0x00f0ff,
    neonHex: '#00f0ff',
    topSpeedMs: 79.5, // ~286 km/h
    acceleration: 29.0,
    braking: 48.0,
    handling: 1.05,
    turnRate: 2.35,
    mass: 1.0,
    stats: {
      speed: 84,
      acceleration: 82,
      handling: 86,
    },
  },
  {
    id: 'titan',
    name: 'Apex Titan',
    tagline: 'Heavy High-Velocity Interceptor',
    bodyStyle: 'interceptor',
    primaryColor: 0xd95f18,
    accentColor: 0xff8c00,
    neonHex: '#ff8c00',
    topSpeedMs: 84.0, // ~302 km/h
    acceleration: 25.5,
    braking: 44.0,
    handling: 0.9,
    turnRate: 2.0,
    mass: 1.35,
    stats: {
      speed: 96,
      acceleration: 74,
      handling: 72,
    },
  },
  {
    id: 'phantom',
    name: 'Volt Phantom',
    tagline: 'Agile Neo-Track Sprint',
    bodyStyle: 'sprint',
    primaryColor: 0xa224b8,
    accentColor: 0xff2a85,
    neonHex: '#ff2a85',
    topSpeedMs: 75.5, // ~272 km/h
    acceleration: 33.5,
    braking: 52.0,
    handling: 1.24,
    turnRate: 2.7,
    mass: 0.85,
    stats: {
      speed: 76,
      acceleration: 95,
      handling: 96,
    },
  },
];

export function getCarById(id: CarId): CarSpec {
  return CARS.find((c) => c.id === id) ?? CARS[0];
}
