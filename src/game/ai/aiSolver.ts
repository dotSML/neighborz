import {
  GRAVITY_Y,
  GROUND_Y,
  LEFT_HOUSE_X,
  MAX_PULL_DISTANCE,
  MIN_PULL_DISTANCE,
  RIGHT_HOUSE_X,
  WEAPONS,
  WORLD_WIDTH,
} from '../constants.ts';
import { computeSlingshotVelocity, predictTrajectory, raycastSegmentAgainstOBB } from '../rules.ts';
import type {
  AiDifficulty,
  BlockState,
  MysteryBoxState,
  NeighborState,
  ProjectileState,
  SkySurpriseState,
  TeamId,
  TrampolineShieldState,
  Vec2,
  WeaponId,
} from '../types.ts';

export interface AiShotPlan {
  pull: Vec2;
  targetPos: Vec2;
  targetKind: 'neighbor' | 'crate' | 'prop' | 'beam';
  plannedTriggerAtX?: number;
  plannedSteerTarget?: Vec2;
  shouldUseAbility?: boolean;
}

export interface AiWorldContext {
  team: TeamId;
  shooterOrigin: Vec2;
  weapon: WeaponId;
  wind: number;
  gravityMult: number;
  difficulty: AiDifficulty;
  blocks: ReadonlyArray<BlockState>;
  neighbors: ReadonlyArray<NeighborState>;
  trampolineShields: ReadonlyArray<TrampolineShieldState>;
  mysteryBoxes?: ReadonlyArray<MysteryBoxState>;
  skySurprises?: ReadonlyArray<SkySurpriseState>;
  rng: () => number;
}

const DIFFICULTY_PARAMS: Record<
  AiDifficulty,
  { spreadX: number; spreadY: number; abilityChance: number; cratePriority: number; propPriority: number }
> = {
  casual: { spreadX: 0.11, spreadY: 0.095, abilityChance: 0.55, cratePriority: 0.5, propPriority: 0.45 },
  normal: { spreadX: 0.052, spreadY: 0.044, abilityChance: 0.84, cratePriority: 0.88, propPriority: 0.85 },
  ruthless: { spreadX: 0.016, spreadY: 0.014, abilityChance: 0.98, cratePriority: 1.15, propPriority: 1.15 },
};

/**
 * Solves for the exact slingshot pull vector accounting for gravity, wind, AND Matter.js's true
 * exponential air drag (`frictionAir = 0.003` -> decay rate `0.180/s` in 60Hz units)!
 */
export function solveBallisticPull(
  origin: Vec2,
  target: Vec2,
  wind: number,
  weapon: WeaponId,
  gravityMult: number,
  flightTimeSec: number
): { pull: Vec2; clamped: boolean } {
  const spec = WEAPONS[weapon];
  const gScale = (spec.gravityScale ?? 1) * gravityMult;
  const wScale = spec.windScale ?? 1;

  const ay = GRAVITY_Y * 1000 * gScale;
  const ax = wind * 28 * wScale;
  const t = Math.max(0.32, Math.min(3.4, flightTimeSec));

  // Analytical integral of velocity under exponential drag k = 0.180/s:
  // x(t) = x0 + vx0 * (1 - e^-kt)/k + ax * (t/k - (1 - e^-kt)/k^2)
  const k = 0.18;
  const expTerm = Math.exp(-k * t);
  const velFactor = (1 - expTerm) / k;
  const accFactor = (t - velFactor) / k;

  const vxPxPerSec = (target.x - origin.x - ax * accFactor) / Math.max(0.15, velFactor);
  const vyPxPerSec = (target.y - origin.y - ay * accFactor) / Math.max(0.15, velFactor);

  // Convert back from px/s to Matter 60Hz velocity units -> slingshot pull vector
  const speedScale = spec.speedScale;
  let pullX = -(vxPxPerSec / 60) / speedScale;
  let pullY = -(vyPxPerSec / 60) / speedScale;

  let mag = Math.hypot(pullX, pullY);
  let clamped = false;
  if (mag > MAX_PULL_DISTANCE) {
    clamped = true;
    const s = MAX_PULL_DISTANCE / mag;
    pullX *= s;
    pullY *= s;
    mag = MAX_PULL_DISTANCE;
  } else if (mag < MIN_PULL_DISTANCE + 8) {
    const s = (MIN_PULL_DISTANCE + 16) / Math.max(1, mag);
    pullX *= s;
    pullY *= s;
  }

  return { pull: { x: pullX, y: pullY }, clamped };
}

