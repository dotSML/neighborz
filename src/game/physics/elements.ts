import { GRAVITY_Y, GROUND_Y, LEFT_HOUSE_X, RIGHT_HOUSE_X } from '../constants.ts';
import type { BlockMaterial, PropKind, TeamId, Vec2, WeaponId } from '../types.ts';

export const FIRE_LIVE_DURATION_SEC = 1.5;
export const FIRE_TURN_BURN_TICKS = 2;
export const FIRE_TURN_DAMAGE = 22;
export const FIRE_SPREAD_RADIUS = 96;
export const FIRE_JOINT_WEAKEN_SCALE = 0.65;

const STEEL_CONTACT_GAP_PX = 14;
const VOLCANO_AIR_DRAG_PER_SEC = 0.003 * 60;

export function isFlammableMaterial(mat: BlockMaterial): boolean {
  return mat === 'wood' || mat === 'roof';
}

export function isFlammableProp(propKind?: PropKind): boolean {
  return (
    propKind === 'bookshelf' ||
    propKind === 'couch' ||
    propKind === 'plant' ||
    propKind === 'lantern' ||
    propKind === 'tnt' ||
    propKind === 'gas_grill' ||
    propKind === 'firework_stash'
  );
}

export function shouldWeaponIgnite(weapon: WeaponId): boolean {
  return weapon === 'firework' || weapon === 'babzooka' || weapon === 'holy' || weapon === 'banana';
}

export function shouldPropIgniteOnDestroy(propKind?: PropKind): boolean {
  return (
    propKind === 'tnt' ||
    propKind === 'gas_grill' ||
    propKind === 'firework_stash' ||
    propKind === 'lantern'
  );
}

export interface FireSpreadSource {
  id?: string;
  x: number;
  y: number;
}

export interface FireSpreadCandidate {
  id: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
  material: BlockMaterial;
  propKind?: PropKind;
  isStatic?: boolean;
  burning?: boolean;
}

export interface FireSpreadTarget {
  targetId: string;
  from: Vec2;
  to: Vec2;
  dist: number;
}

function pointToBlockDistance(
  px: number,
  py: number,
  bx: number,
  by: number,
  bw?: number,
  bh?: number
): { dist: number; closestX: number; closestY: number } {
  if (bw !== undefined && bh !== undefined && bw > 0 && bh > 0) {
    const halfW = bw * 0.5;
    const halfH = bh * 0.5;
    const closestX = Math.max(bx - halfW, Math.min(bx + halfW, px));
    const closestY = Math.max(by - halfH, Math.min(by + halfH, py));
    return { dist: Math.hypot(px - closestX, py - closestY), closestX, closestY };
  }
  return { dist: Math.hypot(px - bx, py - by), closestX: bx, closestY: by };
}

/**
 * Finds deterministic, deduplicated flammable blocks within `radius` of any fire source.
 * Uses edge-aware AABB distance when candidate dimensions (`w`, `h`) are provided so wide
 * adjacent beams and slabs catch fire cleanly at touching seams.
 */
export function findFireSpreadTargets(
  sources: ReadonlyArray<FireSpreadSource>,
  candidates: ReadonlyArray<FireSpreadCandidate>,
  radius: number = FIRE_SPREAD_RADIUS
): FireSpreadTarget[] {
  if (!Number.isFinite(radius) || radius <= 0 || sources.length === 0 || candidates.length === 0) {
    return [];
  }

  const bestByTarget = new Map<string, FireSpreadTarget>();

  for (const cand of candidates) {
    if (cand.isStatic || cand.burning) continue;
    if (!Number.isFinite(cand.x) || !Number.isFinite(cand.y)) continue;
    if (!isFlammableMaterial(cand.material) && !isFlammableProp(cand.propKind)) continue;

    for (const src of sources) {
      if (src.id !== undefined && src.id === cand.id) continue;
      if (!Number.isFinite(src.x) || !Number.isFinite(src.y)) continue;

      const { dist } = pointToBlockDistance(src.x, src.y, cand.x, cand.y, cand.w, cand.h);
      if (dist > radius) continue;

      const existing = bestByTarget.get(cand.id);
      if (!existing || dist < existing.dist) {
        bestByTarget.set(cand.id, {
          targetId: cand.id,
          from: { x: src.x, y: src.y },
          to: { x: cand.x, y: cand.y },
          dist,
        });
      }
    }
  }

  return Array.from(bestByTarget.values()).sort((a, b) =>
    a.dist !== b.dist ? a.dist - b.dist : a.targetId.localeCompare(b.targetId)
  );
}

export interface SteelGridBlock {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  material: BlockMaterial;
  isStatic?: boolean;
}

