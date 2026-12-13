import { GROUND_Y, LEFT_HOUSE_X, RIGHT_HOUSE_X, WORLD_HEIGHT, WORLD_WIDTH } from '../constants.ts';
import type { Vec2, WorldSnapshot } from '../types.ts';

export interface CameraTargetState {
  targetCx: number;
  targetCy: number;
  targetZoom: number;
}

export interface CameraFocusHints {
  peekMap: boolean;
  impactHoldPos: Vec2 | null;
  impactHoldTimer: number;
  finalKoPos: Vec2 | null;
  finalKoTimer: number;
}

/**
 * Computes responsive base-fit zoom across 16:9 TV/desktop AND narrow/portrait phones
 * WITHOUT hard-clamping narrow screens at 0.16 (which previously clipped both houses off-screen!).
 */
export function computeResponsiveFitZoom(
  viewportW: number,
  viewportH: number,
  maxHouseH = 980
): number {
  const zx = viewportW / (WORLD_WIDTH * 1.045);
  const padH = maxHouseH > 1820 ? 740 : maxHouseH > 1520 ? 680 : maxHouseH > 1250 ? 600 : 540;
  const requiredH = Math.max(WORLD_HEIGHT * 0.96, maxHouseH + padH);
  const zy = viewportH / requiredH;
  return Math.max(0.082, Math.min(zx, zy));
}

/**
 * Computes cinematic camera targets for every phase of gameplay:
 * 1. Title Screen: smooth panoramic sway across both houses & middle zone.
 * 2. Final Match-Winning Elimination: dramatic close-up slow-mo zoom on the final KO!
 * 3. Peek Map Toggle: clean full-valley overview showing both houses & center structure.
 * 4. Projectiles in Flight: tracks multi-projectile centroid + dynamic spread zoom!
 * 5. Impact / Collapse Hold: lingers smoothly on the explosion/collapse during settling (~1.05s).
 * 6. Active Aiming (especially on narrow/mobile screens or while pulling slingshot):
 *    frames the active shooter + forward yard cleanly so mobile portrait never clips houses!
 */
