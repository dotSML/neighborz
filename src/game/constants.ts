import type { MysteryBoxRewardKind } from './types.ts';

export { MATERIAL_PROPS, type MaterialSpec } from './physics/materials.ts';
export {
  BONUS_WEAPONS,
  CLASSIC_CORE_WEAPONS,
  WEAPONS,
  WEAPON_ORDER,
  WMD_WEAPONS,
} from './weapons/specs.ts';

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
