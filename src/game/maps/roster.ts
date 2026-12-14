import type {
  HatStyle,
  NeighborBlueprint,
  NeighborPassiveId,
  SquadArchetypePreset,
  TeamId,
  Vec2,
  WeaponId,
} from '../types.ts';

export interface FamilyMemberTemplate {
  name: string;
  role: string;
  signatureWeapon: WeaponId;
  passiveId: NeighborPassiveId;
  shirtColor: string;
  hairColor: string;
  skinColor: string;
  hatStyle: HatStyle;
  bodyScale: number;
}

export const PASSIVE_META: Record<
  NeighborPassiveId,
  { name: string; summary: string }
> = {
  hard_hat: {
    name: 'Hard Hat',
    summary: '40% overhead crush & debris resistance',
  },
  glass_cannon: {
    name: 'Glass Cannon',
    summary: '+22% direct-hit bonus damage',
  },
  shield_tech: {
    name: 'Shield Tech',
    summary: 'Starts match with +15 Shield HP',
  },
  medic_chef: {
    name: 'Medic Chef',
    summary: 'Scoring a KO heals lowest ally +12 HP',
  },
};

export function getNeighborPassiveId(
  hatStyle: HatStyle,
  signatureWeapon: WeaponId
): NeighborPassiveId {
  if (hatStyle === 'hard_hat' || signatureWeapon === 'boulder' || signatureWeapon === 'mole' || signatureWeapon === 'babzooka') {
    return 'hard_hat';
  }
  if (hatStyle === 'bun' || hatStyle === 'chef' || signatureWeapon === 'cow') {
    return 'medic_chef';
  }
  if (hatStyle === 'visor' || signatureWeapon === 'magnet' || signatureWeapon === 'firework' || signatureWeapon === 'cannon') {
    return 'shield_tech';
  }
  return 'glass_cannon';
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
    passiveId: 'medic_chef',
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
    passiveId: 'glass_cannon',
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
    passiveId: 'shield_tech',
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
    passiveId: 'hard_hat',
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
    passiveId: 'hard_hat',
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
    passiveId: 'glass_cannon',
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
    passiveId: 'shield_tech',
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
    passiveId: 'medic_chef',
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
    passiveId: 'glass_cannon',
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
    passiveId: 'shield_tech',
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
    passiveId: 'hard_hat',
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
    passiveId: 'hard_hat',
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
    passiveId: 'glass_cannon',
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
    passiveId: 'shield_tech',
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
    passiveId: 'glass_cannon',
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
    passiveId: 'hard_hat',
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
    passiveId: 'shield_tech',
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
    passiveId: 'glass_cannon',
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
    passiveId: 'hard_hat',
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
    passiveId: 'shield_tech',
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
  squadPreset?: SquadArchetypePreset;
  seedRng?: () => number;
}

function pickFromBucket<T>(bucket: ReadonlyArray<T>, rng?: () => number): T {
  if (!rng || bucket.length <= 1) return bucket[0];
  const idx = Math.floor(Math.max(0, Math.min(0.999999, rng())) * bucket.length);
  return bucket[idx];
}

/**
 * Builds a team's neighbor blueprints scaled cleanly from 1v1 up to 6v6 (including uneven squads like 1v3),
 * supporting all 5 Squad Archetype Presets so all 10 base weapons rotate cleanly into 4v4 Quick Match!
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
  const rng = opts.seedRng;
  const allowMagnet = opts.magnetBombEnabled !== false;

  const preset: SquadArchetypePreset =
    opts.squadPreset ?? (opts.bonusWeapons ? 'balanced' : 'classic_core');

  const allAvailable: FamilyMemberTemplate[] = [
    ...core,
    ...(opts.bonusWeapons || preset !== 'classic_core'
      ? allowMagnet
        ? bonus
        : [bonus[0], bonus[1]]
      : []),
  ];

  const dedupePush = (target: FamilyMemberTemplate[], cand: FamilyMemberTemplate) => {
    if (!target.some((m) => m.signatureWeapon === cand.signatureWeapon)) {
      target.push(cand);
    }
  };

  let squad: FamilyMemberTemplate[] = [];

  if (preset === 'classic_core') {
    squad = core.slice(0, clampedSize);
  } else if (preset === 'trickshot') {
    const order: FamilyMemberTemplate[] = [
      bonus[0], // boomerang
      core[6], // firework
      core[5], // bird
      core[1], // sniper
      allowMagnet ? bonus[2] : core[2], // magnet or cannon
      core[0], // cow
    ];
    squad = order.slice(0, clampedSize);
  } else if (preset === 'demolition') {
    const order: FamilyMemberTemplate[] = [
      core[3], // boulder
      core[4], // babzooka
      bonus[1], // mole
      core[2], // cannon
      core[0], // cow
      allowMagnet ? bonus[2] : core[6], // magnet or firework
    ];
    squad = order.slice(0, clampedSize);
  } else if (preset === 'random_draft') {
    const pool = [...allAvailable];
    if (rng) {
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.max(0, Math.min(0.999999, rng())) * (i + 1));
        const tmp = pool[i];
        pool[i] = pool[j];
        pool[j] = tmp;
      }
    }
    squad = pool.slice(0, clampedSize);
  } else {
    // 'balanced' (default Quick Match): archetype-balanced draft rotating ALL 10 base weapons across seeds!
    // Slot 0 (Heavy/Classic): cow | boulder | babzooka
    // Slot 1 (Precision/Steer): firework | sniper | bird
    // Slot 2 (Flanker/Trick): boomerang (always guaranteed in 3+ bonus squads for Trickshot diversity & test compat)
    // Slot 3 (Breacher/Anti-Steel): magnet (when enabled) | mole | cannon
    // Slots 4-5: fill remaining distinct archetypes!
    const slot0 = pickFromBucket([core[0], core[3], core[4]], rng);
    const slot1 = pickFromBucket([core[6], core[1], core[5]], rng);
    const slot2 = opts.bonusWeapons === false ? core[2] : bonus[0];
    const slot3Bucket = allowMagnet
      ? [bonus[2], bonus[1], core[2]]
      : [bonus[1], core[2], core[1]];
    const slot3 = pickFromBucket(slot3Bucket, rng);

    dedupePush(squad, slot0);
    dedupePush(squad, slot1);
    dedupePush(squad, slot2);
    dedupePush(squad, slot3);

    const fillPool = [
      bonus[1],
      allowMagnet ? bonus[2] : core[2],
      core[1],
      core[3],
      core[4],
      core[5],
      core[6],
      core[0],
      core[2],
    ];
    for (const cand of fillPool) {
      if (squad.length >= clampedSize) break;
      dedupePush(squad, cand);
    }
    squad = squad.slice(0, clampedSize);
  }

  return squad.map((member, idx) => {
    const spot = spots[idx % spots.length];
    return {
      name: member.name,
      role: member.role,
      signatureWeapon: member.signatureWeapon,
      shirtColor: member.shirtColor,
      hairColor: member.hairColor,
      skinColor: member.skinColor,
      hatStyle: member.hatStyle,
      bodyScale: member.bodyScale,
      x: spot.x * dir,
      y: spot.y,
    };
  });
}
