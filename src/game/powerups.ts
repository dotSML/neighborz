import { GROUND_Y, LEFT_HOUSE_X, RIGHT_HOUSE_X } from './constants.ts';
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

export function pickCratePowerUp(rng: () => number): PowerUpKind {
  const idx = Math.floor(rng() * POWERUP_ORDER.length) % POWERUP_ORDER.length;
  return POWERUP_ORDER[idx];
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
 * Gust Shifter: immediately flips wind strongly against the opponent team!
 */
export function computeGustShiftWind(
  currentWind: number,
  earningTeam: TeamId,
  rand01: number
): number {
  // Blow opposite current wind (or push back against rival's shots toward earningTeam!)
  const pushAwayFromEarning = earningTeam === 'left' ? 1 : -1;
  const flipSign = Math.abs(currentWind) >= 1.5 ? -Math.sign(currentWind) : pushAwayFromEarning;
  const strength = 7.4 + rand01 * 1.6; // 7.4 .. 9.0
  return Math.round(flipSign * strength * 10) / 10;
}

/**
 * Spawns an animated Moving Trampoline Shield positioned symmetrically in front of the earning team's house!
 */
export function createTrampolineShield(
  team: TeamId,
  houseFootprintWidth: number,
  id: string
): TrampolineShieldState {
  const halfW = Math.min(540, Math.max(300, houseFootprintWidth * 0.5));
  const offset = halfW + 115;
  const x = team === 'left' ? LEFT_HOUSE_X + offset : RIGHT_HOUSE_X - offset;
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
 * Checks whether an incoming enemy projectile hits a team's Moving Trampoline Shield and returns its
 * deflected velocity bouncing it right back across the yard!
 */
export function computeTrampolineDeflection(
  projPos: Vec2,
  projRadius: number,
  projVel: Vec2,
  projTeam: TeamId,
  shield: TrampolineShieldState
): { hit: boolean; newPos: Vec2; newVel: Vec2 } | null {
  // Only deflects incoming enemy projectiles (friendly shots pass freely outward!)
  if (projTeam === shield.team) return null;

  // Check if projectile is moving TOWARD the protected house
  const movingTowardShieldHouse =
    shield.team === 'left' ? projVel.x < -1.0 : projVel.x > 1.0;
  if (!movingTowardShieldHouse) return null;

  const halfW = shield.width * 0.5 + projRadius + 4;
  const halfH = shield.height * 0.5 + projRadius + 4;
  const dx = projPos.x - shield.x;
  const dy = projPos.y - shield.y;
  if (Math.abs(dx) > halfW || Math.abs(dy) > halfH) return null;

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
      y: projPos.y,
    },
    newVel: { x: newVx, y: newVy },
  };
}
