import type { BlockMaterial, PropKind } from '../types.ts';

/**
 * Matter.js 0.20 runs Engine.update(engine, FIXED_DT * 1000) where Body.update sets body.velocity
 * to raw per-step displacement BEFORE collisionStart fires, and only rescales to 60Hz units inside
 * Body.updateVelocities AFTER Resolver finishes. At 120Hz (8.333ms), collisionStart sees 0.5x velocity!
 */
export const FIXED_PHYSICS_HZ = 120;
export const MATTER_BASE_HZ = 60;
export const MATTER_COLLISION_VEL_SCALE = FIXED_PHYSICS_HZ / MATTER_BASE_HZ; // 2.0 at 120Hz

export interface MaterialSpec {
  hp: number;
  density: number;
  friction: number;
  restitution: number;
  damageResist: number;
  blastOcclusion: number; // fraction of blast transmitted through this material (lower = stronger shield)
  blastForceScale: number; // impulse multiplier for radial explosions
  isStructural: boolean;
  fill: string;
  stroke: string;
}

export const MATERIAL_PROPS: Record<BlockMaterial, MaterialSpec> = {
  wood: {
    hp: 215,
    density: 0.0024,
    friction: 0.94,
    restitution: 0.04,
    damageResist: 1.65,
    blastOcclusion: 0.83,
    blastForceScale: 0.28,
    isStructural: true,
    fill: '#d49456',
    stroke: '#784820',
  },
  brick: {
    hp: 360,
    density: 0.0046,
    friction: 0.97,
    restitution: 0.03,
    damageResist: 2.08,
    blastOcclusion: 0.66,
    blastForceScale: 0.2,
    isStructural: true,
    fill: '#b85343',
    stroke: '#69251b',
  },
  glass: {
    hp: 52,
    density: 0.0014,
    friction: 0.55,
    restitution: 0.08,
    damageResist: 0.78,
    blastOcclusion: 0.95,
    blastForceScale: 0.66,
    isStructural: false,
    fill: '#9bd8f0',
    stroke: '#3a7d99',
  },
  roof: {
    hp: 265,
    density: 0.0031,
    friction: 0.95,
    restitution: 0.04,
    damageResist: 1.85,
    blastOcclusion: 0.74,
    blastForceScale: 0.25,
    isStructural: true,
    fill: '#7d3a32',
    stroke: '#421a15',
  },
  steel: {
    hp: 960,
    density: 0.0072,
    friction: 0.88,
    restitution: 0.34,
    damageResist: 3.85,
    blastOcclusion: 0.42,
    blastForceScale: 0.09,
    isStructural: true,
    fill: '#64748b',
    stroke: '#1e293b',
  },
  prop: {
    hp: 42,
    density: 0.0016,
    friction: 0.78,
    restitution: 0.12,
    damageResist: 0.82,
    blastOcclusion: 1.0,
    blastForceScale: 0.66,
    isStructural: false,
    fill: '#607d65',
    stroke: '#2d3f30',
  },
};

export interface PropOverrideSpec {
  hp: number;
  restitution?: number;
  friction?: number;
  density?: number;
  interactive: boolean;
}

export const PROP_OVERRIDES: Partial<Record<PropKind, PropOverrideSpec>> = {
  tnt: { hp: 28, interactive: true },
  gas_grill: { hp: 30, density: 0.0022, interactive: true },
  couch: { hp: 72, restitution: 0.94, friction: 0.65, interactive: true },
  tv: { hp: 38, interactive: true },
  arcade: { hp: 46, interactive: true },
  steam_boiler: { hp: 42, density: 0.0024, interactive: true },
  firework_stash: { hp: 34, interactive: true },
  rolling_boulder: { hp: 460, interactive: true },
  chandelier: { hp: 36, interactive: true },
  bell: { hp: 48, interactive: true },
  crystal: { hp: 38, interactive: true },
  bonus_crate: { hp: 24, interactive: true },
};

export function getBlockInitialHp(
  material: BlockMaterial,
  propKind?: PropKind,
  isStatic?: boolean
): number {
  if (isStatic) return 99999;
  if (propKind) {
    const override = PROP_OVERRIDES[propKind];
    if (override) return override.hp;
  }
  return MATERIAL_PROPS[material].hp;
}

export function getMaterialBlastOcclusion(material: BlockMaterial): number {
  return MATERIAL_PROPS[material].blastOcclusion;
}

export function getMaterialBlastForceScale(material: BlockMaterial): number {
  return MATERIAL_PROPS[material].blastForceScale;
}

export function isStructuralMaterial(material: BlockMaterial): boolean {
  return MATERIAL_PROPS[material].isStructural;
}

/**
 * Normalizes Matter.js 0.20 collisionStart body velocity delta into standard 60Hz velocity units,
 * matching preStepVx/Vy, Body.setVelocity, sweepFastProjectiles, and collisionActive.
 */
export function computeNormalizedCollisionRelSpeed(
  velA: { x: number; y: number },
  velB: { x: number; y: number }
): number {
  const rvx = (velA.x - velB.x) * MATTER_COLLISION_VEL_SCALE;
  const rvy = (velA.y - velB.y) * MATTER_COLLISION_VEL_SCALE;
  return Math.hypot(rvx, rvy);
}
