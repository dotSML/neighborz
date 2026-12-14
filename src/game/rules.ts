import {
  GRAVITY_Y,
  GROUND_Y,
  LEFT_HOUSE_X,
  MAX_PULL_DISTANCE,
  MIN_PULL_DISTANCE,
  RIGHT_HOUSE_X,
  WEAPONS,
  WORLD_WIDTH,
} from './constants.ts';
import { HOUSE_MAP_ORDER } from './houseBlueprints.ts';
import { getMaterialBlastOcclusion } from './physics/materials.ts';
import {
  createSeededRng,
  generateRandomSeed,
  normalizeWorldSeed,
  selectLandscapeFeature,
  selectProceduralBiome,
} from './proceduralWorld.ts';
import type {
  ActiveAnomalyState,
  AnomalyKind,
  ArenaGadgetState,
  BlockMaterial,
  HouseMapId,
  LandscapeFeatureId,
  MysteryBoxLayoutId,
  MysteryBoxRewardKind,
  MysteryBoxState,
  NeighborState,
  SkySurpriseState,
  SurpriseRewardKind,
  TeamId,
  TemplateMapId,
  Vec2,
  WallpaperRect,
  WeaponId,
  WorldBiomeId,
  WorldMode,
} from './types.ts';

export interface FracturePieceSpec {
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number;
  vx: number;
  vy: number;
  angularVelocity: number;
  fractureSide: 'start' | 'end';
}

export interface BlastOccluder {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number;
  material: BlockMaterial;
}

export function sanitizeWorldMode(mode?: unknown): WorldMode {
  if (mode === 'templates' || mode === 'procedural' || mode === 'mixed') {
    return mode;
  }
  return 'mixed';
}

/**
 * Ensures at least one valid template map ID is enabled in the roster, preserving canonical order.
 */
export function sanitizeEnabledMaps(enabledMaps?: ReadonlyArray<HouseMapId | string>): TemplateMapId[] {
  if (!enabledMaps || enabledMaps.length === 0) {
    return [...HOUSE_MAP_ORDER];
  }
  const set = new Set<TemplateMapId>();
  for (const id of enabledMaps) {
    if (HOUSE_MAP_ORDER.includes(id as TemplateMapId)) {
      set.add(id as TemplateMapId);
    }
  }
  if (set.size === 0) {
    return [...HOUSE_MAP_ORDER];
  }
  return HOUSE_MAP_ORDER.filter((id) => set.has(id));
}

/**
 * Picks left & right house maps from the enabled template roster.
 * - Mirror Mode ON: picks 1 random map from enabledMaps and uses it for both houses.
 * - Mirror Mode OFF: picks 2 distinct random maps when >= 2 maps are enabled (or the single enabled map for both).
 */
export function selectMatchMaps(
  enabledMaps: ReadonlyArray<HouseMapId>,
  mirrorMode: boolean,
  rand: () => number = Math.random
): { leftMapId: TemplateMapId; rightMapId: TemplateMapId } {
  const pool = sanitizeEnabledMaps(enabledMaps);
  const pickIndex = (len: number) => Math.min(len - 1, Math.max(0, Math.floor(rand() * len)));

  const leftIdx = pickIndex(pool.length);
  const leftMapId = pool[leftIdx];

  if (mirrorMode || pool.length === 1) {
    return { leftMapId, rightMapId: leftMapId };
  }

  const remaining = pool.filter((_, idx) => idx !== leftIdx);
  const rightMapId = remaining[pickIndex(remaining.length)];
  return { leftMapId, rightMapId };
}

export interface ResolvedWorldSelection {
  worldMode: WorldMode;
  worldSeed: string | null;
  biomeId: WorldBiomeId;
  landscapeFeature: LandscapeFeatureId;
  leftMapId: HouseMapId;
  rightMapId: HouseMapId;
  leftProceduralSeed: string | null;
  rightProceduralSeed: string | null;
}

/**
 * Resolves the active world (templates, procedural seeded, or mixed) into exact left/right map IDs,
 * procedural house seeds, landscape biome, and center-valley natural terrain landmark.
 */
export function resolveMatchWorldConfig(opts: {
  worldMode?: WorldMode;
  worldSeed?: string | null;
  mirrorMode: boolean;
  enabledMaps: ReadonlyArray<HouseMapId>;
  leftMapOverride?: HouseMapId;
  rightMapOverride?: HouseMapId;
  landscapeFeatureOverride?: LandscapeFeatureId;
  rand?: () => number;
}): ResolvedWorldSelection {
  const rand = opts.rand ?? Math.random;
  const worldMode = sanitizeWorldMode(opts.worldMode ?? 'templates');
  const pool = sanitizeEnabledMaps(opts.enabledMaps);
  const customSeed = normalizeWorldSeed(opts.worldSeed);

  // Explicit template override (e.g., previewing a specific template or unit test)
  if (opts.leftMapOverride && opts.leftMapOverride !== 'procedural') {
    let fallbackRight: HouseMapId;
    if (opts.rightMapOverride) {
      fallbackRight = opts.rightMapOverride;
    } else if (opts.mirrorMode) {
      fallbackRight = opts.leftMapOverride;
    } else {
      const candidates = pool.filter((id) => id !== opts.leftMapOverride);
      if (candidates.length > 0) {
        const idx = Math.min(candidates.length - 1, Math.max(0, Math.floor(rand() * candidates.length)));
        fallbackRight = candidates[idx];
      } else {
        fallbackRight = opts.leftMapOverride;
      }
    }
    const useRightProc = fallbackRight === 'procedural';
    const rightSeed = useRightProc ? `${customSeed || generateRandomSeed(rand)}-B` : null;
    const isCliffShowcase = opts.leftMapOverride === 'cliffside_village' || fallbackRight === 'cliffside_village';
    const biomeId: WorldBiomeId = isCliffShowcase ? 'redwood_fjord' : 'suburban';
    const landscapeFeature: LandscapeFeatureId =
      opts.landscapeFeatureOverride ?? (isCliffShowcase ? 'waterfall_cliff' : 'open_meadow');
    return {
      worldMode,
      worldSeed: useRightProc ? customSeed || null : null,
      biomeId,
      landscapeFeature,
      leftMapId: opts.leftMapOverride,
      rightMapId: fallbackRight,
      leftProceduralSeed: null,
      rightProceduralSeed: rightSeed,
    };
  }

  // Pure Procedural Mode OR Explicit Procedural Override
  if (worldMode === 'procedural' || opts.leftMapOverride === 'procedural') {
    const activeSeed = customSeed || generateRandomSeed(rand);
    const biomeId = selectProceduralBiome(activeSeed);
    const landscapeFeature = opts.landscapeFeatureOverride ?? selectLandscapeFeature(activeSeed, biomeId);
    const leftProceduralSeed = `${activeSeed}-A`;
    const rightProceduralSeed = opts.mirrorMode ? leftProceduralSeed : `${activeSeed}-B`;
    return {
      worldMode,
      worldSeed: activeSeed,
      biomeId,
      landscapeFeature,
      leftMapId: 'procedural',
      rightMapId: opts.rightMapOverride ?? 'procedural',
      leftProceduralSeed,
      rightProceduralSeed:
        opts.rightMapOverride && opts.rightMapOverride !== 'procedural' ? null : rightProceduralSeed,
    };
  }

  // Mixed Mode: blends handcrafted templates AND procedural seeded worlds (including template vs procedural pairings!)
  if (worldMode === 'mixed') {
    const activeSeed = customSeed || generateRandomSeed(rand);
    const seededRand = customSeed ? createSeededRng(`mixed::${activeSeed}`) : rand;
    const roll = seededRand();
    const biomeId = selectProceduralBiome(activeSeed);
    const landscapeFeature = opts.landscapeFeatureOverride ?? selectLandscapeFeature(activeSeed, biomeId);
    if (roll < 0.65) {
      const leftProceduralSeed = `${activeSeed}-A`;
      const rightProceduralSeed = opts.mirrorMode ? leftProceduralSeed : `${activeSeed}-B`;
      return {
        worldMode,
        worldSeed: activeSeed,
        biomeId,
        landscapeFeature,
        leftMapId: 'procedural',
        rightMapId: 'procedural',
        leftProceduralSeed,
        rightProceduralSeed,
      };
    }
    if (!opts.mirrorMode && roll < 0.9) {
      // Cross-architectural matchup: one handcrafted landmark vs one procedural fortress!
      const tmplChoice = selectMatchMaps(pool, false, seededRand);
      const templateOnLeft = seededRand() < 0.5;
      return {
        worldMode,
        worldSeed: activeSeed,
        biomeId,
        landscapeFeature,
        leftMapId: templateOnLeft ? tmplChoice.leftMapId : 'procedural',
        rightMapId: templateOnLeft ? 'procedural' : tmplChoice.rightMapId,
        leftProceduralSeed: templateOnLeft ? null : `${activeSeed}-A`,
        rightProceduralSeed: templateOnLeft ? `${activeSeed}-B` : null,
      };
    }
    const rolled = selectMatchMaps(pool, opts.mirrorMode, seededRand);
    return {
      worldMode,
      worldSeed: customSeed || null,
      biomeId,
      landscapeFeature,
      leftMapId: rolled.leftMapId,
      rightMapId: rolled.rightMapId,
      leftProceduralSeed: null,
      rightProceduralSeed: null,
    };
  }

  // Pure Templates Mode
  const rolled = selectMatchMaps(pool, opts.mirrorMode, rand);
  const isCliffShowcase = rolled.leftMapId === 'cliffside_village' || rolled.rightMapId === 'cliffside_village';
  return {
    worldMode: 'templates',
    worldSeed: null,
    biomeId: isCliffShowcase ? 'redwood_fjord' : 'suburban',
    landscapeFeature: opts.landscapeFeatureOverride ?? (isCliffShowcase ? 'waterfall_cliff' : 'open_meadow'),
    leftMapId: rolled.leftMapId,
    rightMapId: rolled.rightMapId,
    leftProceduralSeed: null,
    rightProceduralSeed: null,
  };
}