export interface SteelGridJoint {
  blockAId: string;
  blockBId: string;
}

export interface ElectricArcSegment {
  from: Vec2;
  to: Vec2;
}

export interface ElectricGridResult {
  shockedSteelIds: string[];
  arcs: ElectricArcSegment[];
}

function aabbGap(a: SteelGridBlock, b: SteelGridBlock): number {
  const dx = Math.max(0, Math.abs(a.x - b.x) - (a.w + b.w) * 0.5);
  const dy = Math.max(0, Math.abs(a.y - b.y) - (a.h + b.h) * 0.5);
  return Math.hypot(dx, dy);
}

/**
 * Conductive Steel Grid BFS: propagates an electrical surge starting from any `'steel'` block
 * within `triggerRadius` of `origin` across structural steel joints and touching steel seams
 * (up to `maxHops` hops), returning shocked steel IDs and visual arc segments.
 */
export function propagateElectricGrid(
  origin: Vec2,
  triggerRadius: number,
  steelBlocks: ReadonlyArray<SteelGridBlock>,
  joints: ReadonlyArray<SteelGridJoint>,
  maxHops: number = 6
): ElectricGridResult {
  if (
    !Number.isFinite(origin.x) ||
    !Number.isFinite(origin.y) ||
    !Number.isFinite(triggerRadius) ||
    triggerRadius < 0 ||
    maxHops < 0
  ) {
    return { shockedSteelIds: [], arcs: [] };
  }

  const steelById = new Map<string, SteelGridBlock>();
  const validSteel: SteelGridBlock[] = [];
  for (const blk of steelBlocks) {
    if (blk.material !== 'steel') continue;
    if (!Number.isFinite(blk.x) || !Number.isFinite(blk.y) || blk.w <= 0 || blk.h <= 0) continue;
    steelById.set(blk.id, blk);
    validSteel.push(blk);
  }
  if (validSteel.length === 0) {
    return { shockedSteelIds: [], arcs: [] };
  }

  const adjacency = new Map<string, Set<string>>();
  for (const blk of validSteel) {
    adjacency.set(blk.id, new Set<string>());
  }

  // 1. Explicit structural joints between steel members
  for (const j of joints) {
    if (j.blockAId === j.blockBId) continue;
    if (steelById.has(j.blockAId) && steelById.has(j.blockBId)) {
      adjacency.get(j.blockAId)!.add(j.blockBId);
      adjacency.get(j.blockBId)!.add(j.blockAId);
    }
  }

  // 2. Touching / near-touching steel girders & split transfer slabs (<= 14px gap)
  for (let i = 0; i < validSteel.length; i++) {
    const a = validSteel[i];
    for (let j = i + 1; j < validSteel.length; j++) {
      const b = validSteel[j];
      if (aabbGap(a, b) <= STEEL_CONTACT_GAP_PX) {
        adjacency.get(a.id)!.add(b.id);
        adjacency.get(b.id)!.add(a.id);
      }
    }
  }

  // Seed BFS with every steel block intersecting or within triggerRadius of origin
  const seeds: Array<{ blk: SteelGridBlock; dist: number }> = [];
  for (const blk of validSteel) {
    const { dist } = pointToBlockDistance(origin.x, origin.y, blk.x, blk.y, blk.w, blk.h);
    if (dist <= triggerRadius) {
      seeds.push({ blk, dist });
    }
  }
  if (seeds.length === 0) {
    return { shockedSteelIds: [], arcs: [] };
  }

  seeds.sort((a, b) => (a.dist !== b.dist ? a.dist - b.dist : a.blk.id.localeCompare(b.blk.id)));

  const visited = new Set<string>();
  const shockedSteelIds: string[] = [];
  const arcs: ElectricArcSegment[] = [];
  const queue: Array<{ id: string; depth: number }> = [];

  for (const seed of seeds) {
    if (visited.has(seed.blk.id)) continue;
    visited.add(seed.blk.id);
    shockedSteelIds.push(seed.blk.id);
    queue.push({ id: seed.blk.id, depth: 0 });
    if (Math.hypot(seed.blk.x - origin.x, seed.blk.y - origin.y) > 4) {
      arcs.push({
        from: { x: origin.x, y: origin.y },
        to: { x: seed.blk.x, y: seed.blk.y },
      });
    }
  }

  let head = 0;
  while (head < queue.length) {
    const { id, depth } = queue[head++];
    if (depth >= maxHops) continue;
    const curr = steelById.get(id)!;
    const neighbors = Array.from(adjacency.get(id) ?? []).sort();
    for (const nextId of neighbors) {
      if (visited.has(nextId)) continue;
      visited.add(nextId);
      const next = steelById.get(nextId)!;
      shockedSteelIds.push(nextId);
      arcs.push({
        from: { x: curr.x, y: curr.y },
        to: { x: next.x, y: next.y },
      });
      queue.push({ id: nextId, depth: depth + 1 });
    }
  }

  return { shockedSteelIds, arcs };
}