/**
 * Simulates a candidate trajectory forward and returns how close it gets to `target` without
 * slamming prematurely into terrain, friendly walls, or an enemy Moving Trampoline Shield.
 */
function scoreCandidateArc(
  ctx: AiWorldContext,
  pull: Vec2,
  target: Vec2
): { minDist: number; blockedEarly: boolean; hitsShield: boolean } {
  const { velocity, valid } = computeSlingshotVelocity(pull, ctx.weapon);
  if (!valid) return { minDist: 9999, blockedEarly: true, hitsShield: false };

  const stepDt = 1 / 30;
  const pts = predictTrajectory(ctx.shooterOrigin, velocity, ctx.wind, 115, stepDt, ctx.weapon, ctx.gravityMult);
  const enemyShields = ctx.trampolineShields.filter((s) => s.team !== ctx.team);

  let minDist = Infinity;
  let blockedEarly = false;
  let hitsShield = false;
  let prevRayPt = ctx.shooterOrigin;
  const ownHouseX = ctx.team === 'left' ? LEFT_HOUSE_X : RIGHT_HOUSE_X;

  for (let i = 0; i < pts.length; i++) {
    const pt = pts[i];
    const d = Math.hypot(pt.x - target.x, pt.y - target.y);
    if (d < minDist) minDist = d;
    if (d < 46) break; // Clean direct arrival!
    if (pt.y > GROUND_Y - 6) {
      blockedEarly = minDist > 120;
      break;
    }

    // Check enemy Trampoline Shield interception
    for (const sh of enemyShields) {
      if (Math.abs(pt.x - sh.x) < 28 && Math.abs(pt.y - sh.y) < sh.height * 0.55) {
        hitsShield = true;
      }
    }

    // Ignore own house during exit window; sweep full prevRayPt -> pt segment so no odd-step raycast holes occur!
    const pastOwnHouse = Math.abs(pt.x - ownHouseX) > 420;
    if (!pastOwnHouse) {
      prevRayPt = pt;
    } else if (i % 2 === 0 || i === pts.length - 1) {
      for (let bIdx = 0; bIdx < ctx.blocks.length; bIdx++) {
        const blk = ctx.blocks[bIdx];
        if (!blk.isStatic && blk.material !== 'steel' && blk.material !== 'brick') continue;
        if (Math.hypot(blk.x - target.x, blk.y - target.y) < 110) continue; // Target's own cover is fine
        const hit = raycastSegmentAgainstOBB(prevRayPt, pt, blk, blk.w, blk.h, blk.angle, 14);
        if (hit) {
          blockedEarly = true;
          break;
        }
      }
      prevRayPt = pt;
    }
    if (blockedEarly) break;
  }

  return { minDist, blockedEarly, hitsShield };
}

/**
 * Tactically selects the best target (exposed enemy neighbor, Golden Bonus Crate, explosive room prop,
 * or load-bearing lower beam) and computes a drag-accurate multi-arc slingshot pull!
 */