export const MYSTERY_BOX_LAYOUT_ORDER: ReadonlyArray<MysteryBoxLayoutId> = [
  'vertical_column',
  'high_arch',
  'v_valley',
  'diamond_cache',
  'twin_flanks',
  'stepped_ridge',
];

/**
 * Generates a balanced, stationary once-per-match Mystery Box formation across the open mid-street airspace.
 * Always includes all 3 reward kinds ('extra_turn', 'heal', 'blast_boost') in shuffled order and keeps
 * every box symmetrically fair between both houses with >= 120px separation.
 */
export function generateMysteryBoxLayout(
  rng: () => number = Math.random,
  layoutOverride?: MysteryBoxLayoutId,
  minClearY = 0
): { layoutId: MysteryBoxLayoutId; boxes: MysteryBoxState[] } {
  const layoutId =
    layoutOverride ??
    MYSTERY_BOX_LAYOUT_ORDER[Math.floor(rng() * MYSTERY_BOX_LAYOUT_ORDER.length) % MYSTERY_BOX_LAYOUT_ORDER.length];

  const midX = WORLD_WIDTH / 2;
  const spreadJitter = Math.round((rng() * 2 - 1) * 20);
  const yJitterA = Math.round((rng() * 2 - 1) * 24);
  const yJitterB = Math.round((rng() * 2 - 1) * 22);
  const invertSteps = rng() < 0.5;
  const liftY = minClearY < -140 ? Math.min(0, minClearY + 115) : 0;

  const rawPoints: Array<{ dx: number; relY: number }> = [];
  if (layoutId === 'vertical_column') {
    rawPoints.push(
      { dx: 0, relY: -640 + yJitterA },
      { dx: 0, relY: -390 + Math.round(yJitterB * 0.5) },
      { dx: 0, relY: -155 + Math.round(yJitterA * 0.4) }
    );
  } else if (layoutId === 'high_arch') {
    const span = 255 + spreadJitter;
    rawPoints.push(
      { dx: -span, relY: -365 + yJitterB },
      { dx: 0, relY: -650 + yJitterA },
      { dx: span, relY: -365 + yJitterB }
    );
  } else if (layoutId === 'v_valley') {
    const span = 270 + spreadJitter;
    rawPoints.push(
      { dx: -span, relY: -605 + yJitterA },
      { dx: 0, relY: -230 + yJitterB },
      { dx: span, relY: -605 + yJitterA }
    );
  } else if (layoutId === 'diamond_cache') {
    const span = 220 + spreadJitter;
    rawPoints.push(
      { dx: 0, relY: -680 + Math.round(yJitterA * 0.6) },
      { dx: -span, relY: -420 + yJitterB },
      { dx: span, relY: -420 + yJitterB },
      { dx: 0, relY: -165 + Math.round(yJitterA * 0.4) }
    );
  } else if (layoutId === 'twin_flanks') {
    const span = 305 + spreadJitter;
    rawPoints.push(
      { dx: -span, relY: -215 + yJitterB },
      { dx: 0, relY: -475 + yJitterA },
      { dx: span, relY: -215 + yJitterB }
    );
  } else {
    // stepped_ridge (4-box symmetrical twin stairs)
    const outer = 285 + spreadJitter;
    const inner = 105 + Math.round(spreadJitter * 0.4);
    const outerY = (invertSteps ? -255 : -560) + yJitterA;
    const innerY = (invertSteps ? -560 : -255) + yJitterB;
    rawPoints.push(
      { dx: -outer, relY: outerY },
      { dx: -inner, relY: innerY },
      { dx: inner, relY: innerY },
      { dx: outer, relY: outerY }
    );
  }

  const baseRewards: MysteryBoxRewardKind[] = ['extra_turn', 'heal', 'blast_boost'];
  for (let i = baseRewards.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = baseRewards[i];
    baseRewards[i] = baseRewards[j];
    baseRewards[j] = tmp;
  }
  const rewardPool: MysteryBoxRewardKind[] = [...baseRewards];
  while (rewardPool.length < rawPoints.length) {
    const bonusPick = baseRewards[Math.floor(rng() * baseRewards.length) % baseRewards.length];
    rewardPool.push(bonusPick);
  }
  // Shuffle full pool again so 4th box isn't always last
  for (let i = rewardPool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = rewardPool[i];
    rewardPool[i] = rewardPool[j];
    rewardPool[j] = tmp;
  }

  const boxes: MysteryBoxState[] = rawPoints.map((pt, idx) => {
    const shiftedRelY = Math.abs(pt.dx) <= 300 ? pt.relY + liftY : pt.relY;
    const minY = liftY < 0 ? GROUND_Y - 980 : GROUND_Y - 750;
    const maxY = liftY < 0 ? GROUND_Y + minClearY - 38 : GROUND_Y - 140;
    return {
      id: `mbox_${layoutId}_${idx}`,
      x: Math.round(Math.max(1760, Math.min(WORLD_WIDTH - 1760, midX + pt.dx))),
      y: Math.round(Math.max(minY, Math.min(maxY, GROUND_Y + shiftedRelY))),
      radius: 26,
      reward: rewardPool[idx] ?? 'blast_boost',
    };
  });

  return { layoutId, boxes };
}

/**
 * Returns the authentic Neighborhood Catacow bounce-explosion progression:
 * - Bounce 1: small localized MOO-POP! blast
 * - Bounce 2: punchier MOO-BOOM! blast
 * - Bounce 3+: massive final MEGA MOO-BOOM! detonation
 */
export function getCatacowBounceBlast(bounceNumber: number): {
  isFinal: boolean;
  radius: number;
  damage: number;
  force: number;
  label: string;
} {
  if (bounceNumber <= 1) {
    return { isFinal: false, radius: 108, damage: 34, force: 0.16, label: 'MOO-POP!' };
  }
  if (bounceNumber === 2) {
    return { isFinal: false, radius: 124, damage: 42, force: 0.2, label: 'MOO-BOOM!' };
  }
  return {
    isFinal: true,
    radius: WEAPONS.cow.explosionRadius,
    damage: WEAPONS.cow.explosionDamage,
    force: WEAPONS.cow.explosionForce,
    label: 'MEGA MOO-BOOM!',
  };
}

/**
 * Maps a screen-space slingshot drag (in CSS pixels) proportionally to a clamped world pull vector
 * (in `[-MAX_PULL_DISTANCE, +MAX_PULL_DISTANCE]`), completely immune to camera zoom/pan motion.
 */
export function computeScreenSpaceSlingshotPull(
  startScreen: Vec2,
  currentScreen: Vec2,
  screenPullRadius: number
): Vec2 {
  if (
    !startScreen ||
    !currentScreen ||
    !Number.isFinite(startScreen.x) ||
    !Number.isFinite(startScreen.y) ||
    !Number.isFinite(currentScreen.x) ||
    !Number.isFinite(currentScreen.y) ||
    !Number.isFinite(screenPullRadius) ||
    screenPullRadius <= 0
  ) {
    return { x: 0, y: 0 };
  }
  const dx = currentScreen.x - startScreen.x;
  const dy = currentScreen.y - startScreen.y;
  const scale = MAX_PULL_DISTANCE / Math.max(1, screenPullRadius);
  let pullX = dx * scale;
  let pullY = dy * scale;
  const mag = Math.hypot(pullX, pullY);
  if (!Number.isFinite(mag) || mag === 0) {
    return { x: 0, y: 0 };
  }
  if (mag > MAX_PULL_DISTANCE) {
    const clamp = MAX_PULL_DISTANCE / mag;
    pullX *= clamp;
    pullY *= clamp;
  }
  return { x: pullX, y: pullY };
}

/**
 * Computes launch velocity from a slingshot pull vector (origin -> dragPoint).
 * Pulling backward launches forward; vector length is clamped to MAX_PULL_DISTANCE.
 * Rejects missing, NaN, or infinite pull vectors cleanly (`valid: false`).
 */