export interface LandscapeBoulderLaunch {
  rollDir: -1 | 1;
  vx: number;
  vy: number;
  frictionAir: number;
}

/**
 * Computes a high-momentum rolling launch for a center-valley boulder knocked by an impact,
 * giving it enough horizontal carry and low air drag to bowl into the opposing house.
 */
export function computeLandscapeBoulderLaunch(
  boulderX: number,
  impactFromX: number
): LandscapeBoulderLaunch {
  const safeBoulderX = Number.isFinite(boulderX) ? boulderX : 0;
  const safeImpactX = Number.isFinite(impactFromX) ? impactFromX : safeBoulderX;
  const rollDir: -1 | 1 = safeImpactX <= safeBoulderX ? 1 : -1;
  return {
    rollDir,
    vx: rollDir * 12.5,
    vy: -2.4,
    frictionAir: 0.0012,
  };
}

export interface VolcanoMagmaRockSpec {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  explosionRadius: number;
}

/**
 * Computes 3 ballistic magma rocks erupting from a center volcano vent toward `targetTeam`'s house,
 * accounting for Matter.js 60Hz velocity units, gravity (`GRAVITY_Y`), and linear air drag.
 */
export function computeVolcanoEruptionRocks(
  origin: Vec2,
  targetTeam: TeamId,
  rng: () => number = Math.random
): VolcanoMagmaRockSpec[] {
  const safeOriginX = Number.isFinite(origin.x) ? origin.x : (LEFT_HOUSE_X + RIGHT_HOUSE_X) * 0.5;
  const safeOriginY = Number.isFinite(origin.y) ? origin.y : GROUND_Y - 220;
  const targetHouseX = targetTeam === 'left' ? LEFT_HOUSE_X : RIGHT_HOUSE_X;
  const targetY = GROUND_Y - 190;
  const ay = GRAVITY_Y * 1000;
  const k = VOLCANO_AIR_DRAG_PER_SEC;

  const spreadOffsets = [-175, 0, 175];
  const flightTimes = [1.46, 1.66, 1.86];
  const rocks: VolcanoMagmaRockSpec[] = [];

  for (let i = 0; i < 3; i++) {
    const jitterX = (rng() - 0.5) * 80;
    const jitterT = (rng() - 0.5) * 0.08;
    const tx = targetHouseX + spreadOffsets[i] + jitterX;
    const T = Math.max(1.1, flightTimes[i] + jitterT);
    const dragFactor = (1 - Math.exp(-k * T)) / k;

    const dx = tx - safeOriginX;
    const dy = targetY - safeOriginY;
    const vxPxSec = dx / dragFactor;
    const vyPxSec = (dy - (ay / k) * (T - dragFactor)) / dragFactor;

    rocks.push({
      x: safeOriginX + (i - 1) * 18,
      y: safeOriginY - 24,
      vx: vxPxSec / 60,
      vy: vyPxSec / 60,
      radius: 15,
      damage: 44,
      explosionRadius: 118,
    });
  }

  return rocks;
}

export interface RedwoodPineconeDrop {
  dx: number;
  dy: number;
  vx: number;
  vy: number;
}

export interface RedwoodTimberImpulse {
  rollDir: -1 | 1;
  angularVelocity: number;
  vx: number;
  vy: number;
  pineconeDrops: RedwoodPineconeDrop[];
}

/**
 * Computes the timber-fall rotational impulse and canopy pinecone bomb drop offsets when the
 * Giant Redwood trunk is felled away from `hitFromX`.
 */
export function computeRedwoodTimberImpulse(
  trunkX: number,
  hitFromX: number
): RedwoodTimberImpulse {
  const safeTrunkX = Number.isFinite(trunkX) ? trunkX : 0;
  const safeHitX = Number.isFinite(hitFromX) ? hitFromX : safeTrunkX;
  const rollDir: -1 | 1 = safeHitX <= safeTrunkX ? 1 : -1;

  return {
    rollDir,
    angularVelocity: rollDir * 0.16,
    vx: rollDir * 4.2,
    vy: -1.8,
    pineconeDrops: [
      { dx: rollDir * 85, dy: -220, vx: rollDir * 7.8, vy: -9.5 },
      { dx: rollDir * 130, dy: -260, vx: rollDir * 10.6, vy: -11.4 },
      { dx: rollDir * 170, dy: -210, vx: rollDir * 13.2, vy: -12.6 },
    ],
  };
}
