import type { BlockMaterial, PropKind, TeamId } from '../types.ts';

export const CANTILEVER_MIN_WIDTH = 150;
export const CANTILEVER_MIN_ANGLE = 0.13;
export const CANTILEVER_CREAK_SEC = 0.18;
export const CANTILEVER_SNAP_SEC = 0.36;

export const BUTT_SLAB_STIFF_SCALE = 0.12;

export const MAGNET_STEEL_PULL_SCALE = 2.8;
export const MAGNET_ANCHORED_PULL_SCALE = 0.22;
export const MAGNET_LOOSE_PULL_SCALE = 1.18;

export const CRITICAL_WEAK_HP_RATIO = 0.48;

export interface CantileverBlockInput {
  w: number;
  h: number;
  angle: number;
  fractureDepth: number;
  isStatic?: boolean;
  material: BlockMaterial;
  activeBelowJoints: number;
  overhangTicks: number;
}

export interface CantileverEvalResult {
  nextTicks: number;
  creaking: boolean;
  emitCreak: boolean;
  shouldSnap: boolean;
}

/**
 * Evaluates whether a wide horizontal slab (`w >= 150`) is overhanging precariously
 * (`|angle| >= 0.13`, `activeBelowJoints <= 1`). Emits a creak warning at `0.18s` and
 * triggers a clean mid-span structural fracture at `0.36s`. Strictly inert at rest.
 */
export function evaluateCantileverOverhang(
  blk: CantileverBlockInput,
  dt: number
): CantileverEvalResult {
  const prev = Math.max(0, Number.isFinite(blk.overhangTicks) ? blk.overhangTicks : 0);
  if (
    blk.isStatic ||
    blk.material === 'steel' ||
    blk.material === 'glass' ||
    blk.material === 'prop' ||
    blk.fractureDepth >= 2 ||
    blk.w < CANTILEVER_MIN_WIDTH ||
    blk.w < blk.h * 2.2 ||
    !Number.isFinite(blk.angle) ||
    !Number.isFinite(dt) ||
    dt <= 0
  ) {
    return { nextTicks: 0, creaking: false, emitCreak: false, shouldSnap: false };
  }

  const isOverhanging =
    Math.abs(blk.angle) >= CANTILEVER_MIN_ANGLE && blk.activeBelowJoints <= 1;

  if (!isOverhanging) {
    return {
      nextTicks: Math.max(0, prev - dt * 2),
      creaking: false,
      emitCreak: false,
      shouldSnap: false,
    };
  }

  const nextTicks = prev + dt;
  const creaking = nextTicks >= CANTILEVER_CREAK_SEC;
  const emitCreak = prev < CANTILEVER_CREAK_SEC && nextTicks >= CANTILEVER_CREAK_SEC;
  const shouldSnap = nextTicks >= CANTILEVER_SNAP_SEC;
  return { nextTicks, creaking, emitCreak, shouldSnap };
}

/**
 * Heavy pancake collision scaler: amplifies falling masonry slab crushes (`relSpeed > 5.2 && mass > 7`)
 * to `0.54` while keeping light taps and resting contacts at the `0.24` baseline.
 */
export function computeBlockCollisionMult(relSpeed: number, mass: number): number {
  if (!Number.isFinite(relSpeed) || !Number.isFinite(mass)) return 0.24;
  return relSpeed > 5.2 && mass > 7 ? 0.54 : 0.24;
}