export function computeSlingshotVelocity(
  pull: Vec2 | null | undefined,
  weapon: WeaponId
): { velocity: Vec2; powerRatio: number; valid: boolean } {
  if (!pull || !Number.isFinite(pull.x) || !Number.isFinite(pull.y)) {
    return { velocity: { x: 0, y: 0 }, powerRatio: 0, valid: false };
  }
  const dx = -pull.x;
  const dy = -pull.y;
  const dist = Math.hypot(dx, dy);

  if (!Number.isFinite(dist) || dist < MIN_PULL_DISTANCE) {
    return { velocity: { x: 0, y: 0 }, powerRatio: 0, valid: false };
  }

  const spec = WEAPONS[weapon];
  if (!spec) {
    return { velocity: { x: 0, y: 0 }, powerRatio: 0, valid: false };
  }

  const clampedDist = Math.min(dist, MAX_PULL_DISTANCE);
  const nx = dx / dist;
  const ny = dy / dist;

  // Matter.js uses velocity per 16.667ms reference tick when we scale with FIXED_DT.
  // Keep speed directly tuned to Matter.Body.setVelocity units (px per 1/60s step).
  const speed = clampedDist * spec.speedScale;

  return {
    velocity: { x: nx * speed, y: ny * speed },
    powerRatio: clampedDist / MAX_PULL_DISTANCE,
    valid: true,
  };
}

/**
 * Predicts ballistic preview dots matching Matter.js integration with per-weapon gravity and wind.
 */
export function predictTrajectory(
  origin: Vec2,
  velocity: Vec2,
  wind: number,
  steps = 26,
  stepDt = 1 / 60,
  weapon: WeaponId = 'cow',
  gravityMult = 1
): Vec2[] {
  const points: Vec2[] = [];
  let x = origin.x;
  let y = origin.y;
  // Matter.js 0.20 velocity is always in px per 16.667ms (60Hz base unit), even at 120Hz stepping
  let vx = velocity.x * 60;
  let vy = velocity.y * 60;

  const spec = WEAPONS[weapon];
  const gScale = (spec.gravityScale ?? 1) * gravityMult;
  const wScale = spec.windScale ?? 1;

  // Matter.js gravity acceleration: GRAVITY_Y * 1000 px/s^2
  const ay = GRAVITY_Y * 1000 * gScale;
  const ax = wind * 28 * wScale; // matches wind force applied in simulation

  for (let i = 0; i < steps; i++) {
    vx += ax * stepDt;
    vy += ay * stepDt;
    // Slight air drag matching Matter frictionAir (0.003 per 60Hz base unit)
    const drag = Math.pow(1 - 0.003, stepDt * 60);
    vx *= drag;
    vy *= drag;
    x += vx * stepDt;
    y += vy * stepDt;
    points.push({ x, y });
  }

  return points;
}

export const SURPRISE_REWARD_META: Record<
  SurpriseRewardKind,
  { label: string; banner: string; color: string; accent: string; wmdWeapon?: WeaponId }
> = {
  wmd_donkey: {
    label: 'DONKEY',
    banner: 'W.M.D. ARMED: CONCRETE DONKEY!',
    color: '#94a3b8',
    accent: '#e2e8f0',
    wmdWeapon: 'donkey',
  },
  wmd_holy: {
    label: 'HOLY',
    banner: 'W.M.D. ARMED: HOLY HAND GRENADE!',
    color: '#eab308',
    accent: '#fef08a',
    wmdWeapon: 'holy',
  },
  wmd_banana: {
    label: 'BANANA',
    banner: 'W.M.D. ARMED: BANANA BOMB!',
    color: '#facc15',
    accent: '#fef9c3',
    wmdWeapon: 'banana',
  },
  wmd_firework: {
    label: 'ROCKET',
    banner: 'W.M.D. ARMED: TURBO FIREWORKS!',
    color: '#ec4899',
    accent: '#fbcfe8',
    wmdWeapon: 'firework',
  },
  multishot_split: {
    label: '3X SPLIT',
    banner: 'SURPRISE: TRIPLE CLONE SPLIT!',
    color: '#a855f7',
    accent: '#e9d5ff',
  },
  meteor_shower: {
    label: 'METEORS',
    banner: 'SURPRISE: SKY METEOR BARRAGE!',
    color: '#f97316',
    accent: '#fed7aa',
  },
  shield_bubble: {
    label: 'SHIELD',
    banner: 'SURPRISE: FORCEFIELD SHIELD!',
    color: '#06b6d4',
    accent: '#cffafe',
  },
  quake_rumble: {
    label: 'QUAKE',
    banner: 'SURPRISE: FOUNDATION TREMOR!',
    color: '#ef4444',
    accent: '#fecaca',
  },
};

export const ALL_SURPRISE_REWARDS: ReadonlyArray<SurpriseRewardKind> = [
  'wmd_donkey',
  'wmd_holy',
  'wmd_banana',
  'wmd_firework',
  'multishot_split',
  'meteor_shower',
  'shield_bubble',
  'quake_rumble',
];

export const ANOMALY_CATALOG: Record<AnomalyKind, { name: string; tagline: string; accentColor: string; turns: number }> = {
  moon_gravity: {
    name: 'Moon Gravity',
    tagline: 'Dreamy 0.58x low-G arcs soar effortlessly over megatowers!',
    accentColor: '#a855f7',
    turns: 3,
  },
  portal_surge: {
    name: 'Warp Portals',
    tagline: 'Twin sky portals teleport shots across the street with speed boost!',
    accentColor: '#06b6d4',
    turns: 4,
  },
  bumper_frenzy: {
    name: 'Pinball Sky',
    tagline: 'Ricochet off glowing sky bumpers to supercharge your blast!',
    accentColor: '#ec4899',
    turns: 4,
  },
  jetstream_gust: {
    name: 'Sky Jetstream',
    tagline: 'Thread the glowing wind ribbon for supersonic turbo shots!',
    accentColor: '#38bdf8',
    turns: 4,
  },
};

export function pickNeighborhoodAnomaly(
  rng: () => number,
  excludeKind?: AnomalyKind
): ActiveAnomalyState {
  const kinds: AnomalyKind[] = ['portal_surge', 'bumper_frenzy', 'jetstream_gust', 'moon_gravity'];
  const pool = excludeKind ? kinds.filter((k) => k !== excludeKind) : kinds;
  const kind = pool[Math.floor(rng() * pool.length) % pool.length];
  const meta = ANOMALY_CATALOG[kind];
  return {
    kind,
    name: meta.name,
    tagline: meta.tagline,
    turnsLeft: meta.turns,
    accentColor: meta.accentColor,
  };
}

/**
 * Generates interactive mid-valley Arena Gadgets (linked Warp Portals, Pinball Bumpers, or Sky Jetstream)
 * safely cleared above any center-valley landscape landmark and separated cleanly from Mystery Boxes.
 */
export function generateArenaGadgets(
  rng: () => number,
  minClearY = 0,
  existingPoints: ReadonlyArray<{ x: number; y: number }> = [],
  modeOverride?: 'portal_surge' | 'bumper_frenzy' | 'jetstream_gust'
): ArenaGadgetState[] {
  const midX = WORLD_WIDTH / 2;
  const floorCeilingY = Math.min(GROUND_Y - 190, GROUND_Y + minClearY - 82);
  const mode =
    modeOverride ??
    (['portal_surge', 'bumper_frenzy', 'jetstream_gust'] as const)[Math.floor(rng() * 3) % 3];

  const nudgeAwayFromPoints = (x: number, y: number, minGap = 94): number => {
    let curY = y;
    for (let attempt = 0; attempt < 5; attempt++) {
      let clash = false;
      for (const pt of existingPoints) {
        if (Math.hypot(pt.x - x, pt.y - curY) < minGap) {
          clash = true;
          break;
        }
      }
      if (!clash) break;
      curY = Math.max(GROUND_Y - 940, curY - 72);
    }
    return Math.round(Math.min(floorCeilingY, curY));
  };

  if (mode === 'portal_surge') {
    const spreadX = 185 + Math.round(rng() * 55);
    const lowY = nudgeAwayFromPoints(midX - spreadX, Math.min(floorCeilingY - 40, GROUND_Y - 620), 100);
    const highY = nudgeAwayFromPoints(midX + spreadX, GROUND_Y - 860 - Math.round(rng() * 60), 100);
    const flip = rng() < 0.5 ? 1 : -1;
    return [
      {
        id: 'gadget_portal_a',
        kind: 'portal',
        x: Math.round(midX - spreadX * flip),
        y: lowY,
        radius: 40,
        pairId: 'gadget_portal_b',
        color: '#f97316',
        secondaryColor: '#fde047',
        pulseTimer: 0,
      },
      {
        id: 'gadget_portal_b',
        kind: 'portal',
        x: Math.round(midX + spreadX * flip),
        y: highY,
        radius: 40,
        pairId: 'gadget_portal_a',
        color: '#06b6d4',
        secondaryColor: '#bae6fd',
        pulseTimer: 0,
      },
    ];
  }

  if (mode === 'bumper_frenzy') {
    const span = 225 + Math.round(rng() * 45);
    const ySide = nudgeAwayFromPoints(midX - span, Math.min(floorCeilingY - 40, GROUND_Y - 640), 96);
    const yTop = nudgeAwayFromPoints(midX, GROUND_Y - 870 - Math.round(rng() * 55), 96);
    return [
      {
        id: 'gadget_bumper_left',
        kind: 'bumper',
        x: Math.round(midX - span),
        y: ySide,
        radius: 34,
        color: '#ec4899',
        secondaryColor: '#fef08a',
        pulseTimer: 0,
      },
      {
        id: 'gadget_bumper_top',
        kind: 'bumper',
        x: midX,
        y: yTop,
        radius: 38,
        color: '#a855f7',
        secondaryColor: '#38bdf8',
        pulseTimer: 0,
      },
      {
        id: 'gadget_bumper_right',
        kind: 'bumper',
        x: Math.round(midX + span),
        y: ySide,
        radius: 34,
        color: '#ec4899',
        secondaryColor: '#fef08a',
        pulseTimer: 0,
      },
    ];
  }

  // jetstream_gust: sweeping mid-upper aerodynamic speed corridor
  const jetY = nudgeAwayFromPoints(midX, Math.min(floorCeilingY - 95, GROUND_Y - 650 - Math.round(rng() * 75)), 110);
  return [
    {
      id: 'gadget_jetstream_main',
      kind: 'jetstream',
      x: midX,
      y: jetY,
      radius: 56,
      width: 470,
      height: 82,
      angle: 0,
      color: '#38bdf8',
      secondaryColor: '#e0f2fe',
      pulseTimer: 0,
    },
  ];
}