export function planSmartAiShot(ctx: AiWorldContext): AiShotPlan {
  const enemyTeam: TeamId = ctx.team === 'left' ? 'right' : 'left';
  const enemyHouseX = enemyTeam === 'left' ? LEFT_HOUSE_X : RIGHT_HOUSE_X;
  const params = DIFFICULTY_PARAMS[ctx.difficulty];
  const hasEnemyShield = ctx.trampolineShields.some((s) => s.team === enemyTeam);

  interface CandidateTarget {
    pos: Vec2;
    kind: 'neighbor' | 'crate' | 'prop' | 'beam';
    score: number;
  }

  const candidates: CandidateTarget[] = [];

  // 1. Alive enemy neighbors (bonus for low HP or exposed high perches)
  for (const nbr of ctx.neighbors) {
    if (nbr.team !== enemyTeam || !nbr.alive) continue;
    const lowHpBonus = (1 - nbr.hp / Math.max(1, nbr.maxHp)) * 24;
    const heightBonus = Math.max(0, (GROUND_Y - nbr.y) / 40);
    candidates.push({
      pos: { x: nbr.x, y: nbr.y - 16 },
      kind: 'neighbor',
      score: 100 + lowHpBonus + heightBonus + ctx.rng() * 18,
    });
  }

  // 2. Neutral Golden Bonus Crates & mid-street Mystery Boxes / Sky Surprises
  for (const blk of ctx.blocks) {
    if (blk.propKind === 'bonus_crate') {
      candidates.push({
        pos: { x: blk.x, y: blk.y },
        kind: 'crate',
        score: (94 + ctx.rng() * 24) * params.cratePriority,
      });
    }
  }
  if (ctx.mysteryBoxes) {
    for (const box of ctx.mysteryBoxes) {
      candidates.push({
        pos: { x: box.x, y: box.y },
        kind: 'crate',
        score: (88 + ctx.rng() * 20) * params.cratePriority,
      });
    }
  }
  if (ctx.skySurprises && ctx.weapon === 'sniper') {
    for (const sky of ctx.skySurprises) {
      candidates.push({
        pos: { x: sky.x, y: sky.y },
        kind: 'crate',
        score: (92 + ctx.rng() * 22) * params.cratePriority,
      });
    }
  }

  // 3. Explosive/reactive enemy room props (TNT, Gas Grill, Steam Boiler, TV, Firework Stash)
  for (const blk of ctx.blocks) {
    if (blk.team !== enemyTeam || !blk.propKind) continue;
    if (
      blk.propKind === 'tnt' ||
      blk.propKind === 'gas_grill' ||
      blk.propKind === 'steam_boiler' ||
      blk.propKind === 'firework_stash' ||
      blk.propKind === 'tv'
    ) {
      candidates.push({
        pos: { x: blk.x, y: blk.y },
        kind: 'prop',
        score: (96 + ctx.rng() * 20) * params.propPriority,
      });
    }
  }

  // 4. Load-bearing lower structural columns on the enemy house (especially with Boulder/Mole/Sniper!)
  const heavyBreaker = ctx.weapon === 'boulder' || ctx.weapon === 'mole' || ctx.weapon === 'sniper';
  if (heavyBreaker) {
    const loadBeams = ctx.blocks
      .filter(
        (b) =>
          b.team === enemyTeam &&
          !b.isStatic &&
          b.material !== 'steel' &&
          b.h > b.w &&
          b.y > GROUND_Y - 260
      )
      .slice(0, 4);
    for (const beam of loadBeams) {
      candidates.push({
        pos: { x: beam.x, y: beam.y },
        kind: 'beam',
        score: 84 + (1 - beam.hp / Math.max(1, beam.maxHp)) * 28 + ctx.rng() * 14,
      });
    }
  }

  if (candidates.length === 0) {
    candidates.push({
      pos: { x: enemyHouseX, y: GROUND_Y - 180 },
      kind: 'neighbor',
      score: 50,
    });
  }

  // Sort candidates and inspect top 4 (casual picks more randomly from top 5)
  candidates.sort((a, b) => b.score - a.score);
  const poolSize = ctx.difficulty === 'casual' ? Math.min(5, candidates.length) : Math.min(4, candidates.length);

  let bestPlan: AiShotPlan | null = null;
  let bestScore = -Infinity;

  for (let cIdx = 0; cIdx < poolSize; cIdx++) {
    const cand = candidates[cIdx];
    const dist = Math.hypot(cand.pos.x - ctx.shooterOrigin.x, cand.pos.y - ctx.shooterOrigin.y);

    // For Boomerang against a Trampoline Shield or front wall, aim past the enemy house so Return Whip hits the rear!
    const aimTarget: Vec2 =
      ctx.weapon === 'boomerang' && (hasEnemyShield || ctx.difficulty === 'ruthless')
        ? {
            x: cand.pos.x + (ctx.team === 'left' ? 320 : -320),
            y: Math.min(cand.pos.y - 160, GROUND_Y - 360),
          }
        : cand.pos;

    // Candidate flight times: direct/flat, standard arc, high lob (over shields/mountains)
    const baseT =
      ctx.weapon === 'sniper'
        ? Math.max(0.38, Math.min(1.05, dist / 2350))
        : ctx.weapon === 'babzooka'
          ? Math.max(0.85, Math.min(2.05, dist / 1420))
          : Math.max(1.25, Math.min(2.65, dist / 1020));

    const timeOptions =
      ctx.weapon === 'sniper'
        ? [baseT]
        : hasEnemyShield
          ? [baseT * 1.28, baseT * 1.12, baseT * 0.92]
          : [baseT, baseT * 1.22, baseT * 0.86];

    for (const ft of timeOptions) {
      const { pull, clamped } = solveBallisticPull(
        ctx.shooterOrigin,
        aimTarget,
        ctx.wind,
        ctx.weapon,
        ctx.gravityMult,
        ft
      );
      const evalRes = scoreCandidateArc(ctx, pull, aimTarget);
      let total = cand.score - evalRes.minDist * 0.28;
      if (evalRes.blockedEarly) total -= 55;
      if (evalRes.hitsShield && ctx.weapon !== 'boomerang') total -= 70;
      if (clamped) total -= 20;

      if (total > bestScore) {
        bestScore = total;
        bestPlan = {
          pull,
          targetPos: cand.pos,
          targetKind: cand.kind,
          plannedTriggerAtX:
            ctx.weapon === 'boulder' || ctx.weapon === 'mole' || ctx.weapon === 'donkey' || ctx.weapon === 'magnet'
              ? cand.pos.x
              : ctx.weapon === 'boomerang'
                ? aimTarget.x
                : undefined,
          plannedSteerTarget: ctx.weapon === 'firework' ? cand.pos : undefined,
        };
      }
    }
  }

  const chosen = bestPlan ?? {
    pull: { x: ctx.team === 'left' ? -155 : 155, y: 112 },
    targetPos: { x: enemyHouseX, y: GROUND_Y - 220 },
    targetKind: 'neighbor' as const,
  };

  // Apply human-like difficulty aim variance!
  const jitterX = (ctx.rng() * 2 - 1) * params.spreadX;
  const jitterY = (ctx.rng() * 2 - 1) * params.spreadY;
  let px = chosen.pull.x * (1 + jitterX);
  let py = chosen.pull.y * (1 + jitterY);
  const mag = Math.hypot(px, py);
  if (mag > MAX_PULL_DISTANCE) {
    px = (px / mag) * MAX_PULL_DISTANCE;
    py = (py / mag) * MAX_PULL_DISTANCE;
  }

  // Roll mid-flight ability willingness ONCE per turn (never per-tick at 120Hz!)
  const shouldUseAbility = ctx.rng() < params.abilityChance;

  return {
    ...chosen,
    pull: { x: px, y: py },
    shouldUseAbility,
  };
}

