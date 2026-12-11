import type {
  BlockMaterial,
  MysteryBoxRewardKind,
  WeaponId,
  WeaponSpec,
} from './types.ts';

export const WORLD_WIDTH = 4400;
export const WORLD_HEIGHT = 1660;
export const GROUND_Y = 1460;

export const LEFT_HOUSE_X = 960;
export const RIGHT_HOUSE_X = 3440;

export const FIXED_DT = 1 / 120; // 120Hz rock-solid deterministic physics step
export const GRAVITY_Y = 1.45; // Matter.js gravity scale tuned for punchy cartoon arcs
export const MAX_PULL_DISTANCE = 220;
export const MIN_PULL_DISTANCE = 22;
export const TURN_TIME_LIMIT = 26;
export const NEIGHBOR_MAX_HP = 60; // Punchy Neighborhood pacing: 1 direct blast or heavy beam crush can KO!

export const TEAM_META = {
  left: {
    name: 'Maple House',
    shortName: 'MAPLE',
    primary: '#d9483b',
    dark: '#96281e',
    light: '#fde8e4',
    accent: '#f59e0b',
    roofColor: '#b9382c',
    wallTint: '#f7ead6',
  },
  right: {
    name: 'Oak House',
    shortName: 'OAK',
    primary: '#2563eb',
    dark: '#1d4094',
    light: '#e0ecff',
    accent: '#0ea5e9',
    roofColor: '#2c4c7e',
    wallTint: '#e8eff7',
  },
} as const;

export const MATERIAL_PROPS: Record<
  BlockMaterial,
  {
    hp: number;
    density: number;
    friction: number;
    restitution: number;
    damageResist: number;
    fill: string;
    stroke: string;
  }