/**
 * Computes projectile exit position & velocity when warping through a linked sky portal pair.
 */
export function computePortalExit(
  inVel: Vec2,
  exitPortal: { x: number; y: number; radius: number }
): { x: number; y: number; vx: number; vy: number } {
  const speed = Math.hypot(inVel.x, inVel.y);
  const boostedSpeed = Math.max(15.5, Math.min(31, speed * 1.14));
  const dirX = Math.abs(inVel.x) > 0.4 ? Math.sign(inVel.x) : 1;
  const baseAngle = speed > 0.5 ? Math.atan2(inVel.y, inVel.x) : dirX > 0 ? -0.35 : Math.PI + 0.35;
  // Slightly elevate downward entries so exiting low portals still arcs cleanly toward the rival house
  const vx = Math.cos(baseAngle) * boostedSpeed;
  const vy = Math.min(boostedSpeed * 0.48, Math.sin(baseAngle) * boostedSpeed - 1.6);
  const outNorm = Math.max(0.01, Math.hypot(vx, vy));
  const clearance = exitPortal.radius + 18;
  return {
    x: exitPortal.x + (vx / outNorm) * clearance,
    y: exitPortal.y + (vy / outNorm) * clearance,
    vx,
    vy,
  };
}

/**
 * Computes elastic pinball ricochet velocity off a glowing sky bumper.
 * Banks head-on front hits steeply up-and-forward (sky-ramp bank shot) so shots arc thrillingly over rival roofs
 * instead of boomeranging back into the shooter's own house!
 */
export function computeBumperBounce(
  projPos: Vec2,
  projVel: Vec2,
  bumperPos: Vec2
): { vx: number; vy: number; nx: number; ny: number } {
  const dx = projPos.x - bumperPos.x;
  const dy = projPos.y - bumperPos.y;
  const dist = Math.max(0.01, Math.hypot(dx, dy));
  const nx = dx / dist;
  const ny = dy / dist;
  const dot = projVel.x * nx + projVel.y * ny;
  let rx = projVel.x - 2 * dot * nx;
  let ry = projVel.y - 2 * dot * ny;
  const speed = Math.hypot(rx, ry);
  const targetSpeed = Math.max(16.5, Math.min(29, speed * 1.16));
  if (speed > 0.05) {
    rx = (rx / speed) * targetSpeed;
    ry = (ry / speed) * targetSpeed;
  } else {
    rx = nx * targetSpeed;
    ry = ny * targetSpeed;
  }

  // Keep cross-valley shots banking forward across the street (up-and-over or diving down) rather than self-boomeranging!
  if (Math.abs(projVel.x) > 2.5 && Math.sign(rx) !== Math.sign(projVel.x)) {
    const forwardDir = Math.sign(projVel.x);
    rx = forwardDir * targetSpeed * 0.78;
    ry = (ny > 0.28 ? 0.56 : -0.62) * targetSpeed;
  }

  return { vx: rx, vy: ry, nx, ny };
}

/**
 * Builds a drifting Hot-Air Mystery Balloon or Parachute Airdrop carrying a wild surprise reward.
 */
export function createSkySurprise(
  rng: () => number,
  id: string,
  kind: 'balloon' | 'parachute',
  minClearY = 0
): SkySurpriseState {
  const reward = ALL_SURPRISE_REWARDS[Math.floor(rng() * ALL_SURPRISE_REWARDS.length) % ALL_SURPRISE_REWARDS.length];
  const meta = SURPRISE_REWARD_META[reward];
  const fromLeft = rng() < 0.5;
  const midX = WORLD_WIDTH / 2;
  if (kind === 'balloon') {
    const startX = fromLeft ? midX - 340 : midX + 340;
    const minY = Math.min(GROUND_Y - 760, GROUND_Y + minClearY - 260);
    const y = Math.round(minY - rng() * 140);
    return {
      id,
      kind: 'balloon',
      x: startX,
      y,
      vx: fromLeft ? 48 : -48,
      vy: 0,
      radius: 36,
      reward,
      color: meta.color,
      accentColor: meta.accent,
      label: meta.label,
    };
  }
  // Parachute airdrop descending lazily into the valley airspace
  const x = Math.round(midX + (rng() * 2 - 1) * 290);
  const y = Math.round(GROUND_Y - 880 - rng() * 120);
  return {
    id,
    kind: 'parachute',
    x,
    y,
    vx: 0,
    vy: 28,
    radius: 28,
    reward,
    color: meta.color,
    accentColor: meta.accent,
    label: meta.label,
  };
}

/**
 * Calculates impact damage from a collision speed, mass factor, and material resistance.
 * Low-speed settling contacts (< 2.6 speed) deal 0 damage so resting stacks never self-destruct.
 */
export function calculateImpactDamage(
  relativeSpeed: number,
  impactMass: number,
  damageResist: number
): number {
  const threshold = 2.6;
  if (relativeSpeed <= threshold) return 0;

  const excess = relativeSpeed - threshold;
  const massFactor = Math.min(2.6, Math.max(0.55, Math.sqrt(impactMass / 3.5)));
  const raw = (excess * 6.2 * massFactor) / Math.max(0.35, damageResist);
  return Math.round(raw);
}

/**
 * Calculates lethal impact, overhead crush, and fall-slam damage for squishy neighbors.
 * Resting contacts remain 0 damage while falling beams, toppling walls, and multi-story drops KO fast like the OG game!
 */
export function calculateNeighborImpactDamage(
  relativeSpeed: number,
  impactMass: number,
  isOverheadCrush: boolean,
  isGroundSlam: boolean
): number {
  if (isGroundSlam) {
    const fallThreshold = 3.25;
    if (relativeSpeed <= fallThreshold) return 0;
    const excess = relativeSpeed - fallThreshold;
    return Math.round(excess * 14.5 + 16);
  }

  const threshold = isOverheadCrush ? 2.05 : 1.9;
  if (relativeSpeed <= threshold) return 0;

  const excess = relativeSpeed - threshold;
  const massFactor = Math.min(3.4, Math.max(0.95, Math.sqrt(Math.max(1, impactMass) / 2.2)));
  if (isOverheadCrush) {
    // Even a short 1-story beam or roof drop onto a neighbor's head hits for instant/near-instant KO!
    return Math.round((excess * 18.5 + 18) * massFactor);
  }
  // Sideways tumbling walls & flung blocks also punish squishy neighbors hard
  return Math.round((excess * 11.5 + 8) * massFactor);
}

/**
 * Calculates continuous crushing damage when collapsed/disturbed structural beams or roofs
 * bear down on top of a neighbor (especially when pinned against a floor or ground below).
 */
export function calculateNeighborPinCrushDamage(
  overheadMass: number,
  maxOverheadSpeed: number,
  isPinnedBelow: boolean
): number {
  if (overheadMass < 2.2) return 0;
  const massFactor = Math.min(2.6, Math.max(0.85, Math.sqrt(overheadMass / 4.2)));
  const speedBonus = Math.min(18, Math.max(0, maxOverheadSpeed) * 5.5);
  const pinMult = isPinnedBelow ? 1.45 : 0.95;
  return Math.round((20 * massFactor + speedBonus) * pinMult);
}

/**
 * Calculates radial explosion damage and knockback impulse magnitude with smooth falloff.
 */
