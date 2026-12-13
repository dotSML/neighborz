import type { HatStyle, NeighborBlueprint, TeamId, Vec2, WeaponId } from '../types.ts';

export interface FamilyMemberTemplate {
  name: string;
  role: string;
  signatureWeapon: WeaponId;
  shirtColor: string;
  hairColor: string;
  skinColor: string;
  hatStyle: HatStyle;
  bodyScale: number;
}

/**
 * Full eccentric Maple House (Left) & Oak House (Right) family rosters!
 * Includes all 7 Classic Core weapons (Boom-Cow, Toddler Sniper, Triple Cannon,
 * Heavy Boulder, Bazooka, Flappy Bomb-Bird, Steerable Firework) plus Bonus Roster characters
 * (Grumpy Grandpa Boomerang, Mole Miner Drill, Professor Magnet Vortex).
 */
export const LEFT_CORE_FAMILY: ReadonlyArray<FamilyMemberTemplate> = [
  {
    name: 'Granny Hazel',
    role: 'Boom-Cow',
    signatureWeapon: 'cow',
    shirtColor: '#dc493a',
    hairColor: '#e2e8f0',
    skinColor: '#f6cfa6',
    hatStyle: 'bun',
    bodyScale: 1.0,
  },
  {
    name: 'Baby Pip',
    role: 'Toddler Sniper',
    signatureWeapon: 'sniper',
    shirtColor: '#ef4444',
    hairColor: '#fbbf24',
    skinColor: '#fde0c4',
    hatStyle: 'pacifier',
    bodyScale: 0.78,
  },
  {
    name: 'Uncle Gus',
    role: 'Triple Cannon',
    signatureWeapon: 'cannon',
    shirtColor: '#e67e22',
    hairColor: '#5c4033',
    skinColor: '#eab68a',
    hatStyle: 'cap',
    bodyScale: 1.04,
  },
  {
    name: 'Big Hank',
    role: 'Heavy Boulder',
    signatureWeapon: 'boulder',
    shirtColor: '#b45309',
    hairColor: '#3f2718',
    skinColor: '#e5ad81',
    hatStyle: 'hard_hat',
    bodyScale: 1.15,
  },
  {
    name: 'Sgt. Roxie',
    role: 'Bazooka',
    signatureWeapon: 'babzooka',
    shirtColor: '#be123c',
    hairColor: '#1e1b4b',
    skinColor: '#d99b72',
    hatStyle: 'beret',
    bodyScale: 1.0,
  },
  {
    name: 'Kid Leo',
    role: 'Flappy Bomb-Bird',
    signatureWeapon: 'bird',
    shirtColor: '#f59e0b',
    hairColor: '#3b2417',
    skinColor: '#f5c79e',
    hatStyle: 'beanie',
    bodyScale: 0.92,
  },
  {
    name: 'Sparky Sam',
    role: 'Steerable Firework',
    signatureWeapon: 'firework',
    shirtColor: '#ec4899',
    hairColor: '#f97316',
    skinColor: '#f6cfa6',
    hatStyle: 'visor',
    bodyScale: 0.96,
  },
];

export const RIGHT_CORE_FAMILY: ReadonlyArray<FamilyMemberTemplate> = [
  {
    name: 'Chef Bruno',
    role: 'Boom-Cow',
    signatureWeapon: 'cow',
    shirtColor: '#2563eb',
    hairColor: '#2c1e16',
    skinColor: '#e0a97e',
    hatStyle: 'chef',
    bodyScale: 1.02,
  },
  {
    name: 'Toddler Mimi',
    role: 'Toddler Sniper',
    signatureWeapon: 'sniper',
    shirtColor: '#3b82f6',
    hairColor: '#f472b6',
    skinColor: '#f8d2b0',
    hatStyle: 'pacifier',
    bodyScale: 0.78,
  },
  {
    name: 'Aunt Marge',
    role: 'Triple Cannon',
    signatureWeapon: 'cannon',
    shirtColor: '#0284c7',
    hairColor: '#b45309',
    skinColor: '#f4c7a1',
    hatStyle: 'visor',
    bodyScale: 1.0,
  },
  {
    name: 'Crusher Tiny',
    role: 'Heavy Boulder',
    signatureWeapon: 'boulder',
    shirtColor: '#1d4ed8',
    hairColor: '#0f172a',
    skinColor: '#c6865c',
    hatStyle: 'hard_hat',
    bodyScale: 1.15,
  },
  {
    name: 'Major Vance',
    role: 'Bazooka',
    signatureWeapon: 'babzooka',
    shirtColor: '#4338ca',
    hairColor: '#475569',
    skinColor: '#eab68a',
    hatStyle: 'beret',
    bodyScale: 1.02,
  },
  {
    name: 'Skater Zoe',
    role: 'Flappy Bomb-Bird',
    signatureWeapon: 'bird',
    shirtColor: '#0d9488',
    hairColor: '#1e1b4b',
    skinColor: '#c6865c',
    hatStyle: 'headband',
    bodyScale: 0.94,
  },
  {
    name: 'Pyro Penny',
    role: 'Steerable Firework',
    signatureWeapon: 'firework',
    shirtColor: '#06b6d4',
    hairColor: '#a855f7',
    skinColor: '#f4c7a1',
    hatStyle: 'beanie',
    bodyScale: 0.96,
  },
];

