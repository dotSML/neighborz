import { GROUND_Y, LEFT_HOUSE_X, RIGHT_HOUSE_X, WORLD_WIDTH } from './constants.ts';
import type {
  PowerUpKind,
  TeamId,
  TrampolineShieldState,
  Vec2,
  WindMode,
} from './types.ts';

export const POWERUP_ORDER: ReadonlyArray<PowerUpKind> = [
  'trampoline_shield',
  'sky_bomb_rain',
  'duct_tape_repair',
  'double_overcharge',
  'gust_shifter',
];

export const POWERUP_META: Record<
  PowerUpKind,
  { name: string; banner: string; color: string; shortLabel: string }
> = {
  trampoline_shield: {
    name: 'Moving Trampoline Shield',
    banner: 'TRAMPOLINE SHIELD! (3 TURNS)',
    color: '#22d3ee',
    shortLabel: 'SHIELD',
  },
  sky_bomb_rain: {
    name: 'Sky Bomb Rain',
    banner: 'SKY BOMB RAIN! TAKE COVER!',
    color: '#f97316',
    shortLabel: 'BOMB RAIN',
  },
  duct_tape_repair: {
    name: 'Emergency Duct-Tape Repair',
    banner: 'DUCT-TAPE REPAIR & ROOF BEAM!',
    color: '#10b981',
    shortLabel: 'REPAIR',
  },
  double_overcharge: {
    name: 'Overcharge + Extra Shot',
    banner: 'OVERCHARGE +40% & EXTRA SHOT!',
    color: '#f59e0b',
    shortLabel: 'OVERCHARGE',
  },
  gust_shifter: {
    name: 'Gust Shifter',
    banner: 'GUST SHIFTER! HURRICANE WIND!',
    color: '#38bdf8',
    shortLabel: 'GUST',
  },
};

export interface CratePowerUpContext {
  earningTeam?: TeamId;
  aliveDiff?: number; // earningTeamAlive - rivalTeamAlive
  lastPowerUp?: PowerUpKind | null;
  houseIntegrityPct?: number;
}

/**
 * Picks a Golden Crate power-up with lightweight anti-snowball & comeback state weighting:
 * - Prevents leaders (`aliveDiff >= 1`) from rolling back-to-back `double_overcharge`.
 * - Favors `duct_tape_repair` & `trampoline_shield` when trailing or damaged.
 * - Avoids immediate duplicate rolls when `lastPowerUp` is provided.
 */
export function pickCratePowerUp(rng: () => number, ctx?: CratePowerUpContext): PowerUpKind {
  if (!ctx) {
    const idx = Math.floor(rng() * POWERUP_ORDER.length) % POWERUP_ORDER.length;
    return POWERUP_ORDER[idx];
  }

  const aliveDiff = ctx.aliveDiff ?? 0;
  const integrity = ctx.houseIntegrityPct ?? 100;
  const weighted: Array<{ kind: PowerUpKind; weight: number }> = POWERUP_ORDER.map((kind) => {
    let weight = 1.0;
    if (ctx.lastPowerUp && kind === ctx.lastPowerUp) {
      weight = kind === 'double_overcharge' && aliveDiff >= 1 ? 0 : 0.2;
    }
    if (kind === 'double_overcharge' && aliveDiff >= 1) {
      weight *= 0.45;
    }
    if (kind === 'duct_tape_repair' && (integrity < 78 || aliveDiff < 0)) {
      weight *= 1.65;
    }
    if (kind === 'trampoline_shield' && aliveDiff < 0) {
      weight *= 1.45;
    }
    if (kind === 'sky_bomb_rain' && aliveDiff <= 0) {
      weight *= 1.25;
    }
    return { kind, weight };
  });

  const total = weighted.reduce((acc, w) => acc + w.weight, 0);
  if (total <= 0) {
    return POWERUP_ORDER[0];
  }
  let roll = Math.max(0, Math.min(0.999999, rng())) * total;
  for (const item of weighted) {
    roll -= item.weight;
    if (roll <= 0) return item.kind;
  }
  return weighted[weighted.length - 1].kind;
}

/**
 * Computes next wind speed respecting the configured WindMode ('off' | 'gentle' | 'chaotic').
 */
export function computeWindForMode(
  currentWind: number,
  mode: WindMode,
  turnNumber: number,
  rand01: number
): number {
  if (mode === 'off') return 0;
  if (mode === 'gentle') {
    // Shift subtly every 2 turns within [-5.0, +5.0]
    if (turnNumber % 2 === 0) return currentWind;
    const delta = (rand01 * 2 - 1) * 3.0;
    const blended = currentWind * 0.55 + delta;
    return Math.round(Math.max(-5, Math.min(5, blended)) * 10) / 10;
  }
  // Chaotic (classic): shifts every turn within [-9.0, +9.0]
  const delta = (rand01 * 2 - 1) * 5.5;
  const blended = currentWind * 0.45 + delta;
  return Math.round(Math.max(-9, Math.min(9, blended)) * 10) / 10;
}

/**
 * Gust Shifter: ALWAYS shifts wind strongly in favor of the earning team
 * (pushing away from their house to carry their shots & oppose rival shots)!
 */
export function computeGustShiftWind(
  _currentWind: number,
  earningTeam: TeamId,
  rand01: number
): number {
  const favorableSign = earningTeam === 'left' ? 1 : -1;
  const strength = 7.4 + rand01 * 1.6; // 7.4 .. 9.0
  return Math.round(favorableSign * strength * 10) / 10;
}