export function calculateExplosionEffect(
  distance: number,
  radius: number,
  maxDamage: number,
  maxForce: number
): { damage: number; forceMagnitude: number } {
  if (distance >= radius || radius <= 0) {
    return { damage: 0, forceMagnitude: 0 };
  }
  const falloff = 1 - distance / radius;
  const eased = falloff * (0.35 + 0.65 * falloff);
  return {
    damage: Math.round(maxDamage * eased),
    forceMagnitude: maxForce * eased,
  };
}

/**
 * Returns the closest point on an oriented 2D rectangle (OBB) to a world query point.
 * Used so wide beams and tall columns receive accurate surface blast distance & off-center lever torque.
 */
export function closestPointOnOBB(
  point: Vec2,
  center: Vec2,
  w: number,
  h: number,
  angle: number
): Vec2 {
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  const cos = Math.cos(-angle);
  const sin = Math.sin(-angle);

  const localX = dx * cos - dy * sin;
  const localY = dx * sin + dy * cos;

  const hw = w * 0.5;
  const hh = h * 0.5;
  const clampedX = Math.max(-hw, Math.min(hw, localX));
  const clampedY = Math.max(-hh, Math.min(hh, localY));

  const wCos = Math.cos(angle);
  const wSin = Math.sin(angle);
  return {
    x: center.x + clampedX * wCos - clampedY * wSin,
    y: center.y + clampedX * wSin + clampedY * wCos,
  };
}

/**
 * Exact Liang-Barsky slab test checking whether open segment (p0, p1) intersects an oriented rectangle.
 */
export function segmentIntersectsOBB(
  p0: Vec2,
  p1: Vec2,
  center: Vec2,
  w: number,
  h: number,
  angle: number
): boolean {
  const cos = Math.cos(-angle);
  const sin = Math.sin(-angle);

  const ax = p0.x - center.x;
  const ay = p0.y - center.y;
  const bx = p1.x - center.x;
  const by = p1.y - center.y;

  const x0 = ax * cos - ay * sin;
  const y0 = ax * sin + ay * cos;
  const x1 = bx * cos - by * sin;
  const y1 = bx * sin + by * cos;

  const dx = x1 - x0;
  const dy = y1 - y0;
  const hw = w * 0.5;
  const hh = h * 0.5;

  let tMin = 0.04; // Tiny margin near blast origin & target center
  let tMax = 0.96;

  if (Math.abs(dx) < 1e-6) {
    if (x0 < -hw || x0 > hw) return false;
  } else {
    let tx1 = (-hw - x0) / dx;
    let tx2 = (hw - x0) / dx;
    if (tx1 > tx2) {
      const tmp = tx1;
      tx1 = tx2;
      tx2 = tmp;
    }
    tMin = Math.max(tMin, tx1);
    tMax = Math.min(tMax, tx2);
    if (tMin > tMax) return false;
  }

  if (Math.abs(dy) < 1e-6) {
    if (y0 < -hh || y0 > hh) return false;
  } else {
    let ty1 = (-hh - y0) / dy;
    let ty2 = (hh - y0) / dy;
    if (ty1 > ty2) {
      const tmp = ty1;
      ty1 = ty2;
      ty2 = tmp;
    }
    tMin = Math.max(tMin, ty1);
    tMax = Math.min(tMax, ty2);
    if (tMin > tMax) return false;
  }

  return tMin <= tMax;
}

/**
 * Exact Continuous Collision Detection (CCD) ray-segment intersection against an oriented 2D rectangle (OBB).
 * Returns the earliest entry parametric fraction t in [0, 1], world entry point, and outward surface normal.
 */
export function raycastSegmentAgainstOBB(
  p0: Vec2,
  p1: Vec2,
  center: Vec2,
  w: number,
  h: number,
  angle: number,
  inflateRadius = 0
): { t: number; point: Vec2; normal: Vec2 } | null {
  const cos = Math.cos(-angle);
  const sin = Math.sin(-angle);

  const ax = p0.x - center.x;
  const ay = p0.y - center.y;
  const bx = p1.x - center.x;
  const by = p1.y - center.y;

  const x0 = ax * cos - ay * sin;
  const y0 = ax * sin + ay * cos;
  const x1 = bx * cos - by * sin;
  const y1 = bx * sin + by * cos;

  const dx = x1 - x0;
  const dy = y1 - y0;
  const hw = w * 0.5 + inflateRadius;
  const hh = h * 0.5 + inflateRadius;

  let tMin = 0;
  let tMax = 1;
  let hitLocalNormalX = 0;
  let hitLocalNormalY = 0;

  if (Math.abs(dx) < 1e-6) {
    if (x0 < -hw || x0 > hw) return null;
  } else {
    let tx1 = (-hw - x0) / dx;
    let tx2 = (hw - x0) / dx;
    let nx = -1;
    if (tx1 > tx2) {
      const tmp = tx1;
      tx1 = tx2;
      tx2 = tmp;
      nx = 1;
    }
    if (tx1 > tMin) {
      tMin = tx1;
      hitLocalNormalX = nx;
      hitLocalNormalY = 0;
    }
    tMax = Math.min(tMax, tx2);
    if (tMin > tMax) return null;
  }

  if (Math.abs(dy) < 1e-6) {
    if (y0 < -hh || y0 > hh) return null;
  } else {
    let ty1 = (-hh - y0) / dy;
    let ty2 = (hh - y0) / dy;
    let ny = -1;
    if (ty1 > ty2) {
      const tmp = ty1;
      ty1 = ty2;
      ty2 = tmp;
      ny = 1;
    }
    if (ty1 > tMin) {
      tMin = ty1;
      hitLocalNormalX = 0;
      hitLocalNormalY = ny;
    }
    tMax = Math.min(tMax, ty2);
    if (tMin > tMax) return null;
  }

  if (tMin < 0 || tMin > 1) return null;

  // If origin started inside the inflated OBB, orient normal outward from center
  if (hitLocalNormalX === 0 && hitLocalNormalY === 0) {
    if (Math.abs(x0) / Math.max(1, hw) >= Math.abs(y0) / Math.max(1, hh)) {
      hitLocalNormalX = x0 >= 0 ? 1 : -1;
    } else {
      hitLocalNormalY = y0 >= 0 ? 1 : -1;
    }
  }

  const wCos = Math.cos(angle);
  const wSin = Math.sin(angle);
  return {
    t: tMin,
    point: {
      x: p0.x + (p1.x - p0.x) * tMin,
      y: p0.y + (p1.y - p0.y) * tMin,
    },
    normal: {
      x: hitLocalNormalX * wCos - hitLocalNormalY * wSin,
      y: hitLocalNormalX * wSin + hitLocalNormalY * wCos,
    },
  };
}

/**
 * Computes combined tensile stretch and rotational bending strain for a structural mortar/timber joint.
 * Deadzones keep resting 6-story houses 100% motionless; strain >= 1.0 snaps the joint cleanly.
 */
export function computeJointStrain(
  stretch: number,
  angleErrorRad: number,
  maxStretch: number,
  maxAngleRad: number
): { tensileStrain: number; bendingStrain: number; totalStrain: number; ruptured: boolean } {
  const effStretch = Math.max(0, stretch - 0.6);
  const effAngle = Math.max(0, Math.abs(angleErrorRad) - 0.018);
  const tensileStrain = maxStretch > 0 ? effStretch / Math.max(0.5, maxStretch - 0.6) : 0;
  const bendingStrain = maxAngleRad > 0 ? effAngle / Math.max(0.02, maxAngleRad - 0.018) : 0;
  // Combine Euclidean + peak so pure tension, pure bending, or diagonal shear all snap realistically
  const totalStrain = Math.hypot(tensileStrain, bendingStrain * 0.85);
  return {
    tensileStrain,
    bendingStrain,
    totalStrain,
    ruptured: stretch > maxStretch || Math.abs(angleErrorRad) > maxAngleRad || totalStrain >= 1.08,
  };
}

/**
 * Advances a propagating finite-speed blast shockwave wavefront by dt seconds.
 */
export function computeShockwaveStep(
  currentRadius: number,
  maxRadius: number,
  waveSpeedPxPerSec: number,
  dt: number
): { prevRadius: number; nextRadius: number; finished: boolean } {
  const prevRadius = currentRadius;
  const nextRadius = Math.min(maxRadius, currentRadius + waveSpeedPxPerSec * dt);
  return {
    prevRadius,
    nextRadius,
    finished: nextRadius >= maxRadius,
  };
}

/**
 * Computes structural blast shielding (0.36..1.0) from solid walls standing between blast origin and target.
 * Thick brick bunkers shield interior rooms heavily until breached, while wood/glass transmit more shockwave.
 */
