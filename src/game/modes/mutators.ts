import { createSeededRng } from '../proceduralWorld.ts';
import type { StreetMutatorId, StreetMutatorSpec } from '../types.ts';

export const STREET_MUTATOR_ORDER: StreetMutatorId[] = [
  'moon_gravity',
  'glass_facades',
  'pinball_sky',
  'gale_winds',
  'double_crates',
  'explosive_rooms',
  'fast_sudden_death',
];

export const STREET_MUTATORS: Record<StreetMutatorId, StreetMutatorSpec> = {
  moon_gravity: {
    id: 'moon_gravity',
    name: 'Moon Gravity',
    tagline: 'Dreamy 0.58x low-G lobs soar cleanly over towering fortresses.',
    badgeColor: '#a855f7',
    icon: '🌙',
  },
  glass_facades: {
    id: 'glass_facades',
    name: 'Glass Houses',
    tagline: 'Exterior walls turn into fragile panes built for shattering chains.',
    badgeColor: '#38bdf8',
    icon: '🪟',
  },
  pinball_sky: {
    id: 'pinball_sky',
    name: 'Pinball Sky',
    tagline: 'Glowing mid-street sky bumpers stay active from Turn 1.',
    badgeColor: '#ec4899',
    icon: '🎯',
  },
  gale_winds: {
    id: 'gale_winds',
    name: 'Gale Winds',
    tagline: 'Fierce gusting crosswinds bend every arc across the block.',
    badgeColor: '#06b6d4',
    icon: '💨',
  },
  double_crates: {
    id: 'double_crates',
    name: 'Crate Rain',
    tagline: 'Extra Golden Bonus Crates & mid-match supply parachutes.',
    badgeColor: '#f59e0b',
    icon: '📦',
  },
  explosive_rooms: {
    id: 'explosive_rooms',
    name: 'Powder Kegs',
    tagline: 'Bonus TNT barrels and propane grills packed into indoor rooms.',
    badgeColor: '#ef4444',
    icon: '💥',
  },
  fast_sudden_death: {
    id: 'fast_sudden_death',
    name: 'Lightning Round',
    tagline: 'Sudden Death storm clouds roll in early on Turn 7.',
    badgeColor: '#eab308',
    icon: '⚡',
  },
};

/**
 * Deterministically rolls `count` distinct street mutator IDs for a between-round draft,
 * excluding any mutators already active in the current series whenever enough remain.
 */
export function rollMutatorDraftChoices(
  seedKey: string,
  exclude: ReadonlyArray<StreetMutatorId> = [],
  count = 3
): StreetMutatorId[] {
  const safeCount = Math.max(1, Math.min(STREET_MUTATOR_ORDER.length, Math.floor(count)));
  const excluded = new Set<StreetMutatorId>(exclude);
  const eligible = STREET_MUTATOR_ORDER.filter((id) => !excluded.has(id));
  const pool = eligible.length >= safeCount ? [...eligible] : [...STREET_MUTATOR_ORDER];
  const rng = createSeededRng(`mutators::${seedKey}`);

  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  return pool.slice(0, safeCount);
}