/**
 * Evaluates whether the AI should trigger its active projectile's mid-flight ability on this tick!
 */
export function shouldAiTriggerMidFlightAbility(
  proj: ProjectileState,
  plan: AiShotPlan | null,
  difficulty: AiDifficulty,
  rng: () => number
): { trigger: boolean; steerTarget?: Vec2 } {
  if (proj.isMini || (proj.abilityChargesLeft ?? 0) <= 0) {
    return { trigger: false };
  }

  // Respect once-per-turn ability roll when available (fallback to rng roll for standalone unit tests)
  if (plan && plan.shouldUseAbility === false) {
    return { trigger: false };
  }
  const params = DIFFICULTY_PARAMS[difficulty];
  const allowTrigger = () =>
    plan && plan.shouldUseAbility !== undefined ? plan.shouldUseAbility : rng() < params.abilityChance;

  const dir = proj.team === 'left' ? 1 : -1;
  const targetX = plan?.targetPos.x ?? (proj.team === 'left' ? RIGHT_HOUSE_X : LEFT_HOUSE_X);
  const triggerX = plan?.plannedTriggerAtX ?? targetX;
  const distXToTarget = (targetX - proj.x) * dir;
  const pastCenterTerrain = (proj.x - WORLD_WIDTH * 0.5) * dir > 180;

  switch (proj.weapon) {
    case 'cannon': {
      // Split into 3 spread shells ~140-410px in front of the target facade!
      if ((distXToTarget < 410 && distXToTarget > 140 && proj.age > 0.45) || proj.age > 1.15) {
        return { trigger: allowTrigger() };
      }
      return { trigger: false };
    }
    case 'bird': {
      // Flap upward whenever descending too early before reaching enemy house!
      if (distXToTarget > 240 && proj.vy > 2.4 && proj.y > GROUND_Y - 520 && proj.age > 0.4) {
        return { trigger: allowTrigger() };
      }
      return { trigger: false };
    }
    case 'firework': {
      // Gate steering past center-valley mountains/structures so AI doesn't steer straight into rocks!
      if (
        proj.age > 0.55 &&
        (pastCenterTerrain || distXToTarget < 700) &&
        (proj.vy > -1.5 || distXToTarget < 520)
      ) {
        return {
          trigger: allowTrigger(),
          steerTarget: plan?.plannedSteerTarget ?? plan?.targetPos,
        };
      }
      return { trigger: false };
    }
    case 'boulder':
    case 'mole': {
      // Trigger Meteor Slam / Power Drill Dive right over plannedTriggerAtX!
      if (Math.abs(proj.x - triggerX) < 90 && proj.y < GROUND_Y - 240 && proj.age > 0.6) {
        return { trigger: allowTrigger() };
      }
      return { trigger: false };
    }
    case 'boomerang': {
      // Honor plannedTriggerAtX when set (past enemy house), or fallback once past target by 160px!
      const pastWhipPoint =
        plan?.plannedTriggerAtX !== undefined
          ? (plan.plannedTriggerAtX - proj.x) * dir <= 20
          : distXToTarget < -160;
      if (pastWhipPoint && proj.age > 0.85) {
        return { trigger: allowTrigger() };
      }
      return { trigger: false };
    }
    case 'magnet': {
      // Deploy Magnet Vortex right over plannedTriggerAtX!
      if (Math.abs(proj.x - triggerX) < 120 && proj.y < GROUND_Y - 120 && proj.age > 0.75) {
        return { trigger: allowTrigger() };
      }
      return { trigger: false };
    }
    case 'donkey': {
      // Drop Concrete Donkey right above plannedTriggerAtX!
      if (Math.abs(proj.x - triggerX) < 75 && proj.age > 0.55) {
        return { trigger: allowTrigger() };
      }
      return { trigger: false };
    }
    case 'banana': {
      if ((distXToTarget < 260 && proj.age > 0.6) || proj.age > 1.05) {
        return { trigger: allowTrigger() };
      }
      return { trigger: false };
    }
    default:
      return { trigger: false };
  }
}