export function computeBlastOcclusionFactor(
  origin: Vec2,
  target: Vec2,
  occluders: ReadonlyArray<BlastOccluder>,
  ignoreId?: string
): number {
  const rayDist = Math.hypot(target.x - origin.x, target.y - origin.y);
  if (rayDist < 8) return 1.0;

  let factor = 1.0;
  for (let i = 0; i < occluders.length; i++) {
    const occ = occluders[i];
    if (occ.id === ignoreId || occ.material === 'prop') continue;

    // Quick bounding-circle rejection before exact OBB test
    const maxHalf = (occ.w + occ.h) * 0.55;
    const odx = occ.x - origin.x;
    const ody = occ.y - origin.y;
    if (Math.hypot(odx, ody) > rayDist + maxHalf) continue;

    if (segmentIntersectsOBB(origin, target, occ, occ.w, occ.h, occ.angle)) {
      const trans = getMaterialBlastOcclusion(occ.material);
      factor *= trans;
      if (factor <= 0.36) {
        return 0.36;
      }
    }
  }

  return Math.max(0.36, factor);
}

/**
 * Splits a long structural beam or column into two rigid sub-beams around an impact/blast point,
 * imparting a realistic V-buckle angular kick away from the fracture seam.
 * Supports 2-stage cascading fracture (depth 0 -> 1 -> 2) on massive 6-story beams.
 */
export function computeBeamFracture(
  block: {
    x: number;
    y: number;
    w: number;
    h: number;
    angle: number;
    vx: number;
    vy: number;
    angularVelocity: number;
  },
  impactPoint: Vec2,
  fractureDepth = 0
): [FracturePieceSpec, FracturePieceSpec] | null {
  if (fractureDepth >= 2) {
    return null;
  }
  const horizontalMajor = block.w >= block.h;
  const majorLen = horizontalMajor ? block.w : block.h;
  const minorLen = horizontalMajor ? block.h : block.w;

  const minLength = fractureDepth === 0 ? 94 : 68;
  const minAspect = fractureDepth === 0 ? 2.0 : 1.7;
  if (majorLen < minLength || majorLen / Math.max(1, minorLen) < minAspect) {
    return null;
  }

  // Project impact point onto local major axis
  const dx = impactPoint.x - block.x;
  const dy = impactPoint.y - block.y;
  const cos = Math.cos(-block.angle);
  const sin = Math.sin(-block.angle);
  const localX = dx * cos - dy * sin;
  const localY = dx * sin + dy * cos;
  const along = horizontalMajor ? localX : localY;
  const across = horizontalMajor ? localY : -localX;

  // Clamp fracture ratio to [0.34, 0.66] so neither sub-beam is a tiny sliver
  const rawRatio = 0.5 + along / majorLen;
  const splitRatio = Math.max(0.34, Math.min(0.66, rawRatio));

  const gap = 4; // Small kerf gap prevents immediate rigid-body interpenetration
  const lenA = Math.max(28, majorLen * splitRatio - gap * 0.5);
  const lenB = Math.max(28, majorLen * (1 - splitRatio) - gap * 0.5);

  const offsetA = -majorLen * 0.5 + lenA * 0.5;
  const offsetB = majorLen * 0.5 - lenB * 0.5;

  const wCos = Math.cos(block.angle);
  const wSin = Math.sin(block.angle);
  const majorAxis = horizontalMajor ? { x: wCos, y: wSin } : { x: -wSin, y: wCos };
  const normalAxis = { x: -majorAxis.y, y: majorAxis.x };

  // Push both pieces slightly away from impact side so the beam buckles inward naturally
  const buckleSign = across >= 0 ? -1 : 1;
  const sepSpeed = 1.15;
  const buckleOmega = 0.055 * buckleSign;

  const pieceA: FracturePieceSpec = {
    x: block.x + majorAxis.x * offsetA,
    y: block.y + majorAxis.y * offsetA,
    w: horizontalMajor ? lenA : minorLen,
    h: horizontalMajor ? minorLen : lenA,
    angle: block.angle,
    vx: block.vx - majorAxis.x * sepSpeed + normalAxis.x * buckleSign * 0.75,
    vy: block.vy - majorAxis.y * sepSpeed + normalAxis.y * buckleSign * 0.75,
    angularVelocity: block.angularVelocity + buckleOmega,
    fractureSide: 'end',
  };

  const pieceB: FracturePieceSpec = {
    x: block.x + majorAxis.x * offsetB,
    y: block.y + majorAxis.y * offsetB,
    w: horizontalMajor ? lenB : minorLen,
    h: horizontalMajor ? minorLen : lenB,
    angle: block.angle,
    vx: block.vx + majorAxis.x * sepSpeed + normalAxis.x * buckleSign * 0.75,
    vy: block.vy + majorAxis.y * sepSpeed + normalAxis.y * buckleSign * 0.75,
    angularVelocity: block.angularVelocity - buckleOmega,
    fractureSide: 'start',
  };

  return [pieceA, pieceB];
}

/**
 * Computes 2D Magnus lift force vector on a spinning spherical/curved projectile.
 */
export function computeMagnusForce(
  vx: number,
  vy: number,
  angularVelocity: number,
  radius: number,
  mass: number
): Vec2 {
  const speed = Math.hypot(vx, vy);
  if (speed < 1.5 || Math.abs(angularVelocity) < 0.02) {
    return { x: 0, y: 0 };
  }
  const clampedSpin = Math.max(-0.55, Math.min(0.55, angularVelocity));
  const coeff = 0.000016 * (radius / 18) * mass * clampedSpin;
  return {
    x: -vy * coeff,
    y: vx * coeff,
  };
}

/**
 * Wraps any finite angle in radians into (-PI, PI] in O(1) time (returning 0 for NaN/Infinity).
 */
export function wrapAngleRad(angle: number): number {
  if (!Number.isFinite(angle)) return 0;
  const twoPi = Math.PI * 2;
  let wrapped = (((angle + Math.PI) % twoPi) + twoPi) % twoPi - Math.PI;
  if (wrapped <= -Math.PI) wrapped += twoPi;
  return wrapped;
}

/**
 * Computes aerodynamic weathercocking angular velocity adjustment so finned/winged projectiles
 * smoothly align their nose toward their flight vector.
 */
export function computeAerodynamicAngularVelocity(
  vx: number,
  vy: number,
  currentAngle: number,
  currentAngularVel: number,
  noseOffsetRad = 0
): number {
  if (
    !Number.isFinite(vx) ||
    !Number.isFinite(vy) ||
    !Number.isFinite(currentAngle) ||
    !Number.isFinite(currentAngularVel) ||
    !Number.isFinite(noseOffsetRad)
  ) {
    return 0;
  }
  const speed = Math.hypot(vx, vy);
  if (speed < 2.2) return currentAngularVel * 0.96;

  const targetAngle = Math.atan2(vy, vx) + noseOffsetRad;
  const diff = wrapAngleRad(targetAngle - currentAngle);

  const dynamicPressure = Math.min(1.4, speed / 14);
  const spring = diff * 0.085 * dynamicPressure;
  const damped = currentAngularVel * 0.84 + spring;
  return Math.max(-0.35, Math.min(0.35, damped));
}

export interface VictoryTiebreaker {
  leftIntegrityPct?: number;
  rightIntegrityPct?: number;
  activeTeam?: TeamId;
}

/**
 * Evaluates whether a team has won (all opposing neighbors eliminated).
 * On a simultaneous double-KO, breaks the tie using remaining house integrity %
 * (falling back to the non-active defender or `'left'` when tied/omitted).
 */
export function evaluateVictory(
  neighbors: ReadonlyArray<Pick<NeighborState, 'team' | 'alive'>>,
  tiebreaker?: VictoryTiebreaker
): TeamId | null {
  const leftAlive = neighbors.some((n) => n.team === 'left' && n.alive);
  const rightAlive = neighbors.some((n) => n.team === 'right' && n.alive);

  if (!leftAlive && !rightAlive) {
    const leftPct = tiebreaker?.leftIntegrityPct;
    const rightPct = tiebreaker?.rightIntegrityPct;
    if (
      typeof leftPct === 'number' &&
      typeof rightPct === 'number' &&
      Number.isFinite(leftPct) &&
      Number.isFinite(rightPct) &&
      leftPct !== rightPct
    ) {
      return leftPct > rightPct ? 'left' : 'right';
    }
    if (tiebreaker?.activeTeam) {
      return tiebreaker.activeTeam === 'left' ? 'right' : 'left';
    }
    return 'left';
  }
  if (!rightAlive) return 'left';
  if (!leftAlive) return 'right';
  return null;
}

/**
 * Computes the next turn's wind speed smoothly bounded in [-9, 9].
 */
export function nextWindValue(currentWind: number, rand01: number): number {
  const delta = (rand01 * 2 - 1) * 5.5;
  const blended = currentWind * 0.45 + delta;
  const clamped = Math.max(-9, Math.min(9, blended));
  return Math.round(clamped * 10) / 10;
}

/**
 * Computes a realistic AI slingshot pull vector to lob or snipe a projectile from shooterPos toward targetPos,
 * compensating for per-weapon gravity and wind across the 3680px street.
 */
