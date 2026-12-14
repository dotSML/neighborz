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
  AiPersonalityId,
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
  personality?: AiPersonalityId;
  ownFootprintWidth?: number;
  lastWhiffTarget?: Vec2 | null;
  consecutiveWhiffs?: number;
  aliveDiff?: number;
  blocks: ReadonlyArray<BlockState>;
  neighbors: ReadonlyArray<NeighborState>;
  trampolineShields: ReadonlyArray<TrampolineShieldState>;
  mysteryBoxes?: ReadonlyArray<MysteryBoxState>;
  skySurprises?: ReadonlyArray<SkySurpriseState>;
  rng: () => number;
}

export const AI_PERSONALITY_ORDER: ReadonlyArray<AiPersonalityId> = [
  'demolitionist',
  'trickshot',
  'pyromaniac',
  'sharpshooter',
];

export const AI_PERSONALITY_PROFILES: Record<
  AiPersonalityId,
  {
    label: string;
    neighborWeight: number;
    propWeight: number;
    beamWeight: number;
    crateWeight: number;
    preferHighArc: boolean;
    preferredWeapons: WeaponId[];
  }
> = {
  demolitionist: {
    label: 'Demolitionist',
    neighborWeight: 0.95,
    propWeight: 1.22,
    beamWeight: 1.48,
    crateWeight: 0.95,
    preferHighArc: false,
    preferredWeapons: ['boulder', 'mole', 'babzooka', 'cannon'],
  },
  trickshot: {
    label: 'Trickshot',
    neighborWeight: 1.0,
    propWeight: 1.1,
    beamWeight: 0.9,
    crateWeight: 1.38,
    preferHighArc: true,
    preferredWeapons: ['boomerang', 'firework', 'bird', 'magnet'],
  },
  pyromaniac: {
    label: 'Pyromaniac',
    neighborWeight: 1.0,
    propWeight: 1.55,
    beamWeight: 1.05,
    crateWeight: 1.05,
    preferHighArc: false,
    preferredWeapons: ['firework', 'cow', 'babzooka', 'banana'],
  },
  sharpshooter: {
    label: 'Sharpshooter',
    neighborWeight: 1.36,
    propWeight: 1.05,
    beamWeight: 1.2,
    crateWeight: 1.1,
    preferHighArc: false,
    preferredWeapons: ['sniper', 'firework', 'mole', 'boomerang'],
  },
};

export interface AiNeighborPickContext {
  team: TeamId;
  neighbors: ReadonlyArray<NeighborState>;
  blocks: ReadonlyArray<BlockState>;
  trampolineShields: ReadonlyArray<TrampolineShieldState>;
  personality?: AiPersonalityId;
  pendingSuperWeapon?: WeaponId | null;
  rng: () => number;
}

/**
 * Picks the smartest eligible friendly neighbor for AI in `turnOrder === 'pick'` mode,
 * honoring 1-turn Reload cooldowns and adapting to enemy shields, steel bunkers, and exposed foes.
 */
