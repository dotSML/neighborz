import { GROUND_Y } from '../constants.ts';
import type { TeamId, Vec2, WeaponId } from '../types.ts';

export const MOLE_BURROW_LAYERS = 2;
export const BOOMERANG_RETURN_ACCEL_PER_TICK = 0.24;
export const BOOMERANG_BACKSTAB_MULT = 1.35;
export const MAGNET_VORTEX_DURATION = 1.15;
export const MAGNET_VORTEX_RADIUS = 240;
export const MAGNET_PULL_STRENGTH = 0.015;
export const SNIPER_FLAK_RADIUS = 65;
export const SNIPER_FLAK_DAMAGE = 38;
export const SNIPER_JOINT_STRAIN_MULT = 3.2;
export const BABZOOKA_AFTERBURNER_SPEED = 28;
export const BABZOOKA_STEEL_MULT = 3.2;
export const BABZOOKA_BRICK_MULT = 1.5;

export function weaponHasMidFlightAbility(weapon: WeaponId, isMini: boolean): boolean {
  if (isMini) return false;
  return (
    weapon === 'cow' ||
    weapon === 'sniper' ||
    weapon === 'babzooka' ||
    weapon === 'bird' ||
    weapon === 'cannon' ||
    weapon === 'boulder' ||
    weapon === 'firework' ||
    weapon === 'mole' ||
    weapon === 'boomerang' ||
    weapon === 'magnet' ||
    weapon === 'banana' ||
    weapon === 'holy' ||
    weapon === 'donkey'
  );
}

export function getWeaponAbilityCharges(weapon: WeaponId, isMini: boolean): number {
  if (!weaponHasMidFlightAbility(weapon, isMini)) return 0;
  return weapon === 'bird' ? 4 : 1;
}

/**
 * Computes Boom-Cow Belly-Slam Stomp velocity: cancels outward rebound and plunges straight down!
 */
export function computeCowBellySlamVelocity(vel: Vec2): Vec2 {
  return {
    x: vel.x * 0.28,
    y: Math.max(20, vel.y + 14),
  };
}

/**
 * Computes Bazooka Armor-Buster Afterburner straight-line lock heading (zero gravity drop).
 */
export function computeBabzookaAfterburnerHeading(
  vel: Vec2,
  team: TeamId
): { heading: Vec2; angle: number; speed: number } {
  const dir = team === 'left' ? 1 : -1;
  const vx = Math.abs(vel.x) < 3.0 ? dir * 18 : vel.x;
  const vy = Math.abs(vel.y) < 0.8 ? 0.5 : vel.y * 0.72;
  const angle = Math.atan2(vy, vx);
  return {
    heading: { x: Math.cos(angle), y: Math.sin(angle) },
    angle,
    speed: BABZOOKA_AFTERBURNER_SPEED,
  };
}

/**
 * Computes continuous horizontal curve acceleration for Wrecking Boomerang when returning.
 */
export function computeBoomerangCurveAccel(team: TeamId): number {
  return team === 'left' ? -BOOMERANG_RETURN_ACCEL_PER_TICK : BOOMERANG_RETURN_ACCEL_PER_TICK;
}

/**
 * Computes fuse tick-tock interval in seconds — accelerates smoothly as Boom-Cow nears 0.0s!
 */
export function computeFuseTickInterval(fuseRemaining: number): number {
  if (fuseRemaining <= 0.8) return 0.14;
  if (fuseRemaining <= 1.8) return 0.25;
  return 0.45;
}

/**
 * Computes Steerable Firework's mid-flight redirected heading:
 * - If player clicked/tapped a world coordinate, steers directly toward that target!
 * - Otherwise (Spacebar / HUD trigger / AI), applies a crisp tactical course correction toward the rival house!
 */
export function computeFireworkSteerHeading(
  pos: Vec2,
  vel: Vec2,
  team: TeamId,
  targetWorld?: Vec2 | null
): { heading: Vec2; angle: number } {
  if (targetWorld) {
    const dx = targetWorld.x - pos.x;
    const dy = targetWorld.y - pos.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 28) {
      const angle = Math.atan2(dy, dx);
      return { heading: { x: Math.cos(angle), y: Math.sin(angle) }, angle };
    }
  }

  const forwardDir = team === 'left' ? 1 : -1;
  const boostVx = Math.abs(vel.x) < 3.0 ? forwardDir * 16 : vel.x;
  const highAltitude = pos.y < GROUND_Y - 460;
  const boostVy = vel.y < 1.2 ? (highAltitude ? 4.4 : 1.0) : vel.y * 1.15;
  const angle = Math.atan2(boostVy, boostVx);
  return { heading: { x: Math.cos(angle), y: Math.sin(angle) }, angle };
}

/**
 * Computes Burrowing Mole / Lawnmower Drill dive velocity when triggered mid-flight.
 */
export function computeMoleDiveVelocity(vel: Vec2, team: TeamId): Vec2 {
  const dir = team === 'left' ? 1 : -1;
  const forwardVx = Math.abs(vel.x) < 4 ? dir * 8.5 : vel.x * 0.65 + dir * 3.2;
  return {
    x: Math.max(-18, Math.min(18, forwardVx)),
    y: Math.max(19, Math.abs(vel.y) + 12),
  };
}

/**
 * Computes Wrecking Boomerang Return Whip velocity when triggered mid-flight:
 * reverses horizontal trajectory back toward the exposed rear facade with subtle lift!
 */
export function computeBoomerangWhipVelocity(vel: Vec2, team: TeamId): Vec2 {
  // Launches forward (`team === 'left'` -> +X); Return Whip reverses toward `-forwardDir`!
  const returnDir = team === 'left' ? -1 : 1;
  const speed = Math.max(16.5, Math.min(23.5, Math.hypot(vel.x, vel.y) * 1.12));
  return {
    x: returnDir * speed * 0.94,
    y: Math.min(3.5, Math.max(-6.0, vel.y * 0.35 - 1.6)),
  };
}

/**
 * Computes inward magnetic attraction force for Tactical Glue / Magnet Bomb vortex.
 */
export function computeMagnetPullForce(
  targetPos: Vec2,
  vortexPos: Vec2,
  mass: number,
  radius = MAGNET_VORTEX_RADIUS
): Vec2 {
  const dx = vortexPos.x - targetPos.x;
  const dy = vortexPos.y - targetPos.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 16 || dist > radius) return { x: 0, y: 0 };
  const falloff = 1 - dist / radius;
  const mag = MAGNET_PULL_STRENGTH * (0.35 + falloff * 0.85) * Math.min(8, mass);
  return {
    x: (dx / dist) * mag,
    y: (dy / dist) * mag - 0.0014 * Math.min(6, mass),
  };
}

/**
 * Computes a safe sky-drop spawn Y strictly ABOVE the tallest structure on the map
 * (fixing the Concrete Donkey / Meteor Shower skyscraper interior spawn bug!).
 */
export function computeSkyDropAltitude(minStructureTopY: number, clearance = 140): number {
  return Math.min(-70, Math.round(minStructureTopY - clearance));
}