> = {
  wood: {
    hp: 215,
    density: 0.0024,
    friction: 0.94,
    restitution: 0.04,
    damageResist: 1.65,
    fill: '#d49456',
    stroke: '#784820',
  },
  brick: {
    hp: 360,
    density: 0.0046,
    friction: 0.97,
    restitution: 0.03,
    damageResist: 2.08,
    fill: '#b85343',
    stroke: '#69251b',
  },
  glass: {
    hp: 52,
    density: 0.0014,
    friction: 0.55,
    restitution: 0.08,
    damageResist: 0.78,
    fill: '#9bd8f0',
    stroke: '#3a7d99',
  },
  roof: {
    hp: 265,
    density: 0.0031,
    friction: 0.95,
    restitution: 0.04,
    damageResist: 1.85,
    fill: '#7d3a32',
    stroke: '#421a15',
  },
  prop: {
    hp: 42,
    density: 0.0016,
    friction: 0.78,
    restitution: 0.12,
    damageResist: 0.82,
    fill: '#607d65',
    stroke: '#2d3f30',
  },
};

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  cow: {
    id: 'cow',
    name: 'Catacow',
    shortName: 'Cow',
    originTag: 'neighborhood',
    keyBind: '1',
    role: 'Mini-booms on bounces 1 & 2 · Massive blast on 3rd hit!',
    abilityHint: '',
    radius: 22,
    density: 0.0046,
    restitution: 0.9,
    friction: 0.2,
    speedScale: 0.228,
    explosionRadius: 196,
    explosionDamage: 86,
    explosionForce: 0.35,
    fuseSeconds: 5.8,
    startingAmmo: -1,
    accentColor: '#f59e0b',
  },
  sniper: {
    id: 'sniper',
    name: 'Toddler Sniper',
    shortName: 'Sniper',
    originTag: 'neighborhood',
    keyBind: '2',
    role: 'Laser-sighted flat armor-piercing shot · Pierces glass & wood!',
    abilityHint: '',
    radius: 9,
    density: 0.0065,
    restitution: 0.08,
    friction: 0.25,
    speedScale: 0.365,
    gravityScale: 0.06,
    windScale: 0.08,
    explosionRadius: 58,
    explosionDamage: 62,
    explosionForce: 0.18,
    fuseSeconds: 3.2,
    startingAmmo: -1,
    accentColor: '#ef4444',
  },
  bird: {
    id: 'bird',
    name: 'Death Bird',
    shortName: 'Bird',
    originTag: 'neighborhood',
    keyBind: '3',
    role: 'Flappy bomber · Tap up to 4x mid-air to hop over tall roofs',
    abilityHint: 'Tap / Space: Flap Higher!',
    radius: 17,
    density: 0.003,
    restitution: 0.35,
    friction: 0.35,
    speedScale: 0.23,
    explosionRadius: 168,
    explosionDamage: 72,
    explosionForce: 0.28,
    fuseSeconds: 6.2,
    startingAmmo: -1,
    accentColor: '#38bdf8',
  },
  cannon: {
    id: 'cannon',
    name: 'Triple Cannon',
    shortName: 'Cannon',
    originTag: 'neighborhood',
    keyBind: '4',
    role: 'Heavy explosive shell · Tap mid-air to split into 3',
    abilityHint: 'Tap / Space: Split into 3 Shells!',
    radius: 18,
    density: 0.0056,
    restitution: 0.3,
    friction: 0.42,
    speedScale: 0.23,
    explosionRadius: 174,
    explosionDamage: 76,
    explosionForce: 0.31,
    fuseSeconds: 4.8,
    startingAmmo: -1,
    accentColor: '#64748b',
  },
  boulder: {
    id: 'boulder',
    name: 'Stone Thrower',
    shortName: 'Boulder',
    originTag: 'neighborhood',
    keyBind: '5',
    role: 'Colossal granite boulder · Smashes through 3 walls & crushes rooms!',
    abilityHint: 'Tap / Space: Meteor Crush Slam!',
    radius: 25,
    density: 0.0115,
    restitution: 0.28,
    friction: 0.65,
    speedScale: 0.226,
    windScale: 0.35,
    explosionRadius: 148,
    explosionDamage: 74,
    explosionForce: 0.34,
    fuseSeconds: 5.4,
    startingAmmo: -1,
    accentColor: '#78716c',
  },
  babzooka: {
    id: 'babzooka',
    name: 'Babzooka',
    shortName: 'Babzooka',
    originTag: 'neighborhood',
    keyBind: '6',
    role: 'Heavy-duty rocket launcher · Low-drop warhead with huge blast!',
    abilityHint: '',
    radius: 17,
    density: 0.0044,
    restitution: 0.15,
    friction: 0.35,
    speedScale: 0.252,
    gravityScale: 0.56,
    windScale: 0.45,
    explosionRadius: 214,
    explosionDamage: 92,
    explosionForce: 0.38,
    fuseSeconds: 4.6,
    startingAmmo: -1,
    accentColor: '#f97316',
  },
  firework: {
    id: 'firework',
    name: 'Fireworks',
    shortName: 'Rocket',
    originTag: 'neighborhood',
    keyBind: '7',
    role: 'Steered firework rocket · Tap to lock straight & turbo!',
    abilityHint: 'Tap / Space: Ignite Turbo Rocket!',
    radius: 16,
    density: 0.0034,
    restitution: 0.25,
    friction: 0.38,
    speedScale: 0.234,
    explosionRadius: 192,
    explosionDamage: 86,
    explosionForce: 0.33,
    fuseSeconds: 4.6,
    startingAmmo: 3,
    accentColor: '#ec4899',
  },
  banana: {
    id: 'banana',
    name: 'Banana Bomb',
    shortName: 'Banana',
    originTag: 'worms',
    keyBind: '8',
    role: 'Worms W.M.D · Bursts into 5 hyper-bouncy mini-bananas!',
    abilityHint: 'Tap / Space: Banana Split Now!',
    radius: 18,
    density: 0.0036,
    restitution: 0.92,
    friction: 0.2,
    speedScale: 0.23,
    explosionRadius: 156,
    explosionDamage: 62,
    explosionForce: 0.28,
    fuseSeconds: 3.2,
    startingAmmo: 2,
    accentColor: '#eab308',
  },
  holy: {
    id: 'holy',
    name: 'Holy Grenade',
    shortName: 'Holy',
    originTag: 'worms',
    keyBind: '9',
    role: 'Worms W.M.D · Settles, sings Hallelujah, colossal blast!',
    abilityHint: 'Tap / Space: Sing Hallelujah Now!',
    radius: 19,
    density: 0.0058,
    restitution: 0.46,
    friction: 0.62,
    speedScale: 0.222,
    explosionRadius: 268,
    explosionDamage: 112,
    explosionForce: 0.46,
    fuseSeconds: 6.2,
    startingAmmo: 1,
    accentColor: '#f59e0b',
  },
  donkey: {
    id: 'donkey',
    name: 'Concrete Donkey',
    shortName: 'Donkey',
    originTag: 'worms',
    keyBind: '0',
    role: 'Worms W.M.D · Toss flare to drop stone donkey through all 6 stories!',
    abilityHint: 'Tap / Space: Drop Donkey Here!',
    radius: 13,
    density: 0.0028,
    restitution: 0.22,
    friction: 0.55,
    speedScale: 0.234,
    explosionRadius: 156,
    explosionDamage: 86,
    explosionForce: 0.36,
    fuseSeconds: 5.2,
    startingAmmo: 1,
    accentColor: '#94a3b8',
  },
};

export const WEAPON_ORDER: WeaponId[] = [
  'cow',
  'sniper',
  'bird',
  'cannon',
  'boulder',
  'babzooka',
  'firework',
  'banana',
  'holy',
  'donkey',
];

/**
 * Strictly stationary Mystery Box positions spawned ONCE at match start.
 * Positioned along the exact center of the street (x = WORLD_WIDTH / 2) for 100% fair symmetry,
 * never moving and never respawning across turns.
 */
export const FIXED_MYSTERY_BOX_SPAWNS: ReadonlyArray<{
  id: string;
  x: number;
  y: number;
  radius: number;
  defaultReward: MysteryBoxRewardKind;
}> = [
  { id: 'mbox_high', x: WORLD_WIDTH / 2, y: GROUND_Y - 620, radius: 26, defaultReward: 'extra_turn' },
  { id: 'mbox_mid', x: WORLD_WIDTH / 2, y: GROUND_Y - 375, radius: 26, defaultReward: 'heal' },
  { id: 'mbox_low', x: WORLD_WIDTH / 2, y: GROUND_Y - 145, radius: 26, defaultReward: 'blast_boost' },
];