/**
 * Spawns an animated Moving Trampoline Shield positioned symmetrically in front of the earning team's house!
 * Supports optional live `outerEdgeX` (or uncapped `houseFootprintWidth`) so colossal 1400px compounds never
 * swallow the shield inside their walls.
 */
export function createTrampolineShield(
  team: TeamId,
  houseFootprintWidth: number,
  id: string,
  outerEdgeX?: number
): TrampolineShieldState {
  const halfW = Math.max(240, houseFootprintWidth * 0.5);
  const rawX =
    outerEdgeX !== undefined
      ? team === 'left'
        ? outerEdgeX + 115
        : outerEdgeX - 115
      : team === 'left'
        ? LEFT_HOUSE_X + halfW + 115
        : RIGHT_HOUSE_X - halfW - 115;
  const midX = WORLD_WIDTH / 2;
  const x =
    team === 'left'
      ? Math.round(Math.min(midX - 120, Math.max(LEFT_HOUSE_X + 260, rawX)))
      : Math.round(Math.max(midX + 120, Math.min(RIGHT_HOUSE_X - 260, rawX)));
  const baseY = GROUND_Y - 310;
  return {
    id,
    team,
    x,
    y: baseY,
    baseY,
    amplitude: 185,
    width: 28,
    height: 156,
    turnsLeft: 3,
    phase: team === 'left' ? 0 : Math.PI * 0.5,
    flashTimer: 0.4,
  };
}

/**
 * Advances a Moving Trampoline Shield smoothly up and down along its defensive patrol track.
 */
export function stepTrampolineShield(shield: TrampolineShieldState, dt: number): void {
  shield.phase += dt * 1.85;
  shield.y = shield.baseY + Math.sin(shield.phase) * shield.amplitude;
  if (shield.flashTimer > 0) {
    shield.flashTimer = Math.max(0, shield.flashTimer - dt);
  }
}

/**
 * Checks whether an incoming enemy projectile (swept from `prevPos` to `projPos` so high-speed
 * Sniper rounds cannot tunnel through) hits a team's Moving Trampoline Shield and returns its
 * deflected velocity bouncing it right back across the yard!
 */
export function computeTrampolineDeflection(
  projPos: Vec2,
  projRadius: number,
  projVel: Vec2,
  projTeam: TeamId,
  shield: TrampolineShieldState,
  prevPos?: Vec2
): { hit: boolean; newPos: Vec2; newVel: Vec2 } | null {
  // Only deflects incoming enemy projectiles (friendly shots pass freely outward!)
  if (projTeam === shield.team) return null;

  // Check if projectile is moving TOWARD the protected house
  const movingTowardShieldHouse =
    shield.team === 'left' ? projVel.x < -1.0 : projVel.x > 1.0;
  if (!movingTowardShieldHouse) return null;

  const halfW = shield.width * 0.5 + projRadius + 4;
  const halfH = shield.height * 0.5 + projRadius + 4;

  // Swept segment (p0 -> p1) vs expanded AABB centered at (shield.x, shield.y)
  const p0 = prevPos ?? projPos;
  const x0 = p0.x - shield.x;
  const y0 = p0.y - shield.y;
  const x1 = projPos.x - shield.x;
  const y1 = projPos.y - shield.y;
  const sdx = x1 - x0;
  const sdy = y1 - y0;

  let tMin = 0;
  let tMax = 1;

  if (Math.abs(sdx) < 1e-6) {
    if (Math.abs(x0) > halfW) return null;
  } else {
    let tx1 = (-halfW - x0) / sdx;
    let tx2 = (halfW - x0) / sdx;
    if (tx1 > tx2) {
      const tmp = tx1;
      tx1 = tx2;
      tx2 = tmp;
    }
    tMin = Math.max(tMin, tx1);
    tMax = Math.min(tMax, tx2);
    if (tMin > tMax) return null;
  }

  if (Math.abs(sdy) < 1e-6) {
    if (Math.abs(y0) > halfH) return null;
  } else {
    let ty1 = (-halfH - y0) / sdy;
    let ty2 = (halfH - y0) / sdy;
    if (ty1 > ty2) {
      const tmp = ty1;
      ty1 = ty2;
      ty2 = tmp;
    }
    tMin = Math.max(tMin, ty1);
    tMax = Math.min(tMax, ty2);
    if (tMin > tMax) return null;
  }

  if (tMin < 0 || tMin > 1) return null;

  const hitY = p0.y + sdy * tMin;
  const dy = hitY - shield.y;

  const outDir = shield.team === 'left' ? 1 : -1;
  const speed = Math.max(15, Math.min(28, Math.hypot(projVel.x, projVel.y) * 1.12));
  const hitBiasY = Math.max(-0.45, Math.min(0.45, dy / Math.max(1, shield.height * 0.5)));
  const launchAngle = -0.38 + hitBiasY * 0.45; // snappy upward return arc back across the yard!
  const newVx = outDir * Math.abs(Math.cos(launchAngle)) * speed;
  const newVy = Math.min(-6.5, Math.sin(launchAngle) * speed - 3.5);

  return {
    hit: true,
    newPos: {
      x: shield.x + outDir * (halfW + 6),
      y: hitY,
    },
    newVel: { x: newVx, y: newVy },
  };
}
