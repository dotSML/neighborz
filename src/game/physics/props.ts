import type { BlockMaterial, PropKind, Vec2 } from '../types.ts';

export const GAS_GRILL_BLAST = {
  radius: 148,
  damage: 68,
  force: 0.28,
  fuseMin: 0.14,
  fuseJitter: 0.08,
  label: 'PROPANE BOOM!',
  color: '#fb923c',
} as const;

export const TV_SHORT_CIRCUIT = {
  radius: 155,
  neighborDamage: 16,
  propDamage: 48,
  maxArcs: 3,
  label: 'SHORT CIRCUIT!',
  color: '#38bdf8',
} as const;

export const COUCH_BOUNCE = {
  minProjectileSpeed: 2.0,
  wearDamagePerBounce: 18,
  restitutionBoost: 1.08,
  minUpwardVy: -10.4,
  neighborFallReduction: 0.25, // 75% fall-slam damage cushioned by landing on a couch!
  label: 'BOING!',
  color: '#f472b6',
} as const;

export function isElectricProp(propKind?: PropKind): boolean {
  return propKind === 'tv' || propKind === 'arcade';
}

export function isExplosiveProp(propKind?: PropKind): boolean {
  return (
    propKind === 'tnt' ||
    propKind === 'gas_grill' ||
    propKind === 'firework_stash' ||
    propKind === 'steam_boiler'
  );
}

/**
 * Computes an energetic cartoon trampoline rebound when a projectile hits a bouncy couch/mattress.
 */
export function computeCouchBounceVelocity(
  preVx: number,
  preVy: number,
  couchPos: Vec2,
  projPos: Vec2
): Vec2 {
  const speed = Math.hypot(preVx, preVy);
  const offsetX = Math.max(-1, Math.min(1, (projPos.x - couchPos.x) / 36));
  const boostedSpeed = Math.min(24, Math.max(11.5, speed * COUCH_BOUNCE.restitutionBoost));

  // Reflect vertically upward with playful lateral angle influenced by entry & cushion offset
  const rawVx = preVx * 0.78 + offsetX * 4.5;
  const rawVy = Math.min(COUCH_BOUNCE.minUpwardVy, -Math.abs(preVy) * 0.88 - 5.2);
  const mag = Math.max(1, Math.hypot(rawVx, rawVy));
  return {
    x: (rawVx / mag) * boostedSpeed,
    y: Math.min(-8.5, (rawVy / mag) * boostedSpeed),
  };
}

export function shouldRicochetOffSteel(
  material: BlockMaterial,
  weapon: string,
  relSpeed: number
): boolean {
  if (material !== 'steel') return false;
  if (weapon === 'donkey' || weapon === 'babzooka' || weapon === 'firework') return false;
  return relSpeed > 3.5;
}