export function computeCinematicCameraTarget(
  viewportW: number,
  viewportH: number,
  snap: WorldSnapshot,
  maxHouseH: number,
  isTitleMode: boolean,
  nowSec: number,
  hints: CameraFocusHints
): CameraTargetState {
  const baseZoom = computeResponsiveFitZoom(viewportW, viewportH, maxHouseH);
  const tallFrac =
    maxHouseH > 1820
      ? 0.456
      : maxHouseH > 1520
        ? 0.448
        : maxHouseH > 1360
          ? 0.42
          : maxHouseH > 1160
            ? 0.39
            : 0.34;
  const baseCy = GROUND_Y - (viewportH / baseZoom) * tallFrac;
  const isNarrowScreen = viewportW < 760;

  if (isTitleMode) {
    const titleZoom = isNarrowScreen ? Math.max(baseZoom, viewportW / 2400) : baseZoom * (maxHouseH > 1160 ? 1.01 : 1.03);
    return {
      targetZoom: titleZoom,
      targetCx: WORLD_WIDTH / 2 + Math.sin(nowSec * 0.25) * (isNarrowScreen ? 320 : 75),
      targetCy: GROUND_Y - (viewportH / titleZoom) * tallFrac,
    };
  }

  // Dramatic final match-winning KO zoom!
  if (hints.finalKoPos && hints.finalKoTimer > 0) {
    const koZoom = Math.min(1.02, Math.max(baseZoom * 1.9, 0.62));
    return {
      targetZoom: koZoom,
      targetCx: Math.max(320, Math.min(WORLD_WIDTH - 320, hints.finalKoPos.x)),
      targetCy: Math.max(-500, Math.min(GROUND_Y - 160, hints.finalKoPos.y - 20)),
    };
  }

  // Explicit "Peek Full Map" overview mode
  if (hints.peekMap) {
    return {
      targetZoom: baseZoom,
      targetCx: WORLD_WIDTH / 2,
      targetCy: Math.max(-360, Math.min(GROUND_Y - 380, baseCy)),
    };
  }

  // Multi-projectile centroid + spread framing during flight
  if (snap.projectiles.length > 0) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const pr of snap.projectiles) {
      if (pr.x < minX) minX = pr.x;
      if (pr.x > maxX) maxX = pr.x;
      if (pr.y < minY) minY = pr.y;
      if (pr.y > maxY) maxY = pr.y;
    }
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const spreadX = maxX - minX;
    const desiredFollowZoom = isNarrowScreen
      ? Math.min(0.46, Math.max(baseZoom * 1.8, 0.26))
      : Math.min(baseZoom * 1.24, 0.76);
    const spreadZoom = spreadX > 320 ? viewportW / (spreadX + 860) : desiredFollowZoom;
    const followZoom = Math.max(baseZoom, Math.min(desiredFollowZoom, spreadZoom));

    const halfVisW = viewportW / (2 * followZoom);
    const minCx = Math.min(WORLD_WIDTH / 2, halfVisW + 40);
    const maxCx = Math.max(WORLD_WIDTH / 2, WORLD_WIDTH - halfVisW - 40);
    return {
      targetZoom: followZoom,
      targetCx: Math.max(minCx, Math.min(maxCx, cx)),
      targetCy: Math.max(-720, Math.min(baseCy, cy + 110)),
    };
  }

  // Hold camera smoothly on recent explosion/collapse during settling!
  if (hints.impactHoldPos && hints.impactHoldTimer > 0 && snap.hud.phase === 'settling') {
    const holdZoom = isNarrowScreen
      ? Math.max(baseZoom * 1.75, 0.3)
      : Math.min(baseZoom * 1.18, 0.68);
    const halfVisW = viewportW / (2 * holdZoom);
    const minCx = Math.min(WORLD_WIDTH / 2, halfVisW + 40);
    const maxCx = Math.max(WORLD_WIDTH / 2, WORLD_WIDTH - halfVisW - 40);
    return {
      targetZoom: holdZoom,
      targetCx: Math.max(minCx, Math.min(maxCx, hints.impactHoldPos.x)),
      targetCy: Math.max(-460, Math.min(baseCy, hints.impactHoldPos.y - 40)),
    };
  }

  // Active Shooter Aim Framing (gentle focus while dragging on desktop; dedicated house framing on narrow/portrait phones!)
  const activeShooter = snap.neighbors.find((n) => n.id === snap.hud.activeNeighborId && n.alive);
  if ((isNarrowScreen || snap.aim?.active) && activeShooter && snap.hud.phase === 'aiming') {
    const aimZoom = isNarrowScreen
      ? Math.min(0.42, Math.max(0.24, viewportW / 1450))
      : Math.min(baseZoom * 1.12, 0.62);
    const forwardBias = activeShooter.team === 'left' ? 340 : -340;
    const focusX = (activeShooter.team === 'left' ? LEFT_HOUSE_X : RIGHT_HOUSE_X) + forwardBias;
    const halfVisW = viewportW / (2 * aimZoom);
    const minCx = Math.min(WORLD_WIDTH / 2, halfVisW + 40);
    const maxCx = Math.max(WORLD_WIDTH / 2, WORLD_WIDTH - halfVisW - 40);
    return {
      targetZoom: aimZoom,
      targetCx: Math.max(minCx, Math.min(maxCx, focusX)),
      targetCy: Math.max(-420, Math.min(GROUND_Y - 260, activeShooter.y - 120)),
    };
  }

  // Standard clean full-valley overview
  return {
    targetZoom: baseZoom,
    targetCx: WORLD_WIDTH / 2,
    targetCy: Math.max(-360, Math.min(GROUND_Y - 380, baseCy)),
  };
}
