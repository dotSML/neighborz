import type { TurnPhase } from '../types.ts';

export const DEFAULT_SETTLE_MIN_SECONDS = 0.72;
export const DEFAULT_SETTLE_HARD_TIMEOUT = 4.5;
export const PRE_TURN_DURATION = 0.16;

export function canFireInPhase(phase: TurnPhase): boolean {
  return phase === 'aiming' || phase === 'ai_thinking';
}

export function canTriggerAbilityInPhase(phase: TurnPhase): boolean {
  return phase === 'flying';
}

/**
 * Cursor-skip-proof round-robin selector.
 * Tracks the last shooter's immutable roster `index` instead of an offset into the shrinking `alive` array,
 * so losing a teammate never skips the next surviving neighbor in line.
 */
export function pickNextRoundRobinNeighbor<T extends { id: string; index: number; alive: boolean }>(
  aliveSortedByIndex: ReadonlyArray<T>,
  lastShooterIndex: number | null
): T | null {
  if (aliveSortedByIndex.length === 0) return null;
  if (lastShooterIndex === null) {
    return aliveSortedByIndex[0];
  }
  for (const candidate of aliveSortedByIndex) {
    if (candidate.index > lastShooterIndex) {
      return candidate;
    }
  }
  return aliveSortedByIndex[0];
}

export interface SettleActivityMetrics {
  activeProjectiles: number;
  activeShockwaves: number;
  activeFuses: number; // sizzling TNT, gas grills, pressurized/launching boilers
  maxRollingBoulderSpeed: number;
  maxAliveNeighborSpeed: number;
  maxStructuralBlockSpeed: number;
  maxDebrisSpeed: number;
}

export interface SettleDecision {
  action: 'reenter_flying' | 'continue' | 'resolve';
  nextSettleTimer: number;
}

/**
 * Smart physics-settle evaluator:
 * - Immediately re-enters `flying` if late structural collapses trigger secondary projectiles, shockwaves, or fuses.
 * - Waits smoothly until rolling boulders, falling blocks, tumbling neighbors, and flying debris drop below rest thresholds.
 * - Enforces a strict hard safety timeout (default 4.5s) so a rolling pebble can NEVER softlock a turn.
 */
export function evaluateSettleStep(
  metrics: SettleActivityMetrics,
  settleElapsed: number,
  settleTimer: number,
  dt: number,
  hardTimeoutSeconds = DEFAULT_SETTLE_HARD_TIMEOUT
): SettleDecision {
  if (
    metrics.activeProjectiles > 0 ||
    metrics.activeShockwaves > 0 ||
    metrics.activeFuses > 0
  ) {
    return { action: 'reenter_flying', nextSettleTimer: 0 };
  }

  // Hard safety ceiling guarantees turns never softlock on jittering rubble or rolling pebbles
  if (settleElapsed >= hardTimeoutSeconds) {
    return { action: 'resolve', nextSettleTimer: 0 };
  }

  let nextTimer = settleTimer;

  if (metrics.maxRollingBoulderSpeed > 1.15 && settleElapsed < hardTimeoutSeconds - 0.35) {
    if (nextTimer < 0.45) nextTimer = 0.45;
  } else if (settleElapsed < hardTimeoutSeconds - 0.5) {
    const activeMotion =
      metrics.maxAliveNeighborSpeed > 1.35 ||
      metrics.maxStructuralBlockSpeed > 1.95 ||
      (settleElapsed < 2.1 && metrics.maxDebrisSpeed > 3.6);
    if (activeMotion && nextTimer < 0.34) {
      nextTimer = 0.34;
    }
  }

  nextTimer -= dt;
  if (nextTimer <= 0) {
    return { action: 'resolve', nextSettleTimer: 0 };
  }
  return { action: 'continue', nextSettleTimer: nextTimer };
}