export const LEFT_BONUS_FAMILY: ReadonlyArray<FamilyMemberTemplate> = [
  {
    name: 'Grumpy Grandpa',
    role: 'Wrecking Boomerang',
    signatureWeapon: 'boomerang',
    shirtColor: '#b91c1c',
    hairColor: '#cbd5e1',
    skinColor: '#eab68a',
    hatStyle: 'beret',
    bodyScale: 1.02,
  },
  {
    name: 'Digger Dan',
    role: 'Burrowing Mole',
    signatureWeapon: 'mole',
    shirtColor: '#ca8a04',
    hairColor: '#422006',
    skinColor: '#e5ad81',
    hatStyle: 'hard_hat',
    bodyScale: 1.05,
  },
  {
    name: 'Prof. Gizmo',
    role: 'Magnet Vortex',
    signatureWeapon: 'magnet',
    shirtColor: '#9333ea',
    hairColor: '#f8fafc',
    skinColor: '#f6cfa6',
    hatStyle: 'visor',
    bodyScale: 0.98,
  },
];

export const RIGHT_BONUS_FAMILY: ReadonlyArray<FamilyMemberTemplate> = [
  {
    name: 'Grandpa Otis',
    role: 'Wrecking Boomerang',
    signatureWeapon: 'boomerang',
    shirtColor: '#1e40af',
    hairColor: '#cbd5e1',
    skinColor: '#d99b72',
    hatStyle: 'beret',
    bodyScale: 1.02,
  },
  {
    name: 'Tunneler Tessa',
    role: 'Burrowing Mole',
    signatureWeapon: 'mole',
    shirtColor: '#0f766e',
    hairColor: '#3f2718',
    skinColor: '#f4c7a1',
    hatStyle: 'hard_hat',
    bodyScale: 1.0,
  },
  {
    name: 'Dr. Volt',
    role: 'Magnet Vortex',
    signatureWeapon: 'magnet',
    shirtColor: '#6d28d9',
    hairColor: '#e2e8f0',
    skinColor: '#c6865c',
    hatStyle: 'visor',
    bodyScale: 0.98,
  },
];

export interface RosterBuildOptions {
  teamSize?: number; // 1..6 (defaults to 6 for full street compatibility)
  bonusWeapons?: boolean;
  magnetBombEnabled?: boolean;
}

/**
 * Builds a team's neighbor blueprints scaled cleanly from 1v1 up to 6v6 (including uneven squads like 1v3),
 * optionally weaving in Steerable Firework and Bonus Weapons (Boomerang, Burrowing Mole, Magnet Vortex)!
 */
export function buildTeamRosterBlueprints(
  team: TeamId,
  spots: ReadonlyArray<Vec2>,
  opts: RosterBuildOptions = {}
): NeighborBlueprint[] {
  const dir = team === 'left' ? 1 : -1;
  const clampedSize = Math.max(1, Math.min(spots.length, Math.round(opts.teamSize ?? 6)));
  const core = team === 'left' ? LEFT_CORE_FAMILY : RIGHT_CORE_FAMILY;
  const bonus = team === 'left' ? LEFT_BONUS_FAMILY : RIGHT_BONUS_FAMILY;

  // Build selected squad list cleanly
  let squad: FamilyMemberTemplate[];
  if (opts.bonusWeapons) {
    // Mix iconic core weapons with Firework + Boomerang + Mole (+ Magnet if enabled)
    const bonusPool: FamilyMemberTemplate[] = [
      core[0], // Boom-Cow
      core[6], // Steerable Firework
      bonus[0], // Grumpy Grandpa Boomerang
      bonus[1], // Burrowing Mole
      opts.magnetBombEnabled ? bonus[2] : core[2], // Magnet Vortex or Triple Cannon
      core[1], // Toddler Sniper
    ];
    squad = bonusPool.slice(0, clampedSize);
  } else {
    squad = core.slice(0, clampedSize);
  }

  return squad.map((member, idx) => {
    const spot = spots[idx % spots.length];
    return {
      ...member,
      x: spot.x * dir,
      y: spot.y,
    };
  });
}