export function pickBestAiNeighbor(ctx: AiNeighborPickContext): NeighborState | null {
  const aliveFriendly = ctx.neighbors.filter((n) => n.team === ctx.team && n.alive);
  if (aliveFriendly.length === 0) return null;

  const ready = aliveFriendly.filter((n) => (n.cooldownTurns ?? 0) <= 0);
  const pool = ready.length > 0 ? ready : aliveFriendly;
  if (pool.length === 1) return pool[0];

  const enemyTeam: TeamId = ctx.team === 'left' ? 'right' : 'left';
  const hasEnemyShield = ctx.trampolineShields.some((s) => s.team === enemyTeam);
  const enemyBlocks = ctx.blocks.filter(
    (b) => b.team === enemyTeam && !b.isStatic && !b.isLandscape && !b.isNeutral
  );
  const hasEnemySteel = enemyBlocks.some((b) => b.material === 'steel');
  const hasWeakLoadBearing = enemyBlocks.some((b) => b.criticalWeak || b.loadBearing);
  const hasLowHpEnemy = ctx.neighbors.some((n) => n.team === enemyTeam && n.alive && n.hp <= 34);
  const hasIntactFortress = enemyBlocks.length >= 16;
  const profile = ctx.personality ? AI_PERSONALITY_PROFILES[ctx.personality] : null;

  let best = pool[0];
  let bestScore = -Infinity;

  for (const nbr of pool) {
    let score = 50 + ctx.rng() * 12;
    const w = nbr.signatureWeapon;

    if (profile && profile.preferredWeapons.includes(w)) {
      score += 18;
    }
    if (hasEnemyShield) {
      if (w === 'boomerang' || w === 'magnet' || w === 'bird' || w === 'firework') score += 26;
      if (w === 'sniper') score -= 18;
    }
    if (hasEnemySteel) {
      if (w === 'magnet' || w === 'babzooka' || w === 'boulder') score += 24;
      if (w === 'cow' || w === 'cannon') score -= 8;
    }
    if (hasLowHpEnemy) {
      if (w === 'sniper' || w === 'firework' || w === 'mole') score += 20;
    }
    if (hasWeakLoadBearing) {
      if (w === 'sniper' || w === 'boulder' || w === 'mole' || w === 'babzooka') score += 16;
    }
    if (hasIntactFortress) {
      if (w === 'mole' || w === 'boulder' || w === 'babzooka' || w === 'cannon') score += 14;
    }
    // Prefer higher-perched shooters for cleaner sightlines over center obstacles
    score += Math.max(0, (GROUND_Y - nbr.y) / 65);

    // If holding a W.M.D., pick a high-vantage survivor to launch it cleanly
    if (ctx.pendingSuperWeapon) {
      score += Math.max(0, (GROUND_Y - nbr.y) / 45);
    }

    if (score > bestScore) {
      bestScore = score;
      best = nbr;
    }
  }

  return best;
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

interface CachedSolidBlock {
  blk: BlockState;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  isHardBlocker: boolean;
}

function buildSolidBlockBroadphase(blocks: ReadonlyArray<BlockState>): CachedSolidBlock[] {
  const out: CachedSolidBlock[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const blk = blocks[i];
    if (blk.material === 'glass' || blk.material === 'prop') continue;
    const c = Math.abs(Math.cos(blk.angle));
    const s = Math.abs(Math.sin(blk.angle));
    const halfX = (blk.w * c + blk.h * s) * 0.5 + 14;
    const halfY = (blk.w * s + blk.h * c) * 0.5 + 14;
    out.push({
      blk,
      minX: blk.x - halfX,
      maxX: blk.x + halfX,
      minY: blk.y - halfY,
      maxY: blk.y + halfY,
      isHardBlocker: Boolean(blk.isStatic || blk.isLandscape || blk.material === 'steel' || blk.material === 'brick'),
    });
  }
  return out;
}

/**
 * Simulates a candidate trajectory forward and returns how close it gets to `target` without
 * slamming prematurely into terrain, friendly walls, self-blast danger zones, or a moving Trampoline Shield.
 */
function scoreCandidateArc(
  ctx: AiWorldContext,
  pull: Vec2,
  target: Vec2,
  solidBlocks: ReadonlyArray<CachedSolidBlock>
): { minDist: number; blockedEarly: boolean; softPenalty: number; hitsShield: boolean; selfRisk: boolean } {
  const { velocity, valid } = computeSlingshotVelocity(pull, ctx.weapon);
  if (!valid) return { minDist: 9999, blockedEarly: true, softPenalty: 0, hitsShield: false, selfRisk: true };

  const stepDt = 1 / 30;
  const pts = predictTrajectory(ctx.shooterOrigin, velocity, ctx.wind, 115, stepDt, ctx.weapon, ctx.gravityMult);
  const enemyShields = ctx.trampolineShields.filter((s) => s.team !== ctx.team);
  const friendlyNeighbors = ctx.neighbors.filter((n) => n.team === ctx.team && n.alive);

  let minDist = Infinity;
  let blockedEarly = false;
  let softPenalty = 0;
  let hitsShield = false;
  let selfRisk = false;
  let prevRayPt = ctx.shooterOrigin;
  const ownHouseX = ctx.team === 'left' ? LEFT_HOUSE_X : RIGHT_HOUSE_X;
  const ownHalfW = Math.max(320, (ctx.ownFootprintWidth ?? 760) * 0.5 + 64);
  const isBreacher = ctx.weapon === 'mole' || ctx.weapon === 'boulder' || ctx.weapon === 'sniper';

  const checkSelfBlast = (impactPt: Vec2) => {
    if (Math.abs(impactPt.x - ownHouseX) < ownHalfW + 90) return true;
    for (const ally of friendlyNeighbors) {
      if (Math.hypot(impactPt.x - ally.x, impactPt.y - ally.y) < 210) return true;
    }
    return false;
  };

  for (let i = 0; i < pts.length; i++) {
    const pt = pts[i];
    const simT = (i + 1) * stepDt;
    const d = Math.hypot(pt.x - target.x, pt.y - target.y);
    if (d < minDist) minDist = d;
    if (d < 46) break; // Clean direct arrival!
    if (pt.y > GROUND_Y - 6) {
      blockedEarly = minDist > 120;
      if (blockedEarly && checkSelfBlast(pt)) selfRisk = true;
      break;
    }

    // Dynamic Trampoline Shield y(t) prediction along its sinusoidal patrol track!
    for (const sh of enemyShields) {
      const shY = sh.baseY + Math.sin(sh.phase + simT * 1.85) * sh.amplitude;
      if (Math.abs(pt.x - sh.x) < 30 && Math.abs(pt.y - shY) < sh.height * 0.56) {
        hitsShield = true;
      }
    }

    // Ignore own house during exit window; sweep full prevRayPt -> pt segment so zero raycast holes occur!
    const pastOwnHouse = Math.abs(pt.x - ownHouseX) > ownHalfW;
    if (!pastOwnHouse) {
      prevRayPt = pt;
    } else if (i % 2 === 0 || i === pts.length - 1) {
      const segMinX = prevRayPt.x < pt.x ? prevRayPt.x : pt.x;
      const segMaxX = prevRayPt.x > pt.x ? prevRayPt.x : pt.x;
      const segMinY = prevRayPt.y < pt.y ? prevRayPt.y : pt.y;
      const segMaxY = prevRayPt.y > pt.y ? prevRayPt.y : pt.y;
      for (let bIdx = 0; bIdx < solidBlocks.length; bIdx++) {
        const sb = solidBlocks[bIdx];
        if (sb.maxX < segMinX || sb.minX > segMaxX || sb.maxY < segMinY || sb.minY > segMaxY) {
          continue;
        }
        const blk = sb.blk;
        const dxT = blk.x - target.x;
        const dyT = blk.y - target.y;
        if (dxT * dxT + dyT * dyT < 12100) continue; // Target's own cover (<110px) is fine
        const hit = raycastSegmentAgainstOBB(prevRayPt, pt, blk, blk.w, blk.h, blk.angle, 14);
        if (hit) {
          if (sb.isHardBlocker) {
            // Breachers (mole/boulder) can punch through non-static brick; only static/landscape/steel hard-blocks them
            if (isBreacher && !blk.isStatic && !blk.isLandscape && blk.material === 'brick') {
              softPenalty += 12;
            } else {
              blockedEarly = true;
              if (checkSelfBlast(hit.point)) selfRisk = true;
              break;
            }
          } else {
            // Soft wood/roof obstacle penalty (minor for breachers, moderate for splash weapons)
            softPenalty += isBreacher ? 8 : 24;
          }
        }
      }
      prevRayPt = pt;
    }
    if (blockedEarly) break;
  }

  return { minDist, blockedEarly, softPenalty, hitsShield, selfRisk };
}

/**
 * Tactically selects the best target (exposed enemy neighbor, Golden Bonus Crate, explosive room prop,
 * or load-bearing lower column) and computes a drag-accurate multi-arc slingshot pull!
 */
export function planSmartAiShot(ctx: AiWorldContext): AiShotPlan {
  const enemyTeam: TeamId = ctx.team === 'left' ? 'right' : 'left';
  const enemyHouseX = enemyTeam === 'left' ? LEFT_HOUSE_X : RIGHT_HOUSE_X;
  const params = DIFFICULTY_PARAMS[ctx.difficulty];
  const profile = ctx.personality ? AI_PERSONALITY_PROFILES[ctx.personality] : null;
  const hasEnemyShield = ctx.trampolineShields.some((s) => s.team === enemyTeam);
  const aliveEnemies = ctx.neighbors.filter((n) => n.team === enemyTeam && n.alive);
  const trailing = (ctx.aliveDiff ?? 0) < 0;

  interface CandidateTarget {
    pos: Vec2;
    kind: 'neighbor' | 'crate' | 'prop' | 'beam';
    score: number;
  }

  const candidates: CandidateTarget[] = [];

  // 1. Alive enemy neighbors (bonus for low HP or exposed high perches)
  const nbrMult = profile?.neighborWeight ?? 1.0;
  for (const nbr of aliveEnemies) {
    const lowHpBonus = (1 - nbr.hp / Math.max(1, nbr.maxHp)) * 28;
    const heightBonus = Math.max(0, (GROUND_Y - nbr.y) / 40);
    candidates.push({
      pos: { x: nbr.x, y: nbr.y - 16 },
      kind: 'neighbor',
      score: (102 + lowHpBonus + heightBonus + ctx.rng() * 16) * nbrMult,
    });
  }

  // 2. Neutral Golden Bonus Crates (high priority when trailing!) & mid-street Mystery Boxes / Sky Surprises
  const crateMult = params.cratePriority * (profile?.crateWeight ?? 1.0) * (trailing ? 1.32 : 1.0);
  for (const blk of ctx.blocks) {
    if (blk.propKind === 'bonus_crate') {
      candidates.push({
        pos: { x: blk.x, y: blk.y },
        kind: 'crate',
        score: (96 + ctx.rng() * 22) * crateMult,
      });
    }
  }
  if (ctx.mysteryBoxes) {
    for (const box of ctx.mysteryBoxes) {
      candidates.push({
        pos: { x: box.x, y: box.y },
        kind: 'crate',
        score: (88 + ctx.rng() * 18) * crateMult,
      });
    }
  }
  if (ctx.skySurprises) {
    const skyBase = ctx.weapon === 'sniper' || ctx.weapon === 'firework' ? 96 : 84;
    for (const sky of ctx.skySurprises) {
      candidates.push({
        pos: { x: sky.x, y: sky.y },
        kind: 'crate',
        score: (skyBase + ctx.rng() * 18) * crateMult,
      });
    }
  }

  // 3. Explosive/reactive enemy room props weighted by proximity to alive enemies!
  const propMult = params.propPriority * (profile?.propWeight ?? 1.0);
  for (const blk of ctx.blocks) {
    if (blk.team !== enemyTeam || !blk.propKind) continue;
    if (
      blk.propKind === 'tnt' ||
      blk.propKind === 'gas_grill' ||
      blk.propKind === 'steam_boiler' ||
      blk.propKind === 'firework_stash' ||
      blk.propKind === 'tv' ||
      blk.propKind === 'arcade' ||
      blk.propKind === 'lantern'
    ) {
      let nearestEnemy = Infinity;
      for (const e of aliveEnemies) {
        const d = Math.hypot(e.x - blk.x, e.y - blk.y);
        if (d < nearestEnemy) nearestEnemy = d;
      }
      const proximityBonus = nearestEnemy < 240 ? 34 : nearestEnemy < 380 ? 12 : -18;
      candidates.push({
        pos: { x: blk.x, y: blk.y },
        kind: 'prop',
        score: (94 + proximityBonus + ctx.rng() * 18) * propMult,
      });
    }
  }

  // 4. Load-bearing & critically weak structural columns on the enemy house (or steel girders for anti-steel weapons!)
  const beamMult = profile?.beamWeight ?? 1.0;
  const antiSteel = ctx.weapon === 'magnet' || ctx.weapon === 'babzooka';
  const heavyBreaker =
    ctx.weapon === 'boulder' ||
    ctx.weapon === 'mole' ||
    ctx.weapon === 'sniper' ||
    ctx.weapon === 'babzooka' ||
    ctx.weapon === 'magnet';
  if (heavyBreaker) {
    const loadBeams = ctx.blocks
      .filter(
        (b) =>
          b.team === enemyTeam &&
          !b.isStatic &&
          !b.isLandscape &&
          (b.material !== 'steel' || antiSteel) &&
          (b.loadBearing || b.criticalWeak || (b.h > b.w && b.y > GROUND_Y - 260))
      )
      .sort((a, b) => (b.criticalWeak ? 1 : 0) - (a.criticalWeak ? 1 : 0) || a.hp / Math.max(1, a.maxHp) - b.hp / Math.max(1, b.maxHp))
      .slice(0, 5);
    for (const beam of loadBeams) {
      const weakBonus = beam.criticalWeak ? 32 : beam.loadBearing ? 18 : 0;
      const steelBonus = antiSteel && beam.material === 'steel' ? 24 : 0;
      candidates.push({
        pos: { x: beam.x, y: beam.y },
        kind: 'beam',
        score: (86 + weakBonus + steelBonus + (1 - beam.hp / Math.max(1, beam.maxHp)) * 24 + ctx.rng() * 12) * beamMult,
      });
    }
  }

  // Apply whiff-memory pivot penalty so AI never repeats an identical blocked shot!
  const whiffs = ctx.consecutiveWhiffs ?? 0;
  if (ctx.lastWhiffTarget && whiffs > 0) {
    for (const cand of candidates) {
      if (Math.hypot(cand.pos.x - ctx.lastWhiffTarget.x, cand.pos.y - ctx.lastWhiffTarget.y) < 150) {
        cand.score -= 48 * Math.min(3, whiffs);
      }
    }
  }

  if (candidates.length === 0) {
    candidates.push({
      pos: { x: enemyHouseX, y: GROUND_Y - 180 },
      kind: 'neighbor',
      score: 50,
    });
  }

  // Sort candidates and inspect top 5 (casual picks more widely)
  candidates.sort((a, b) => b.score - a.score);
  const poolSize = ctx.difficulty === 'casual' ? Math.min(6, candidates.length) : Math.min(5, candidates.length);
  const solidBlocks = buildSolidBlockBroadphase(ctx.blocks);

  let bestPlan: AiShotPlan | null = null;
  let bestScore = -Infinity;

  for (let cIdx = 0; cIdx < poolSize; cIdx++) {
    const cand = candidates[cIdx];
    const dist = Math.hypot(cand.pos.x - ctx.shooterOrigin.x, cand.pos.y - ctx.shooterOrigin.y);

    // For Boomerang against a Trampoline Shield or front wall, aim past the enemy house so Return Whip hits the rear!
    const aimTarget: Vec2 =
      ctx.weapon === 'boomerang' && (hasEnemyShield || ctx.difficulty === 'ruthless' || ctx.personality === 'trickshot')
        ? {
            x: cand.pos.x + (ctx.team === 'left' ? 320 : -320),
            y: Math.min(cand.pos.y - 160, GROUND_Y - 360),
          }
        : cand.pos;

    // Candidate flight times: direct/flat, standard arc, high lob (plus extra-high lob after whiffs or Trickshot!)
    const baseT =
      ctx.weapon === 'sniper'
        ? Math.max(0.38, Math.min(1.05, dist / 2350))
        : ctx.weapon === 'babzooka'
          ? Math.max(0.85, Math.min(2.05, dist / 1420))
          : Math.max(1.25, Math.min(2.65, dist / 1020));

    const timeOptions =
      ctx.weapon === 'sniper'
        ? [baseT]
        : hasEnemyShield || whiffs > 0 || profile?.preferHighArc
          ? [baseT * 1.38, baseT * 1.2, baseT * 1.0, baseT * 0.86]
          : [baseT, baseT * 1.24, baseT * 0.86];

    for (const ft of timeOptions) {
      const { pull, clamped } = solveBallisticPull(
        ctx.shooterOrigin,
        aimTarget,
        ctx.wind,
        ctx.weapon,
        ctx.gravityMult,
        ft
      );
      const evalRes = scoreCandidateArc(ctx, pull, aimTarget, solidBlocks);
      let total = cand.score - evalRes.minDist * 0.28 - evalRes.softPenalty;
      if (evalRes.blockedEarly) total -= 65;
      if (evalRes.selfRisk) total -= 165;
      if (evalRes.hitsShield && ctx.weapon !== 'boomerang' && ctx.weapon !== 'magnet') total -= 75;
      if (clamped) total -= 20;

      if (total > bestScore) {
        bestScore = total;
        bestPlan = {
          pull,
          targetPos: cand.pos,
          targetKind: cand.kind,
          plannedTriggerAtX:
            ctx.weapon === 'boulder' ||
            ctx.weapon === 'mole' ||
            ctx.weapon === 'donkey' ||
            ctx.weapon === 'magnet' ||
            ctx.weapon === 'cow' ||
            ctx.weapon === 'holy'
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
  const targetY = plan?.targetPos.y ?? GROUND_Y - 200;
  const triggerX = plan?.plannedTriggerAtX ?? targetX;
  const distXToTarget = (targetX - proj.x) * dir;
  const pastCenterTerrain = (proj.x - WORLD_WIDTH * 0.5) * dir > 180;

  switch (proj.weapon) {
    case 'cannon': {
      // Require genuine arrival proximity before splitting (prevents premature mid-valley spreads!)
      if (distXToTarget < 410 && distXToTarget > 120 && proj.age > 0.42) {
        return { trigger: allowTrigger() };
      }
      if (pastCenterTerrain && distXToTarget < 520 && distXToTarget > 90 && proj.vy > 2.2 && proj.age > 1.1) {
        return { trigger: allowTrigger() };
      }
      return { trigger: false };
    }
    case 'cow': {
      // Belly-Slam Stomp right over target roof OR cancel an outward bounce away from enemy house!
      const overTarget = Math.abs(proj.x - triggerX) < 95 && proj.y < GROUND_Y - 190 && proj.age > 0.65;
      const bouncingAway = proj.bounces >= 1 && proj.vx * dir < -1.0 && distXToTarget < 420;
      if (overTarget || bouncingAway) {
        return { trigger: allowTrigger() };
      }
      return { trigger: false };
    }
    case 'babzooka': {
      // Engage Armor-Buster Afterburner once past center terrain on final approach!
      if (proj.age > 0.5 && (pastCenterTerrain || distXToTarget < 640) && proj.vy > -1.4 && distXToTarget > 90) {
        return { trigger: allowTrigger() };
      }
      return { trigger: false };
    }
    case 'sniper': {
      // Pop Micro-Flak if passing directly above/past a crate or neighbor within flak radius!
      if (
        proj.age > 0.25 &&
        distXToTarget < 18 &&
        distXToTarget > -42 &&
        Math.abs(proj.y - targetY) < 58 &&
        plan?.targetKind === 'crate'
      ) {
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
    case 'holy': {
      // Trigger Hallelujah early if hovering cleanly right beside the enemy target!
      if (Math.abs(proj.x - triggerX) < 60 && Math.abs(proj.y - targetY) < 75 && proj.age > 0.7) {
        return { trigger: allowTrigger() };
      }
      return { trigger: false };
    }
    case 'banana': {
      // Split only when directly over/near the target house so all 5 mini-bananas carpet-bomb inside!
      if (Math.abs(proj.x - targetX) < 95 && proj.y > targetY - 185 && proj.age > 0.65) {
        return { trigger: allowTrigger() };
      }
      return { trigger: false };
    }
    default:
      return { trigger: false };
  }
}