export function computeAiPull(
  shooterPos: Vec2,
  targetPos: Vec2,
  wind: number,
  weapon: WeaponId,
  jitterSeed = 0.5,
  gravityMult = 1
): Vec2 {
  const dx = targetPos.x - shooterPos.x;
  const dy = targetPos.y - shooterPos.y;
  const dist = Math.abs(dx);
  const dir = dx >= 0 ? 1 : -1;

  const spec = WEAPONS[weapon];
  const gScale = (spec.gravityScale ?? 1) * gravityMult;
  const wScale = spec.windScale ?? 1;

  // Choose flight time matched to flat Sniper, low-drop Babzooka, or high-arcing artillery over 18-story towers & 4,400px valleys
  const flightTime =
    weapon === 'sniper'
      ? Math.max(0.46, Math.min(1.08, dist / 2450))
      : weapon === 'babzooka'
        ? Math.max(1.05, Math.min(2.02, dist / 1450))
        : Math.max(1.55, Math.min(2.88, dist / 980));

  const ay = GRAVITY_Y * 1000 * gScale;
  const ax = wind * 28 * wScale;

  // Compensate gently for projectile air drag over long 4,400px valley trajectories
  const dragRate = 0.095;
  const dragFactor = (1 - Math.exp(-dragRate * flightTime)) / (dragRate * flightTime);

  // Required initial velocity in px/s with drag compensation:
  const reqVx = (dx - 0.5 * ax * flightTime * flightTime * dragFactor) / (flightTime * dragFactor);
  const reqVy =
    (dy - 0.5 * ay * flightTime * flightTime * (0.55 + 0.45 * dragFactor)) /
    (flightTime * (0.55 + 0.45 * dragFactor));

  // Convert back to Matter.js 0.20 velocity units (px per 1/60s base tick)
  const matterVx = reqVx / 60;
  const matterVy = reqVy / 60;

  let pullX = -matterVx / spec.speedScale;
  let pullY = -matterVy / spec.speedScale;

  // Add subtle natural human variance (±6% power, ±4% elevation)
  const jitterA = (jitterSeed - 0.5) * 0.12;
  const jitterB = (((jitterSeed * 7.3) % 1) - 0.5) * 0.09;
  pullX *= 1 + jitterA;
  pullY *= 1 + jitterB;

  // Ensure pull is clamped within slingshot limits and aims toward opponent
  const mag = Math.hypot(pullX, pullY);
  if (mag > MAX_PULL_DISTANCE) {
    const scale = MAX_PULL_DISTANCE / mag;
    pullX *= scale;
    pullY *= scale;
  } else if (mag < MIN_PULL_DISTANCE + 25) {
    pullX = -dir * 120;
    pullY = weapon === 'sniper' ? 12 : 95;
  }

  return { x: pullX, y: pullY };
}

export interface StructuralSupportBlock {
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number;
  material: BlockMaterial;
}