export interface SeamBlockGeom {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Detects whether two blocks meet at a horizontal butt-slab seam (side-by-side floor slabs
 * on the same story), where joint stiffness is scaled down by `BUTT_SLAB_STIFF_SCALE` so one
 * collapsing wing snaps cleanly instead of holding the other wing in mid-air.
 */
export function isHorizontalButtSlabSeam(a: SeamBlockGeom, b: SeamBlockGeom): boolean {
  if (
    !Number.isFinite(a.x) ||
    !Number.isFinite(a.y) ||
    !Number.isFinite(b.x) ||
    !Number.isFinite(b.y)
  ) {
    return false;
  }
  const aIsSlab = a.w >= a.h * 2.2;
  const bIsSlab = b.w >= b.h * 2.2;
  if (!aIsSlab || !bIsSlab) return false;

  const sameStoryY = Math.abs(a.y - b.y) <= Math.max(a.h, b.h) * 0.45;
  if (!sameStoryY) return false;

  const sideBySide = Math.abs(a.x - b.x) >= (a.w + b.w) * 0.42;
  return sideBySide;
}

export interface MagnetPullBlockInput {
  material: BlockMaterial;
  activeJointCount: number;
  hp: number;
  maxHp: number;
}

/**
 * Scales Magnet Bomb pull force per block so real steel girders yank violently (`2.8`),
 * intact multi-joint anchored masonry resists collapse (`0.22`), and damaged/loose beams tear out (`1.18`).
 */
export function computeMagnetBlockPullScale(blk: MagnetPullBlockInput): number {
  if (blk.material === 'steel') return MAGNET_STEEL_PULL_SCALE;
  if (blk.activeJointCount >= 2 && blk.maxHp > 0 && blk.hp > blk.maxHp * 0.85) {
    return MAGNET_ANCHORED_PULL_SCALE;
  }
  return MAGNET_LOOSE_PULL_SCALE;
}

export interface LoadBearingBlockInput {
  id: string;
  team?: TeamId;
  x: number;
  y: number;
  w: number;
  h: number;
  material: BlockMaterial;
  propKind?: PropKind;
  hp: number;
  maxHp: number;
  isStatic?: boolean;
  isLandscape?: boolean;
}

export interface LoadBearingStatus {
  loadBearing: boolean;
  criticalWeak: boolean;
}

function isStructuralMaterialLocal(mat: BlockMaterial): boolean {
  return mat === 'wood' || mat === 'brick' || mat === 'roof' || mat === 'steel';
}

/**
 * Classifies vertical load-bearing columns and key transfer slabs carrying upper structural mass
 * or perched rolling boulders, marking blocks under 48% HP as `criticalWeak` for visual telegraphing.
 */
export function classifyLoadBearingBlocks(
  blocks: ReadonlyArray<LoadBearingBlockInput>
): Map<string, LoadBearingStatus> {
  const result = new Map<string, LoadBearingStatus>();

  for (const b of blocks) {
    result.set(b.id, { loadBearing: false, criticalWeak: false });
  }

  const VERTICAL_TOUCH_TOL = 14;
  const MIN_HORIZ_OVERLAP = 6;

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.isStatic || b.isLandscape || b.propKind !== undefined || !isStructuralMaterialLocal(b.material)) {
      continue;
    }

    const isColumn = b.h >= b.w * 1.4;
    const isSlab = b.w >= b.h * 2.0;
    if (!isColumn && !isSlab) continue;

    const bTop = b.y - b.h * 0.5;
    const bLeft = b.x - b.w * 0.5;
    const bRight = b.x + b.w * 0.5;

    let upperStructuralCount = 0;
    let upperColumnCount = 0;
    let carriesBoulder = false;

    for (let j = 0; j < blocks.length; j++) {
      if (i === j) continue;
      const u = blocks[j];
      if (u.isStatic || u.isLandscape) continue;
      if (b.team !== undefined && u.team !== undefined && b.team !== u.team) continue;

      const uBottom = u.y + u.h * 0.5;
      if (Math.abs(uBottom - bTop) > VERTICAL_TOUCH_TOL) continue;

      const uLeft = u.x - u.w * 0.5;
      const uRight = u.x + u.w * 0.5;
      const overlapX = Math.min(bRight, uRight) - Math.max(bLeft, uLeft);
      if (overlapX < MIN_HORIZ_OVERLAP) continue;

      if (u.propKind === 'rolling_boulder') {
        carriesBoulder = true;
      } else if (u.propKind === undefined && isStructuralMaterialLocal(u.material)) {
        upperStructuralCount += 1;
        if (u.h >= u.w * 1.4) {
          upperColumnCount += 1;
        }
      }
    }

    const loadBearing = isColumn
      ? upperStructuralCount >= 1 || carriesBoulder
      : carriesBoulder || upperColumnCount >= 2;

    if (loadBearing) {
      const ratio = b.maxHp > 0 ? b.hp / b.maxHp : 1;
      result.set(b.id, {
        loadBearing: true,
        criticalWeak: ratio < CRITICAL_WEAK_HP_RATIO,
      });
    }
  }

  return result;
}