export interface VisibleWallpaperSpan {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface LocalBlockBox {
  cx: number;
  cy: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
  absSin: number;
  isGlass: boolean;
}

function buildLocalStructuralBoxes(
  houseX: number,
  groundY: number,
  teamBlocks: ReadonlyArray<StructuralSupportBlock>
): LocalBlockBox[] {
  const boxes: LocalBlockBox[] = [];
  for (const blk of teamBlocks) {
    if (blk.material === 'prop') continue;
    const cos = Math.abs(Math.cos(blk.angle));
    const sin = Math.abs(Math.sin(blk.angle));
    const halfW = (blk.w * cos + blk.h * sin) * 0.5;
    const halfH = (blk.w * sin + blk.h * cos) * 0.5;
    const lx = blk.x - houseX;
    const ly = blk.y - groundY;
    boxes.push({
      cx: lx,
      cy: ly,
      left: lx - halfW,
      right: lx + halfW,
      top: ly - halfH,
      bottom: ly + halfH,
      width: halfW * 2,
      height: halfH * 2,
      absSin: sin,
      isGlass: blk.material === 'glass',
    });
  }
  return boxes;
}

/**
 * Computes only strictly enclosed house-local interior wallpaper bays bounded by:
 *   1. A standing vertical wall on the LEFT AND a standing vertical wall on the RIGHT,
 *   2. A continuous horizontal ceiling/roof slab directly overhead spanning the entire bay, AND
 *   3. A continuous horizontal floor slab (or ground) directly underneath spanning the entire bay.
 * Each emitted span is tightly clipped to the inner edges of those live walls, ceiling, and floor so
 * wallpaper can NEVER protrude past an outer wall, overhang under a beam, poke above a roof, or linger
 * after destruction.
 */
export function computeSupportedWallpaperSpans(
  rects: ReadonlyArray<WallpaperRect>,
  houseX: number,
  groundY: number,
  teamBlocks: ReadonlyArray<StructuralSupportBlock>
): VisibleWallpaperSpan[] {
  if (rects.length === 0 || teamBlocks.length === 0) return [];
  const boxes = buildLocalStructuralBoxes(houseX, groundY, teamBlocks);
  if (boxes.length === 0) return [];

  // Partition into upright walls/pillars (tilted < ~25°) and horizontal floor/roof slabs (tilted < ~20°)
  const uprightWalls: LocalBlockBox[] = [];
  const horizontalSlabs: LocalBlockBox[] = [];
  for (const b of boxes) {
    if (b.height >= 44 && b.height > b.width * 1.15 && b.absSin < 0.42) {
      uprightWalls.push(b);
    }
    if (b.width >= 56 && b.absSin < 0.35) {
      horizontalSlabs.push(b);
    }
  }
  if (uprightWalls.length < 2 || horizontalSlabs.length === 0) return [];

  const spans: VisibleWallpaperSpan[] = [];

  for (const r of rects) {
    // Subdivide true 2-story tall template rects (>= 222px: Galleon mast, Observatory dome, Citadel twin towers)
    // without splitting single-story double-height grand cathedral halls (~186px).
    const subBands = r.h > 205 ? 2 : 1;
    const bandH = r.h / subBands;
    const rectLeft = r.x - r.w / 2;
    const rectRight = r.x + r.w / 2;

    for (let bi = 0; bi < subBands; bi++) {
      const bandTop = r.y + bi * bandH;
      const bandBot = bandTop + bandH;
      const isGroundStory = bandBot >= -16;

      // 1. Gather standing vertical walls framing THIS story band within this rect's horizontal zone
      const bandWalls: LocalBlockBox[] = [];
      for (const w of uprightWalls) {
        if (w.cx < rectLeft - 36 || w.cx > rectRight + 36) continue;
        const overlap = Math.min(w.bottom, bandBot) - Math.max(w.top, bandTop);
        if (overlap >= bandH * 0.52) {
          bandWalls.push(w);
        }
      }
      if (bandWalls.length < 2) continue;
      bandWalls.sort((a, b) => a.cx - b.cx);

      // 2. Gather overhead ceiling slabs & lower floor slabs aligned with this story band
      const ceilSlabs: LocalBlockBox[] = [];
      const floorSlabs: LocalBlockBox[] = [];
      for (const s of horizontalSlabs) {
        if (s.bottom >= bandTop - 22 && s.top <= bandTop + bandH * 0.42) {
          ceilSlabs.push(s);
        }
        if (!isGroundStory && s.top <= bandBot + 24 && s.bottom >= bandBot - 36) {
          floorSlabs.push(s);
        }
      }
      if (ceilSlabs.length === 0) continue;
      if (!isGroundStory && floorSlabs.length === 0) continue;

      // 3. Emit each enclosed wall-to-wall bay that has continuous ceiling AND floor coverage
      for (let wi = 0; wi < bandWalls.length - 1; wi++) {
        const leftWall = bandWalls[wi];
        const rightWall = bandWalls[wi + 1];
        const rawSpan = rightWall.cx - leftWall.cx;
        // Reject tiny overlaps or giant blown-out voids (> max intact room span ~295px)
        if (rawSpan < 32 || rawSpan > 295) continue;

        const bayMid = (leftWall.cx + rightWall.cx) * 0.5;
        if (bayMid < rectLeft - 8 || bayMid > rectRight + 8) continue;

        // Verify continuous overhead ceiling across the full bay (bridges <= 28px split-beam seams, rejects open gaps)
        const sampleCount = Math.max(4, Math.ceil(rawSpan / 28));
        let ceilingOk = true;
        let ceilEdgeY = -Infinity;
        for (let si = 0; si <= sampleCount; si++) {
          const t = 0.08 + (si / sampleCount) * 0.84;
          const sx = leftWall.cx + rawSpan * t;
          let found: LocalBlockBox | null = null;
          for (const cs of ceilSlabs) {
            if (cs.left - 14 <= sx && cs.right + 14 >= sx) {
              found = cs;
              break;
            }
          }
          if (!found) {
            ceilingOk = false;
            break;
          }
          // Keep top edge strictly inside/below the ceiling beam centerline (never poking above the beam!)
          const safeCeilY = Math.max(found.cy, found.bottom - 5);
          if (safeCeilY > ceilEdgeY) ceilEdgeY = safeCeilY;
        }
        if (!ceilingOk) continue;

        // Verify continuous floor support across the full bay (or ground for Story 1)
        let floorEdgeY = 0;
        if (!isGroundStory) {
          let floorOk = true;
          floorEdgeY = Infinity;
          for (let si = 0; si <= sampleCount; si++) {
            const t = 0.08 + (si / sampleCount) * 0.84;
            const sx = leftWall.cx + rawSpan * t;
            let found: LocalBlockBox | null = null;
            for (const fs of floorSlabs) {
              if (fs.left - 14 <= sx && fs.right + 14 >= sx) {
                found = fs;
                break;
              }
            }
            if (!found) {
              floorOk = false;
              break;
            }
            // Keep bottom edge strictly inside/above the floor beam centerline (never hanging below!)
            const safeFloorY = Math.min(found.cy, found.top + 5);
            if (safeFloorY < floorEdgeY) floorEdgeY = safeFloorY;
          }
          if (!floorOk) continue;
        }

        // Tuck horizontal edges strictly inside the walls (and inner face of glass windows)
        const bayLeft = leftWall.isGlass ? leftWall.right - 2 : leftWall.cx;
        const bayRight = rightWall.isGlass ? rightWall.left + 2 : rightWall.cx;
        const top = Math.max(ceilEdgeY, Math.min(leftWall.top, rightWall.top) - 3);
        const bottom = isGroundStory ? 0 : Math.min(floorEdgeY, Math.max(leftWall.bottom, rightWall.bottom) + 3);
        const width = bayRight - bayLeft;
        const height = bottom - top;
        if (width >= 16 && height >= 28) {
          spans.push({
            left: bayLeft,
            top,
            width,
            height,
          });
        }
      }
    }
  }

  return spans;
}

/**
 * Checks whether at least `minBlocks` live non-prop structural blocks still occupy a house-local region
 * centered at `(relX, relY)` with half-extents `(halfW, halfH)`. Used to hide elevated backdrop
 * ornaments (sails, domes, spires, pennants, radar dishes, chimney smoke) once their support collapses.
 */
export function hasStructuralSupportAt(
  houseX: number,
  groundY: number,
  relX: number,
  relY: number,
  halfW: number,
  halfH: number,
  teamBlocks: ReadonlyArray<StructuralSupportBlock>,
  minBlocks = 1
): boolean {
  if (teamBlocks.length === 0) return false;
  const minX = relX - halfW;
  const maxX = relX + halfW;
  const minY = relY - halfH;
  const maxY = relY + halfH;
  let count = 0;

  for (const blk of teamBlocks) {
    if (blk.material === 'prop') continue;
    const sin = Math.abs(Math.sin(blk.angle));
    // Heavily tilted/toppled wreckage cannot hold up intact elevated sails, domes, radar dishes, or spires
    if (sin > 0.45) continue;
    const cos = Math.abs(Math.cos(blk.angle));
    const bHalfW = (blk.w * cos + blk.h * sin) * 0.5;
    const bHalfH = (blk.w * sin + blk.h * cos) * 0.5;
    const lx = blk.x - houseX;
    const ly = blk.y - groundY;
    if (lx + bHalfW >= minX && lx - bHalfW <= maxX && ly + bHalfH >= minY && ly - bHalfH <= maxY) {
      count++;
      if (count >= minBlocks) return true;
    }
  }
  return false;
}

/**
 * Returns the highest surviving structural top Y (negative = above ground) within a horizontal column
 * band `[relX - halfW, relX + halfW]`, or `0` if no structural blocks remain in that column.
 */
export function computeStandingColumnTopY(
  houseX: number,
  groundY: number,
  relX: number,
  halfW: number,
  teamBlocks: ReadonlyArray<StructuralSupportBlock>
): number {
  let highestTop = 0;
  for (const blk of teamBlocks) {
    if (blk.material === 'prop') continue;
    const cos = Math.abs(Math.cos(blk.angle));
    const sin = Math.abs(Math.sin(blk.angle));
    const bHalfW = (blk.w * cos + blk.h * sin) * 0.5;
    const bHalfH = (blk.w * sin + blk.h * cos) * 0.5;
    const lx = blk.x - houseX;
    if (lx + bHalfW < relX - halfW || lx - bHalfW > relX + halfW) continue;
    const topY = blk.y - groundY - bHalfH;
    if (topY < highestTop) {
      highestTop = topY;
    }
  }
  return highestTop;
}

export const CAMERA_MIN_ZOOM_MULT = 1.0;
export const CAMERA_MAX_ZOOM_MULT = 3.6;
export const CAMERA_ZOOM_STEP = 1.28;

export type CameraFocusPreset = 'overview' | 'left' | 'right' | 'shooter';

/**
 * Clamps a user zoom multiplier cleanly between 1.0x (full arena overview) and 3.6x close-up,
 * snapping values very close to 1.0x back to exact 1.0 so overview framing cleanly re-engages.
 */
export function clampCameraZoomMult(mult: number): number {
  if (!Number.isFinite(mult) || mult <= 1.03) return CAMERA_MIN_ZOOM_MULT;
  return Math.min(CAMERA_MAX_ZOOM_MULT, Math.round(mult * 1000) / 1000);
}

/**
 * Computes the new camera center (cx, cy) so that zooming from `currentZoom` to `nextZoom`
 * keeps the exact world point `(anchorWorldX, anchorWorldY)` pinned under the user's cursor or pinch midpoint.
 */
export function computeZoomAroundPoint(
  currentZoom: number,
  nextZoom: number,
  currentCx: number,
  currentCy: number,
  anchorWorldX: number,
  anchorWorldY: number
): Vec2 {
  const safeCur = Math.max(0.05, currentZoom);
  const safeNext = Math.max(0.05, nextZoom);
  const ratio = safeCur / safeNext;
  return {
    x: anchorWorldX - (anchorWorldX - currentCx) * ratio,
    y: anchorWorldY - (anchorWorldY - currentCy) * ratio,
  };
}

/**
 * Clamps a zoomed camera center cleanly within playable world bounds (houses, sky towers, and lawn ground)
 * so panning can never drift off into empty void.
 */
export function clampCameraPanTarget(
  cx: number,
  cy: number,
  zoom: number,
  viewportW: number,
  viewportH: number,
  maxHouseH = 980
): Vec2 {
  const safeZoom = Math.max(0.05, zoom);
  const halfVisW = viewportW / (2 * safeZoom);
  const halfVisH = viewportH / (2 * safeZoom);

  const worldLeft = -140;
  const worldRight = WORLD_WIDTH + 140;
  const minCx = worldLeft + halfVisW;
  const maxCx = worldRight - halfVisW;
  const clampedX = minCx > maxCx ? WORLD_WIDTH / 2 : Math.max(minCx, Math.min(maxCx, cx));

  const worldTop = Math.min(-260, GROUND_Y - maxHouseH - 420);
  const worldBottom = GROUND_Y + 260;
  const minCy = worldTop + halfVisH;
  const maxCy = worldBottom - halfVisH;
  const clampedY = minCy > maxCy ? (worldTop + worldBottom) * 0.5 : Math.max(minCy, Math.min(maxCy, cy));

  return { x: clampedX, y: clampedY };
}

/**
 * Computes target zoom multiplier and world focus coordinates for quick camera views
 * (Overview Fit, Maple House close-up, Oak House close-up, or Active Shooter close-up).
 */
export function computeCameraFocusTarget(
  preset: CameraFocusPreset,
  opts: {
    activeTeam: TeamId;
    activeShooterPos?: Vec2 | null;
    leftHouseH?: number;
    rightHouseH?: number;
    baseCy: number;
    defaultZoomMult?: number;
  }
): { zoomMult: number; cx: number; cy: number } {
  if (preset === 'overview') {
    return { zoomMult: CAMERA_MIN_ZOOM_MULT, cx: WORLD_WIDTH / 2, cy: opts.baseCy };
  }
  const targetMult = clampCameraZoomMult(opts.defaultZoomMult ?? 2.15);
  if (preset === 'left') {
    const h = opts.leftHouseH ?? 920;
    return {
      zoomMult: targetMult,
      cx: LEFT_HOUSE_X + 110,
      cy: GROUND_Y - Math.min(440, h * 0.36),
    };
  }
  if (preset === 'right') {
    const h = opts.rightHouseH ?? 920;
    return {
      zoomMult: targetMult,
      cx: RIGHT_HOUSE_X - 110,
      cy: GROUND_Y - Math.min(440, h * 0.36),
    };
  }
  // 'shooter': center on active neighbor biased slightly toward the center street for clear slingshot aiming
  const dir = opts.activeTeam === 'left' ? 1 : -1;
  const shooter = opts.activeShooterPos ?? {
    x: opts.activeTeam === 'left' ? LEFT_HOUSE_X : RIGHT_HOUSE_X,
    y: GROUND_Y - 220,
  };
  return {
    zoomMult: targetMult,
    cx: shooter.x + dir * 220,
    cy: shooter.y - 50,
  };
}


