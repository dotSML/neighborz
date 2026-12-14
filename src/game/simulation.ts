import Matter from 'matter-js';
import {
  AI_PERSONALITY_ORDER,
  pickBestAiNeighbor,
  planSmartAiShot,
  shouldAiTriggerMidFlightAbility,
  type AiShotPlan,
} from './ai/aiSolver.ts';
import { computePartyAwards } from './awards.ts';
import {
  FIXED_DT,
  GRAVITY_Y,
  GROUND_Y,
  LEFT_HOUSE_X,
  MATERIAL_PROPS,
  NEIGHBOR_MAX_HP,
  RIGHT_HOUSE_X,
  TEAM_META,
  TURN_TIME_LIMIT,
  WEAPON_ORDER,
  WEAPONS,
  WORLD_WIDTH,
} from './constants.ts';
import {
  CLASSIC_PARTY_MAP_IDS,
  getHouseBlueprint,
  getHouseMapSpec,
  getNeighborBlueprints,
  HOUSE_MAP_ORDER,
} from './houseBlueprints.ts';
import { pickNeutralStructure } from './maps/neutralStructures.ts';
import { getNeighborPassiveId } from './maps/roster.ts';
import {
  computeLandscapeBoulderLaunch,
  computeRedwoodTimberImpulse,
  computeVolcanoEruptionRocks,
  findFireSpreadTargets,
  FIRE_JOINT_WEAKEN_SCALE,
  FIRE_LIVE_DURATION_SEC,
  FIRE_SPREAD_RADIUS,
  FIRE_TURN_BURN_TICKS,
  FIRE_TURN_DAMAGE,
  isFlammableMaterial,
  isFlammableProp,
  propagateElectricGrid,
  shouldPropIgniteOnDestroy,
  shouldWeaponIgnite,
} from './physics/elements.ts';
import {
  getBlockInitialHp,
  getMaterialBlastForceScale,
  isStructuralMaterial,
  PROP_OVERRIDES,
} from './physics/materials.ts';
import {
  COUCH_BOUNCE,
  computeCouchBounceVelocity,
  GAS_GRILL_BLAST,
  isElectricProp,
  shouldRicochetOffSteel,
  TV_SHORT_CIRCUIT,
} from './physics/props.ts';
import {
  BUTT_SLAB_STIFF_SCALE,
  classifyLoadBearingBlocks,
  computeBlockCollisionMult,
  computeMagnetBlockPullScale,
  evaluateCantileverOverhang,
  isHorizontalButtSlabSeam,
} from './physics/structural.ts';
import {
  canFireInPhase,
  canTriggerAbilityInPhase,
  DEFAULT_SETTLE_HARD_TIMEOUT,
  DEFAULT_SETTLE_MIN_SECONDS,
  evaluateSettleStep,
  pickNextRoundRobinNeighbor,
} from './physics/turnState.ts';
import {
  computeGustShiftWind,
  computeTrampolineDeflection,
  computeWindForMode,
  createTrampolineShield,
  pickCratePowerUp,
  POWERUP_META,
  stepTrampolineShield,
} from './powerups.ts';
import {
  buildLandscapeFeatureBlocks,
  createSeededRng,
  getLandscapeBonusCrateSpots,
  normalizeWorldSeed,
} from './proceduralWorld.ts';
import {
  SURPRISE_REWARD_META,
  calculateExplosionEffect,
  calculateImpactDamage,
  calculateNeighborImpactDamage,
  calculateNeighborPinCrushDamage,
  closestPointOnOBB,
  computeAerodynamicAngularVelocity,
  computeBeamFracture,
  computeBlastOcclusionFactor,
  computeBumperBounce,
  computeJointStrain,
  computeMagnusForce,
  computePortalExit,
  computeShockwaveStep,
  computeSlingshotVelocity,
  createSkySurprise,
  evaluateVictory,
  generateArenaGadgets,
  generateMysteryBoxLayout,
  getCatacowBounceBlast,
  pickNeighborhoodAnomaly,
  raycastSegmentAgainstOBB,
  resolveMatchWorldConfig,
  sanitizeEnabledMaps,
  wrapAngleRad,
  type BlastOccluder,
} from './rules.ts';
import type {
  ActiveAnomalyState,
  AiDifficulty,
  AiPersonalityId,
  AimPreview,
  AnomalyKind,
  ArenaGadgetState,
  BlockMaterial,
  BlockState,
  BlockStyle,
  DebrisState,
  HatStyle,
  HouseMapId,
  HouseMapSpec,
  HudSnapshot,
  LandscapeFeatureId,
  LastShotMemory,
  LiveComboState,
  MatchStats,
  MysteryBoxState,
  NeighborPassiveId,
  NeighborState,
  NeutralStructureId,
  PowerUpKind,
  PowerUpsMode,
  ProjectileState,
  PropKind,
  ShockwaveState,
  SimEvent,
  SkySurpriseState,
  SquadArchetypePreset,
  StreetMutatorId,
  TeamId,
  TemplateMapId,
  TrampolineShieldState,
  TurnImpactRecap,
  TurnOrderMode,
  TurnPhase,
  Vec2,
  WeaponId,
  WindMode,
  WorldBiomeId,
  WorldMode,
  WorldSnapshot,
} from './types.ts';
import {
  BABZOOKA_AFTERBURNER_SPEED,
  BABZOOKA_BRICK_MULT,
  BABZOOKA_STEEL_MULT,
  BOOMERANG_BACKSTAB_MULT,
  computeBabzookaAfterburnerHeading,
  computeBoomerangCurveAccel,
  computeBoomerangWhipVelocity,
  computeCowBellySlamVelocity,
  computeFireworkSteerHeading,
  computeFuseTickInterval,
  computeMagnetPullForce,
  computeMoleDiveVelocity,
  computeSkyDropAltitude,
  getWeaponAbilityCharges,
  MAGNET_VORTEX_DURATION,
  MAGNET_VORTEX_RADIUS,
  MOLE_BURROW_LAYERS,
  SNIPER_FLAK_DAMAGE,
  SNIPER_FLAK_RADIUS,
  SNIPER_JOINT_STRAIN_MULT,
  weaponHasMidFlightAbility,
} from './weapons/behaviors.ts';

const CAT_GROUND = 0x0001;
const CAT_LEFT_HOUSE = 0x0002;
const CAT_RIGHT_HOUSE = 0x0004;
const CAT_PROJECTILE = 0x0008;
const CAT_DEBRIS = 0x0020;
const CAT_ALL = 0xffff;

interface BlockEntity {
  id: string;
  team: TeamId;
  material: BlockMaterial;
  style?: BlockStyle;
  propKind?: PropKind;
  isStatic?: boolean;
  isLandscape?: boolean;
  isNeutral?: boolean;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  fractured?: boolean;
  fractureDepth: number;
  fractureSide?: 'start' | 'end';
  stress: number;
  fatigue: number;
  restX: number;
  restY: number;
  wasDisturbed?: boolean;
  tntFuse?: number;
  grillFuse?: number;
  tvZapped?: boolean;
  boilerFuse?: number;
  boilerLaunching?: boolean;
  boilerFlightTime?: number;
  boulderActive?: boolean;
  boulderRestX?: number;
  boulderRestY?: number;
  boulderPreVx?: number;
  boulderPreVy?: number;
  boulderPreOmega?: number;
  boulderCrushCooldown?: number;
  burning?: boolean;
  burnTurnsLeft?: number;
  burnLiveTimer?: number;
  burnCanSpread?: boolean;
  electrifiedTimer?: number;
  overhangTicks?: number;
  overhangCreaking?: boolean;
  loadBearing?: boolean;
  criticalWeak?: boolean;
  chandelierDropped?: boolean;
  glassFacadeAnchor?: boolean;
  body: Matter.Body;
}

interface DebrisEntity {
  id: string;
  team: TeamId;
  material: BlockMaterial;
  w: number;
  h: number;
  life: number;
  maxLife: number;
  fill: string;
  stroke: string;
  body: Matter.Body;
}

interface StructuralJoint {
  id: string;
  blockAId: string;
  blockBId: string;
  localA: Vec2;
  localB: Vec2;
  restAngleDiff: number;
  maxStretch: number;
  maxAngle: number;
  stiffness: number;
  angularStiffness: number;
  isButtSlab?: boolean;
}

interface ActiveShockwave {
  id: string;
  origin: Vec2;
  radius: number;
  prevRadius: number;
  coreRadius: number;
  blastRadius: number;
  maxRadius: number;
  speed: number;
  maxDamage: number;
  maxForce: number;
  intensity: number;
  color: string;
  weapon?: WeaponId;
  afterburner?: boolean;
  backstab?: boolean;
  occluders: BlastOccluder[];
  hitBlocks: Set<string>;
  hitNeighbors: Set<string>;
  hitDebris: Set<string>;
}

interface NeighborEntity {
  id: string;
  team: TeamId;
  index: number;
  name: string;
  signatureWeapon: WeaponId;
  passiveId: NeighborPassiveId;
  shirtColor: string;
  hairColor: string;
  skinColor: string;
  hatStyle: HatStyle;
  bodyScale: number;
  hp: number;
  maxHp: number;
  shieldHp: number;
  cooldownTurns: number;
  bracedTurns: number;
  lastStandActive: boolean;
  alive: boolean;
  corpseRemoved: boolean;
  koTimer: number;
  hitFlash: number;
  impactDmgCooldown: number;
  pinCrushCooldown: number;
  tiltAngle: number;
  tiltVel: number;
  squash: number;
  squashVel: number;
  preStepVx: number;
  preStepVy: number;
  body: Matter.Body;
}

interface ProjectileEntity {
  id: string;
  weapon: WeaponId;
  team: TeamId;
  radius: number;
  fuseRemaining: number;
  abilityUsed: boolean;
  abilityChargesLeft: number;
  bounces: number;
  armedToExplode: boolean;
  sniperPiercesLeft?: number;
  boulderSmashesLeft?: number;
  moleDigsLeft?: number;
  boomerangCleavesLeft?: number;
  afterburner?: boolean;
  trickShotCount?: number;
  graceTicks?: number;
  piercedBlockIds?: Set<string>;
  ccdHitTick?: number;
  fuseTickAccum?: number;
  steerAngle?: number;
  vortexTimer?: number;
  vortexPulseAccum?: number;
  variant?: 'flare' | 'donkey' | 'singing' | 'mini' | 'returning' | 'vortex';
  donkeyTargetX?: number;
  donkeySmashes?: number;
  smashCooldown?: number;
  rocketHeading?: Vec2;
  isMini?: boolean;
  boosted: boolean;
  age: number;
  hasHit: boolean;
  detonated: boolean;
  exitedOwnHouse: boolean;
  preStepVx: number;
  preStepVy: number;
  preStepOmega: number;
  body: Matter.Body;
}

export interface SimulationConfig {
  aiTeams: Record<TeamId, boolean>;
  ambientPreview?: boolean;
  worldMode?: WorldMode;
  worldSeed?: string;
  mirrorMode?: boolean;
  enabledMaps?: HouseMapId[];
  leftMapOverride?: HouseMapId;
  rightMapOverride?: HouseMapId;
  landscapeFeatureOverride?: LandscapeFeatureId;
  neutralStructureOverride?: NeutralStructureId | null;
  forceRollingBoulders?: boolean;
  strictWeaponLock?: boolean;
  powerUpsMode?: PowerUpsMode;
  windMode?: WindMode;
  suddenDeathTurn?: number;
  turnTimeLimit?: number;
  teamSizeLeft?: number;
  teamSizeRight?: number;
  turnOrder?: TurnOrderMode;
  bonusWeapons?: boolean;
  magnetBombEnabled?: boolean;
  aiDifficulty?: AiDifficulty;
  squadPreset?: SquadArchetypePreset;
  mutators?: StreetMutatorId[];
  aiPersonality?: AiPersonalityId;
}

export class NeighborhoodSimulation {
  private engine: Matter.Engine;
  private world: Matter.World;
  private collisionStartHandler: ((event: Matter.IEventCollision<Matter.Engine>) => void) | null = null;
  private collisionActiveHandler: ((event: Matter.IEventCollision<Matter.Engine>) => void) | null = null;
  private destroyed = false;

  private blocks = new Map<string, BlockEntity>();
  private debris: DebrisEntity[] = [];
  private joints: StructuralJoint[] = [];
  private chandelierHooks = new Map<
    string,
    { ceilingBlockId: string; chandelierId: string; localOffset: Vec2; restRelAngle: number }
  >();
  private neighbors = new Map<string, NeighborEntity>();
  private projectiles = new Map<string, ProjectileEntity>();
  private shockwaves: ActiveShockwave[] = [];
  private mysteryBoxes = new Map<string, MysteryBoxState>();
  private arenaGadgets: ArenaGadgetState[] = [];
  private skySurprises: SkySurpriseState[] = [];
  private skyBaseY = new Map<string, number>();
  private trampolineShields: TrampolineShieldState[] = [];
  private shieldStunTurns = new Map<string, number>();
  private activeAnomaly: ActiveAnomalyState | null = null;
  private lastAnomalyKind: AnomalyKind | null = null;
  private pendingSuperWeaponQueue: Record<TeamId, WeaponId[]> = { left: [], right: [] };
  private overchargeTeam: Record<TeamId, boolean> = { left: false, right: false };
  private tacticalTokens: Record<TeamId, number> = { left: 2, right: 2 };
  private hypeMeter: Record<TeamId, number> = { left: 0, right: 0 };
  private lastCratePowerUp: Record<TeamId, PowerUpKind | null> = { left: null, right: null };
  private pendingStormX: number | null = null;
  private mutators = new Set<StreetMutatorId>();
  private aiPersonality: AiPersonalityId | null = null;
  private matchRng: () => number = Math.random;
  private landscapeClearY = 0;
  private neutralStructureId: NeutralStructureId | null = null;
  private projGadgetCooldown = new Map<string, number>();
  private projJetstreamCooldown = new Map<string, number>();
  private bodyLookup = new Map<
    number,
    { kind: 'block' | 'neighbor' | 'projectile' | 'debris' | 'ground'; id: string }
  >();
  private jointSnapEventsThisStep = 0;
  private impactClackEventsThisStep = 0;
  private structureVersion = 1;
  private loadBearingCacheVersion = -1;
  private lastMotionVersionTick = -100;
  private lastLoadBearingTick = -100;
  private teamWakeUntilTick: Record<TeamId, number> = { left: 0, right: 0 };
  private blockIterBuf: BlockEntity[] = [];

  private tick = 0;
  private simTime = 0;
  private settleGrace = 0.85; // Ignore tiny spawn-settle collisions for first 0.85s
  private turnNumber = 1;
  private activeTeam: TeamId = 'left';
  private lastShooterIndex: Record<TeamId, number | null> = { left: null, right: null };
  private activeNeighborId = '';
  private phase: TurnPhase = 'aiming';
  private wind = 1.6;
  private windMode: WindMode = 'chaotic';
  private powerUpsMode: PowerUpsMode = 'chaotic';
  private turnOrder: TurnOrderMode = 'fixed';
  private turnTimeLimit = TURN_TIME_LIMIT;
  private suddenDeathTurn = 0;
  private suddenDeathActive = false;
  private suddenDeathLevel = 0;
  private aiDifficulty: AiDifficulty = 'normal';
  private turnTimer = TURN_TIME_LIMIT;
  private settleTimer = 0;
  private settleElapsed = 0;
  private aiThinkTimer = 0;
  private aiPlannedPull: Vec2 | null = null;
  private aiShotPlan: AiShotPlan | null = null;
  private aiPlannedWeapon: WeaponId = 'cow';
  private aiWhiffMemory: Record<TeamId, { target: Vec2 | null; count: number }> = {
    left: { target: null, count: 0 },
    right: { target: null, count: 0 },
  };
  private selectedWeapon: WeaponId = 'cow';
  private bannerText: string | null = null;
  private bannerTimer = 0;
  private aimPreview: AimPreview | null = null;
  private lastShotPull: Partial<Record<TeamId, LastShotMemory | null>> = {
    left: null,
    right: null,
  };

  private leftMapId: HouseMapId = 'treehouse';
  private rightMapId: HouseMapId = 'galleon';
  private leftProceduralSeed: string | null = null;
  private rightProceduralSeed: string | null = null;
  private leftMapSpec: HouseMapSpec = getHouseMapSpec('treehouse');
  private rightMapSpec: HouseMapSpec = getHouseMapSpec('galleon');
  private worldMode: WorldMode = 'templates';
  private activeWorldSeed: string | null = null;
  private biomeId: WorldBiomeId = 'suburban';
  private landscapeFeature: LandscapeFeatureId = 'open_meadow';
  private mirrorMode = false;
  private enabledMaps: TemplateMapId[] = [...HOUSE_MAP_ORDER];

  private ammo: Record<TeamId, Record<WeaponId, number>>;
  private initialHouseHp: Record<TeamId, number> = { left: 1, right: 1 };
  private shotsFired: Record<TeamId, number> = { left: 0, right: 0 };
  private shotsHit: Record<TeamId, number> = { left: 0, right: 0 };
  private selfDamage: Record<TeamId, number> = { left: 0, right: 0 };
  private cratesBroken: Record<TeamId, number> = { left: 0, right: 0 };
  private sniperHits: Record<TeamId, number> = { left: 0, right: 0 };
  private directHits: Record<TeamId, number> = { left: 0, right: 0 };
  private maxCollapseBlocks: Record<TeamId, number> = { left: 0, right: 0 };
  private crushKos: Record<TeamId, number> = { left: 0, right: 0 };
  private trickShots: Record<TeamId, number> = { left: 0, right: 0 };
  private trailedByTwo: Record<TeamId, boolean> = { left: false, right: false };
  private turnKoCount = 0;
  private turnBlocksBroken = 0;
  private turnDamageDealt = 0;
  private turnPropsTriggered = 0;
  private turnLiveFireSpreads = 0;
  private turnBarksEmitted = 0;
  private turnStartRivalIntegrity = 100;
  private turnComboAnnounced = false;
  private currentTurnScoredHit = false;
  private liveCombo: LiveComboState | null = null;
  private turnRecap: TurnImpactRecap | null = null;
  private volcanoErupted = false;
  private redwoodFelled = false;
  private supplyDropSpawned = false;
  private suddenDeathDropSpawned = false;
  private extraTurnCount: Record<TeamId, number> = { left: 0, right: 0 };
  private matchStats: MatchStats | null = null;
  private nextEntityUid = 1;

  private pendingEvents: SimEvent[] = [];
  private config: SimulationConfig;

  // Previous transform cache for 120Hz+ sub-frame render interpolation
  private prevPos = new Map<string, { x: number; y: number; angle: number }>();

  constructor(config: SimulationConfig = { aiTeams: { left: false, right: true } }) {
    this.config = { ...config, aiTeams: { ...config.aiTeams } };
    this.engine = Matter.Engine.create({
      gravity: { x: 0, y: GRAVITY_Y, scale: 0.001 },
      positionIterations: 18,
      velocityIterations: 10,
      enableSleeping: false,
    });
    this.world = this.engine.world;
    this.ammo = this.createInitialAmmo();
    this.setupCollisionHandler();
    this.resetWorld(config);
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.collisionStartHandler) {
      Matter.Events.off(this.engine, 'collisionStart', this.collisionStartHandler);
      this.collisionStartHandler = null;
    }
    if (this.collisionActiveHandler) {
      Matter.Events.off(this.engine, 'collisionActive', this.collisionActiveHandler);
      this.collisionActiveHandler = null;
    }
    Matter.World.clear(this.world, false);
    Matter.Engine.clear(this.engine);
    this.blocks.clear();
    this.blockIterBuf.length = 0;
    this.debris = [];
    this.joints = [];
    this.neighbors.clear();
    this.projectiles.clear();
    this.shockwaves = [];
    this.mysteryBoxes.clear();
    this.arenaGadgets = [];
    this.skySurprises = [];
    this.skyBaseY.clear();
    this.trampolineShields = [];
    this.projGadgetCooldown.clear();
    this.projJetstreamCooldown.clear();
    this.bodyLookup.clear();
    this.prevPos.clear();
    this.pendingEvents = [];
  }

  private getPendingSuperWeapon(team: TeamId): WeaponId | null {
    const q = this.pendingSuperWeaponQueue[team];
    return q.length > 0 ? q[0] : null;
  }

  private enqueueSuperWeapon(team: TeamId, wmd: WeaponId): void {
    this.pendingSuperWeaponQueue[team].push(wmd);
    if (this.ammo[team][wmd] >= 0) {
      this.ammo[team][wmd] = Math.max(this.pendingSuperWeaponQueue[team].filter((w) => w === wmd).length, this.ammo[team][wmd]);
    }
  }

  private consumePendingSuperWeapon(team: TeamId, weapon: WeaponId): void {
    const q = this.pendingSuperWeaponQueue[team];
    const idx = q.indexOf(weapon);
    if (idx !== -1) {
      q.splice(idx, 1);
    }
  }

  private getMinStructureTopY(): number {
    let minTopY = GROUND_Y - 120;
    for (const blk of this.blocks.values()) {
      const topY = blk.body.position.y - blk.h * 0.5;
      if (topY < minTopY) {
        minTopY = topY;
      }
    }
    return minTopY;
  }

  private createInitialAmmo(): Record<TeamId, Record<WeaponId, number>> {
    const make = (): Record<WeaponId, number> => {
      const rec = {} as Record<WeaponId, number>;
      for (const wid of WEAPON_ORDER) {
        rec[wid] = WEAPONS[wid].startingAmmo;
      }
      return rec;
    };
    return { left: make(), right: make() };
  }

  public resetWorld(config?: Partial<SimulationConfig>): void {
    if (this.destroyed) {
      this.destroyed = false;
      this.setupCollisionHandler();
    }
    if (config) {
      this.config = {
        ...this.config,
        ...config,
        aiTeams: config.aiTeams ? { ...config.aiTeams } : { ...this.config.aiTeams },
        leftMapOverride: config.leftMapOverride,
        rightMapOverride: config.rightMapOverride,
        landscapeFeatureOverride: config.landscapeFeatureOverride,
        neutralStructureOverride: config.neutralStructureOverride,
        forceRollingBoulders: config.forceRollingBoulders,
      };
    }

    this.mirrorMode = Boolean(this.config.mirrorMode);
    this.enabledMaps = sanitizeEnabledMaps(this.config.enabledMaps);
    this.mutators = new Set<StreetMutatorId>(this.config.mutators ?? []);
    this.windMode = this.config.windMode ?? 'chaotic';
    this.powerUpsMode = this.config.powerUpsMode ?? 'chaotic';
    this.turnOrder = this.config.turnOrder ?? 'fixed';
    this.turnTimeLimit = this.config.turnTimeLimit ?? TURN_TIME_LIMIT;
    this.suddenDeathTurn = this.mutators.has('fast_sudden_death')
      ? this.config.suddenDeathTurn && this.config.suddenDeathTurn > 0
        ? Math.min(this.config.suddenDeathTurn, 7)
        : 7
      : (this.config.suddenDeathTurn ?? 0);
    this.aiDifficulty = this.config.aiDifficulty ?? 'normal';

    const explicitSeed = normalizeWorldSeed(this.config.worldSeed);
    const configRand = explicitSeed ? createSeededRng(`world::${explicitSeed}`) : Math.random;

    const resolved = resolveMatchWorldConfig({
      worldMode: this.config.worldMode ?? 'templates',
      worldSeed: this.config.worldSeed,
      mirrorMode: this.mirrorMode,
      enabledMaps: this.enabledMaps,
      leftMapOverride: this.config.leftMapOverride,
      rightMapOverride: this.config.rightMapOverride,
      landscapeFeatureOverride: this.config.neutralStructureOverride
        ? 'open_meadow'
        : this.config.landscapeFeatureOverride,
      rand: configRand,
    });
    this.worldMode = resolved.worldMode;
    this.activeWorldSeed = resolved.worldSeed;
    this.biomeId = resolved.biomeId;
    this.landscapeFeature = this.config.neutralStructureOverride ? 'open_meadow' : resolved.landscapeFeature;
    this.leftMapId = resolved.leftMapId;
    this.rightMapId = resolved.rightMapId;
    this.leftProceduralSeed = resolved.leftProceduralSeed;
    this.rightProceduralSeed = resolved.rightProceduralSeed;
    this.leftMapSpec = getHouseMapSpec(this.leftMapId, this.leftProceduralSeed, 'left');
    this.rightMapSpec = getHouseMapSpec(this.rightMapId, this.rightProceduralSeed, 'left');

    const effectiveRngSeed = resolved.worldSeed || explicitSeed;
    const matchRng = effectiveRngSeed
      ? createSeededRng(`match::${effectiveRngSeed}`)
      : Math.random;

    Matter.World.clear(this.world, false);
    Matter.Engine.clear(this.engine);
    this.engine.enableSleeping = false;
    this.blocks.clear();
    this.blockIterBuf.length = 0;
    this.debris = [];
    this.joints = [];
    this.chandelierHooks.clear();
    this.neighbors.clear();
    this.projectiles.clear();
    this.shockwaves = [];
    this.mysteryBoxes.clear();
    this.arenaGadgets = [];
    this.skySurprises = [];
    this.skyBaseY.clear();
    this.trampolineShields = [];
    this.shieldStunTurns.clear();
    this.activeAnomaly = this.mutators.has('moon_gravity')
      ? {
          kind: 'moon_gravity',
          name: 'Moon Gravity',
          tagline: '0.58x low-G arcs!',
          accentColor: '#a855f7',
          turnsLeft: 99,
        }
      : null;
    this.lastAnomalyKind = null;
    this.pendingSuperWeaponQueue = { left: [], right: [] };
    this.overchargeTeam = { left: false, right: false };
    this.tacticalTokens = { left: 2, right: 2 };
    this.hypeMeter = { left: 0, right: 0 };
    this.lastCratePowerUp = { left: null, right: null };
    this.pendingStormX = null;
    this.aiPersonality =
      this.config.aiPersonality ??
      (this.config.aiTeams.left || this.config.aiTeams.right
        ? AI_PERSONALITY_ORDER[Math.floor(matchRng() * AI_PERSONALITY_ORDER.length)]
        : null);
    this.matchRng = matchRng;
    this.landscapeClearY = 0;
    this.neutralStructureId = null;
    this.projGadgetCooldown.clear();
    this.projJetstreamCooldown.clear();
    this.bodyLookup.clear();
    this.prevPos.clear();
    this.pendingEvents = [];
    this.structureVersion = 1;
    this.loadBearingCacheVersion = -1;
    this.lastMotionVersionTick = -100;
    this.lastLoadBearingTick = -100;
    this.teamWakeUntilTick = { left: 0, right: 0 };

    this.tick = 0;
    this.simTime = 0;
    this.settleGrace = 0.95;
    this.turnNumber = 1;
    this.activeTeam = 'left';
    this.lastShooterIndex = { left: null, right: null };
    if (this.windMode === 'off') {
      this.wind = 0;
    } else if (this.mutators.has('gale_winds')) {
      const sign = matchRng() < 0.5 ? -1 : 1;
      this.wind = Math.round(sign * (6.8 + matchRng() * 2.0) * 10) / 10;
    } else {
      this.wind =
        this.windMode === 'gentle'
          ? Math.round((matchRng() * 2 - 1) * 2.5 * 10) / 10
          : Math.round((matchRng() * 2 - 1) * 3.5 * 10) / 10;
    }
    this.turnTimer = this.turnTimeLimit;
    this.settleTimer = 0;
    this.settleElapsed = 0;
    this.suddenDeathActive = false;
    this.suddenDeathLevel = 0;
    this.aiThinkTimer = 0;
    this.aiPlannedPull = null;
    this.aiShotPlan = null;
    this.aiWhiffMemory = {
      left: { target: null, count: 0 },
      right: { target: null, count: 0 },
    };
    this.aimPreview = null;
    this.lastShotPull = { left: null, right: null };
    this.matchStats = null;
    this.shotsFired = { left: 0, right: 0 };
    this.shotsHit = { left: 0, right: 0 };
    this.selfDamage = { left: 0, right: 0 };
    this.cratesBroken = { left: 0, right: 0 };
    this.sniperHits = { left: 0, right: 0 };
    this.directHits = { left: 0, right: 0 };
    this.maxCollapseBlocks = { left: 0, right: 0 };
    this.crushKos = { left: 0, right: 0 };
    this.trickShots = { left: 0, right: 0 };
    this.trailedByTwo = { left: false, right: false };
    this.turnKoCount = 0;
    this.turnBlocksBroken = 0;
    this.turnDamageDealt = 0;
    this.turnPropsTriggered = 0;
    this.turnLiveFireSpreads = 0;
    this.turnBarksEmitted = 0;
    this.turnStartRivalIntegrity = 100;
    this.turnComboAnnounced = false;
    this.currentTurnScoredHit = false;
    this.liveCombo = null;
    this.turnRecap = null;
    this.volcanoErupted = false;
    this.redwoodFelled = false;
    this.supplyDropSpawned = false;
    this.suddenDeathDropSpawned = false;
    this.extraTurnCount = { left: 0, right: 0 };
    this.ammo = this.createInitialAmmo();

    // Ground & World side bounds
    const ground = Matter.Bodies.rectangle(WORLD_WIDTH / 2, GROUND_Y + 80, WORLD_WIDTH + 1200, 160, {
      isStatic: true,
      friction: 0.95,
      restitution: 0.12,
      collisionFilter: { category: CAT_GROUND, mask: CAT_ALL },
      label: 'ground',
    });
    Matter.Composite.add(this.world, ground);
    this.bodyLookup.set(ground.id, { kind: 'ground', id: 'ground' });

    // Spawn both houses & families (optionally with perched Giant Rolling Boulders!)
    const leftTemplateBoulder =
      this.config.forceRollingBoulders !== undefined ? this.config.forceRollingBoulders : matchRng() < 0.65;
    const rightTemplateBoulder =
      this.config.forceRollingBoulders !== undefined
        ? this.config.forceRollingBoulders
        : this.mirrorMode
          ? leftTemplateBoulder
          : matchRng() < 0.65;
    this.spawnHouse('left', LEFT_HOUSE_X, this.leftMapId, this.leftProceduralSeed, leftTemplateBoulder);
    this.spawnHouse('right', RIGHT_HOUSE_X, this.rightMapId, this.rightProceduralSeed, rightTemplateBoulder);

    // Spawn natural center-valley landscape features (mountains, canyon bridges, volcanoes, glaciers, redwoods, floating rock isles!)
    const landscapeClearY = this.spawnLandscapeFeature();

    // Spawn Destructible Neutral Center Structure (C2 non-overlap guard: ONLY on open_meadow when enabled!)
    let neutralClearY = 0;
    const isClassicPair =
      CLASSIC_PARTY_MAP_IDS.includes(this.leftMapId as TemplateMapId) &&
      CLASSIC_PARTY_MAP_IDS.includes(this.rightMapId as TemplateMapId);
    const wantsNeutralStructure =
      !this.config.ambientPreview &&
      this.powerUpsMode !== 'off' &&
      this.landscapeFeature === 'open_meadow' &&
      (Boolean(this.config.neutralStructureOverride) ||
        this.powerUpsMode === 'standard' ||
        isClassicPair);
    if (wantsNeutralStructure) {
      neutralClearY = this.spawnNeutralStructure();
    } else if (
      !this.config.ambientPreview &&
      this.powerUpsMode !== 'off' &&
      this.landscapeFeature !== 'open_meadow'
    ) {
      // Guarantee 100% Quick Match Golden Crate coverage on all 8 non-meadow landscapes!
      this.spawnLandscapeBonusCrates();
    }

    const effectiveClearY = Math.min(landscapeClearY, neutralClearY);
    this.landscapeClearY = effectiveClearY;

    // Spawn stationary Mystery Boxes, Arena Gadgets & Sky Surprises respecting powerUpsMode & mutators
    if (!this.config.ambientPreview && this.powerUpsMode !== 'off') {
      const { boxes } = generateMysteryBoxLayout(matchRng, undefined, effectiveClearY);
      for (const box of boxes) {
        this.mysteryBoxes.set(box.id, box);
      }

      if (this.mutators.has('double_crates')) {
        const midX = WORLD_WIDTH / 2;
        const extraY = Math.min(GROUND_Y - 420, GROUND_Y + effectiveClearY - 120);
        for (const [idx, dx] of ([-210, 210] as const).entries()) {
          const extraId = `mbox_mut_${idx}_${this.nextEntityUid++}`;
          this.mysteryBoxes.set(extraId, {
            id: extraId,
            x: midX + dx,
            y: extraY,
            radius: 26,
            reward: idx === 0 ? 'blast_boost' : 'extra_turn',
          });
        }
      }

      if (this.mutators.has('pinball_sky')) {
        this.arenaGadgets = generateArenaGadgets(matchRng, effectiveClearY, boxes, 'bumper_frenzy');
      } else if (this.powerUpsMode === 'chaotic') {
        this.arenaGadgets = generateArenaGadgets(matchRng, effectiveClearY, boxes);
      }

      if (this.powerUpsMode === 'chaotic') {
        const initBalloon = createSkySurprise(matchRng, `sky_${this.nextEntityUid++}`, 'balloon', effectiveClearY);
        this.skySurprises.push(initBalloon);
        this.skyBaseY.set(initBalloon.id, initBalloon.y);
      }
    }

    // Record baseline house integrity HP
    this.initialHouseHp = {
      left: this.computeTeamBlockHp('left'),
      right: this.computeTeamBlockHp('right'),
    };
    this.refreshLoadBearingClassification();

    // Select first active neighbor
    this.selectNextActiveNeighbor('left');
    this.phase = this.config.ambientPreview ? 'aiming' : this.config.aiTeams.left ? 'ai_thinking' : 'aiming';
    if (this.phase === 'ai_thinking') {
      this.prepareAiTurn();
    }
    this.bannerText = this.config.ambientPreview ? null : `${TEAM_META.left.name}'s Turn`;
    this.bannerTimer = this.config.ambientPreview ? 0 : 1.6;
    this.capturePrevTransforms();
  }

  private spawnLandscapeBonusCrates(): void {
    const landBlocks = Array.from(this.blocks.values())
      .filter((b) => b.isLandscape)
      .map((b) => ({
        x: b.body.position.x,
        y: b.body.position.y,
        w: b.w,
        h: b.h,
        isLandscape: true,
      }));
    const spots = getLandscapeBonusCrateSpots(this.landscapeFeature, landBlocks);
    const crateMat = MATERIAL_PROPS.prop;
    const crateHp = getBlockInitialHp('prop', 'bonus_crate', false);
    for (const spot of spots) {
      const id = `blk_land_crate_${this.nextEntityUid++}`;
      const body = Matter.Bodies.rectangle(spot.x, spot.y, 34, 34, {
        density: crateMat.density,
        friction: 0.96,
        frictionStatic: 1.0,
        restitution: 0.05,
        frictionAir: 0.015,
        chamfer: { radius: 2 },
        collisionFilter: { category: CAT_GROUND, mask: CAT_ALL },
        label: id,
      });
      Matter.Composite.add(this.world, body);
      this.blocks.set(id, {
        id,
        team: 'left',
        material: 'prop',
        propKind: 'bonus_crate',
        isLandscape: true,
        isNeutral: true,
        w: 34,
        h: 34,
        hp: crateHp,
        maxHp: crateHp,
        hitFlash: 0,
        fractureDepth: 0,
        stress: 0,
        fatigue: 0,
        restX: spot.x,
        restY: spot.y,
        body,
      });
      this.bodyLookup.set(body.id, { kind: 'block', id });
    }
  }

  private spawnLandscapeFeature(): number {
    const { blocks: rawBlocks, minClearY } = buildLandscapeFeatureBlocks(this.landscapeFeature, this.biomeId);
    if (rawBlocks.length === 0) return 0;
    const centerX = WORLD_WIDTH / 2;
    const blocks =
      this.config.forceRollingBoulders === false
        ? rawBlocks.filter((b) => b.propKind !== 'rolling_boulder')
        : rawBlocks;
    const spawnedStatic: BlockEntity[] = [];
    const spawnedDynamic: BlockEntity[] = [];

    for (const bp of blocks) {
      const mat = MATERIAL_PROPS[bp.material];
      const propOvr = bp.propKind ? PROP_OVERRIDES[bp.propKind] : undefined;
      const id = `blk_land_${this.nextEntityUid++}`;
      const isRollingBoulder = bp.propKind === 'rolling_boulder';
      const isStaticTerrain = bp.isStatic === true;
      const body = isRollingBoulder
        ? Matter.Bodies.circle(centerX + bp.x, GROUND_Y + bp.y, bp.w * 0.5, {
            density: 0.0036,
            friction: 0.9,
            frictionStatic: 1.0,
            restitution: 0.16,
            frictionAir: 0.012,
            collisionFilter: { category: CAT_GROUND, mask: CAT_ALL },
            label: id,
          })
        : Matter.Bodies.rectangle(centerX + bp.x, GROUND_Y + bp.y, bp.w, bp.h, {
            isStatic: isStaticTerrain,
            density: propOvr?.density ?? mat.density,
            friction: isStaticTerrain ? 1.0 : (propOvr?.friction ?? mat.friction),
            frictionStatic: 1.0,
            restitution: isStaticTerrain ? 0.1 : (propOvr?.restitution ?? mat.restitution),
            frictionAir: 0.01,
            angle: bp.angle ?? 0,
            chamfer: { radius: isStaticTerrain ? 6 : 2 },
            collisionFilter: { category: CAT_GROUND, mask: CAT_ALL },
            label: id,
          });
      Matter.Composite.add(this.world, body);
      const blockHp = getBlockInitialHp(bp.material, bp.propKind, isStaticTerrain);
      const entity: BlockEntity = {
        id,
        team: 'left',
        material: bp.material,
        style: bp.style,
        propKind: bp.propKind,
        isStatic: isStaticTerrain ? true : undefined,
        isLandscape: true,
        isNeutral: true,
        w: bp.w,
        h: bp.h,
        hp: blockHp,
        maxHp: blockHp,
        hitFlash: 0,
        fractureDepth: 0,
        stress: 0,
        fatigue: 0,
        restX: centerX + bp.x,
        restY: GROUND_Y + bp.y,
        boulderActive: isRollingBoulder ? false : undefined,
        boulderRestX: isRollingBoulder ? centerX + bp.x : undefined,
        boulderRestY: isRollingBoulder ? GROUND_Y + bp.y : undefined,
        boulderPreVx: isRollingBoulder ? 0 : undefined,
        boulderPreVy: isRollingBoulder ? 0 : undefined,
        boulderPreOmega: isRollingBoulder ? 0 : undefined,
        boulderCrushCooldown: isRollingBoulder ? 0 : undefined,
        body,
      };
      this.blocks.set(id, entity);
      this.bodyLookup.set(body.id, { kind: 'block', id });
      if (isStaticTerrain) {
        spawnedStatic.push(entity);
      } else if (!isRollingBoulder && bp.propKind === undefined) {
        spawnedDynamic.push(entity);
      }
    }

    // Anchor dynamic natural terrain pieces cleanly onto static rock bases using tuned masonry stiffness!
    for (const dyn of spawnedDynamic) {
      const bottomY = dyn.body.position.y + dyn.h * 0.5;
      for (const st of spawnedStatic) {
        const topY = st.body.position.y - st.h * 0.5;
        const stL = st.body.position.x - st.w * 0.5 - 8;
        const stR = st.body.position.x + st.w * 0.5 + 8;
        if (Math.abs(bottomY - topY) <= 5 && dyn.body.position.x >= stL && dyn.body.position.x <= stR) {
          this.joints.push({
            id: `jnt_land_${dyn.id}`,
            blockAId: dyn.id,
            blockBId: '__ground__',
            localA: { x: 0, y: dyn.h * 0.5 },
            localB: { x: dyn.body.position.x, y: topY },
            restAngleDiff: 0,
            maxStretch: 13.0,
            maxAngle: 0.36,
            stiffness: 0.0011,
            angularStiffness: 0.068,
          });
          break;
        }
      }
    }
    return minClearY;
  }

  private spawnNeutralStructure(): number {
    const spec = pickNeutralStructure(this.matchRng, this.config.neutralStructureOverride);
    this.neutralStructureId = spec.id;
    const centerX = WORLD_WIDTH / 2;
    const spawnedStructural: BlockEntity[] = [];

    for (const bp of spec.blocks) {
      const mat = MATERIAL_PROPS[bp.material];
      const propOvr = bp.propKind ? PROP_OVERRIDES[bp.propKind] : undefined;
      const id = `blk_neut_${this.nextEntityUid++}`;
      const isStaticPlatform = bp.isStatic === true;
      const isGroundAnchor =
        !isStaticPlatform &&
        bp.y + bp.h * 0.5 >= -14 &&
        bp.propKind === undefined &&
        isStructuralMaterial(bp.material);
      const body = Matter.Bodies.rectangle(centerX + bp.x, GROUND_Y + bp.y, bp.w, bp.h, {
        isStatic: isStaticPlatform,
        density: propOvr?.density ?? mat.density,
        friction: isGroundAnchor || isStaticPlatform ? 1.0 : (propOvr?.friction ?? mat.friction),
        frictionStatic: 1.0,
        restitution: isStaticPlatform ? 0.08 : (propOvr?.restitution ?? mat.restitution),
        frictionAir: 0.01,
        angle: bp.angle ?? 0,
        chamfer: { radius: 2 },
        collisionFilter: { category: CAT_GROUND, mask: CAT_ALL },
        label: id,
      });
      Matter.Composite.add(this.world, body);
      const blockHp = getBlockInitialHp(bp.material, bp.propKind, isStaticPlatform);
      const entity: BlockEntity = {
        id,
        team: 'left',
        material: bp.material,
        style: bp.style,
        propKind: bp.propKind,
        isStatic: isStaticPlatform ? true : undefined,
        isNeutral: true,
        w: bp.w,
        h: bp.h,
        hp: blockHp,
        maxHp: blockHp,
        hitFlash: 0,
        fractureDepth: 0,
        stress: 0,
        fatigue: 0,
        restX: centerX + bp.x,
        restY: GROUND_Y + bp.y,
        body,
      };
      this.blocks.set(id, entity);
      this.bodyLookup.set(body.id, { kind: 'block', id });
      if (!isStaticPlatform && isStructuralMaterial(bp.material)) {
        spawnedStructural.push(entity);
      }
    }

    // Anchor ground-level columns & weld structural seams for rock-solid idle stability!
    for (const blk of spawnedStructural) {
      const bottomY = blk.body.position.y + blk.h * 0.5;
      if (Math.abs(bottomY - GROUND_Y) <= 5) {
        const isMasonry = blk.material === 'brick' || blk.material === 'steel';
        const anchorWorldX = blk.body.position.x;
        this.joints.push({
          id: `jnt_${this.nextEntityUid++}`,
          blockAId: blk.id,
          blockBId: '__ground__',
          localA: this.worldToBodyLocal(blk.body, anchorWorldX, GROUND_Y),
          localB: { x: anchorWorldX, y: GROUND_Y },
          restAngleDiff: this.normalizeAngle(-blk.body.angle),
          maxStretch: isMasonry ? 13.0 : 10.5,
          maxAngle: isMasonry ? 0.36 : 0.42,
          stiffness: isMasonry ? 0.0011 : 0.00088,
          angularStiffness: isMasonry ? 0.068 : 0.054,
        });
      }
    }
    for (let i = 0; i < spawnedStructural.length; i++) {
      const a = spawnedStructural[i];
      for (let j = i + 1; j < spawnedStructural.length; j++) {
        const b = spawnedStructural[j];
        const maxReach = (a.w + a.h + b.w + b.h) * 0.52;
        if (
          Math.abs(a.body.position.x - b.body.position.x) > maxReach ||
          Math.abs(a.body.position.y - b.body.position.y) > maxReach
        ) {
          continue;
        }
        const ptA = closestPointOnOBB(b.body.position, a.body.position, a.w, a.h, a.body.angle);
        const ptB = closestPointOnOBB(ptA, b.body.position, b.w, b.h, b.body.angle);
        const ptA2 = closestPointOnOBB(ptB, a.body.position, a.w, a.h, a.body.angle);
        if (Math.hypot(ptB.x - ptA2.x, ptB.y - ptA2.y) <= 3.5) {
          const seamX = (ptA2.x + ptB.x) * 0.5;
          const seamY = (ptA2.y + ptB.y) * 0.5;
          const isMasonry =
            a.material === 'brick' || b.material === 'brick' || a.material === 'steel' || b.material === 'steel';
          const isRoof = a.material === 'roof' || b.material === 'roof';
          this.joints.push({
            id: `jnt_${this.nextEntityUid++}`,
            blockAId: a.id,
            blockBId: b.id,
            localA: this.worldToBodyLocal(a.body, seamX, seamY),
            localB: this.worldToBodyLocal(b.body, seamX, seamY),
            restAngleDiff: this.normalizeAngle(b.body.angle - a.body.angle),
            maxStretch: isMasonry ? 9.6 : isRoof ? 8.0 : 7.2,
            maxAngle: isMasonry ? 0.3 : isRoof ? 0.35 : 0.38,
            stiffness: isMasonry ? 0.00068 : 0.00052,
            angularStiffness: isMasonry ? 0.048 : 0.036,
          });
        }
      }
    }

    return spec.minClearY;
  }

  private spawnHouse(
    team: TeamId,
    houseX: number,
    mapId: HouseMapId,
    proceduralSeed: string | null = null,
    includeTemplateBoulder = false
  ): void {
    const houseCategory = team === 'left' ? CAT_LEFT_HOUSE : CAT_RIGHT_HOUSE;
    const rawBlocks = getHouseBlueprint(team, mapId, proceduralSeed, includeTemplateBoulder);
    const blocks =
      this.config.forceRollingBoulders === false
        ? rawBlocks.filter((b) => b.propKind !== 'rolling_boulder')
        : rawBlocks;
    const spawnedStructural: BlockEntity[] = [];
    const spawnedStaticPlatforms: BlockEntity[] = [];

    for (const bp of blocks) {
      let material = bp.material;
      let propKind = bp.propKind;
      let glassFacadeAnchor = false;
      // Mutator: Glass Facades swaps street-facing outer non-steel wood/brick wall columns into glass!
      if (
        this.mutators.has('glass_facades') &&
        !bp.isStatic &&
        propKind === undefined &&
        (material === 'wood' || material === 'brick') &&
        bp.h > bp.w &&
        (team === 'left' ? bp.x > 60 : bp.x < -60)
      ) {
        material = 'glass';
        glassFacadeAnchor = true;
      }
      // Mutator: Explosive Rooms converts passive bookshelves/plants into TNT or Gas Grills!
      if (
        this.mutators.has('explosive_rooms') &&
        (propKind === 'bookshelf' || propKind === 'plant')
      ) {
        propKind = this.matchRng() < 0.55 ? 'tnt' : 'gas_grill';
      }

      const mat = MATERIAL_PROPS[material];
      const propOvr = propKind ? PROP_OVERRIDES[propKind] : undefined;
      const id = `blk_${team}_${this.nextEntityUid++}`;
      const isRollingBoulder = propKind === 'rolling_boulder';
      const isStaticPlatform = bp.isStatic === true;
      const isGroundAnchor =
        !isStaticPlatform &&
        bp.y + bp.h * 0.5 >= -14 &&
        propKind === undefined &&
        (isStructuralMaterial(material) || glassFacadeAnchor);
      const body = isRollingBoulder
        ? Matter.Bodies.circle(houseX + bp.x, GROUND_Y + bp.y, bp.w * 0.5, {
            density: 0.0036,
            friction: 0.9,
            frictionStatic: 1.0,
            restitution: 0.16,
            frictionAir: 0.012,
            collisionFilter: { category: houseCategory, mask: CAT_ALL },
            label: id,
          })
        : Matter.Bodies.rectangle(houseX + bp.x, GROUND_Y + bp.y, bp.w, bp.h, {
            isStatic: isStaticPlatform,
            density: propOvr?.density ?? mat.density,
            friction: isGroundAnchor || isStaticPlatform ? 1.0 : (propOvr?.friction ?? mat.friction),
            frictionStatic: 1.0,
            restitution: isStaticPlatform ? 0.08 : (propOvr?.restitution ?? mat.restitution),
            frictionAir: 0.01,
            angle: bp.angle ?? 0,
            chamfer: { radius: isStaticPlatform ? 6 : 2 },
            collisionFilter: { category: houseCategory, mask: CAT_ALL },
            label: id,
          });
      Matter.Composite.add(this.world, body);
      const blockHp = getBlockInitialHp(material, propKind, isStaticPlatform);
      const entity: BlockEntity = {
        id,
        team,
        material,
        style: bp.style,
        propKind,
        isStatic: isStaticPlatform ? true : undefined,
        w: bp.w,
        h: bp.h,
        hp: blockHp,
        maxHp: blockHp,
        hitFlash: 0,
        fractureDepth: 0,
        stress: 0,
        fatigue: 0,
        restX: houseX + bp.x,
        restY: GROUND_Y + bp.y,
        boulderActive: isRollingBoulder ? false : undefined,
        boulderRestX: isRollingBoulder ? houseX + bp.x : undefined,
        boulderRestY: isRollingBoulder ? GROUND_Y + bp.y : undefined,
        boulderPreVx: isRollingBoulder ? 0 : undefined,
        boulderPreVy: isRollingBoulder ? 0 : undefined,
        boulderPreOmega: isRollingBoulder ? 0 : undefined,
        boulderCrushCooldown: isRollingBoulder ? 0 : undefined,
        glassFacadeAnchor: glassFacadeAnchor || undefined,
        body,
      };
      this.blocks.set(id, entity);
      this.bodyLookup.set(body.id, { kind: 'block', id });
      if (isStaticPlatform) {
        spawnedStaticPlatforms.push(entity);
      } else if (isStructuralMaterial(material) || glassFacadeAnchor) {
        spawnedStructural.push(entity);
      }
    }

    // Attach fragile ceiling-hook constraints for ceiling-hung chandeliers (0px idle drop; snaps & shatters when ceiling breaks!)
    const houseBlocks = Array.from(this.blocks.values()).filter((b) => b.team === team);
    for (const ch of houseBlocks) {
      if (ch.propKind !== 'chandelier') continue;
      const chTopY = ch.body.position.y - ch.h * 0.5;
      let bestCeil: BlockEntity | null = null;
      let bestGap = 10;
      for (const sup of houseBlocks) {
        if (sup.id === ch.id || sup.propKind !== undefined) continue;
        if (!sup.isStatic && !isStructuralMaterial(sup.material)) continue;
        const supBottomY = sup.body.position.y + sup.h * 0.5;
        const gap = Math.abs(chTopY - supBottomY);
        const horizOverlap =
          Math.min(ch.body.position.x + ch.w * 0.5, sup.body.position.x + sup.w * 0.5) -
          Math.max(ch.body.position.x - ch.w * 0.5, sup.body.position.x - sup.w * 0.5);
        if (gap <= bestGap && horizOverlap >= 8 && sup.body.position.y < ch.body.position.y) {
          bestGap = gap;
          bestCeil = sup;
        }
      }
      if (bestCeil) {
        const localOffset = this.worldToBodyLocal(
          bestCeil.body,
          ch.body.position.x,
          ch.body.position.y
        );
        const restRelAngle = this.normalizeAngle(ch.body.angle - bestCeil.body.angle);
        // Zero-torque kinematic ceiling mount: static + projectile-only mask while mounted so it never props up or tilts its own ceiling slab!
        Matter.Body.setStatic(ch.body, true);
        ch.body.collisionFilter.mask = CAT_PROJECTILE;
        this.chandelierHooks.set(ch.id, {
          ceilingBlockId: bestCeil.id,
          chandelierId: ch.id,
          localOffset,
          restRelAngle,
        });
      }
    }

    // Anchor ground-floor & sky-platform structural base columns into their static foundation so explosions don't skate houses sideways!
    for (const blk of spawnedStructural) {
      const bottomY = blk.body.position.y + blk.h * 0.5;
      let anchorSurfaceY: number | null = null;
      if (Math.abs(bottomY - GROUND_Y) <= 5) {
        anchorSurfaceY = GROUND_Y;
      } else if (spawnedStaticPlatforms.length > 0) {
        for (const plat of spawnedStaticPlatforms) {
          const platTopY = plat.body.position.y - plat.h * 0.5;
          const platL = plat.body.position.x - plat.w * 0.5 - 6;
          const platR = plat.body.position.x + plat.w * 0.5 + 6;
          if (
            Math.abs(bottomY - platTopY) <= 5 &&
            blk.body.position.x >= platL &&
            blk.body.position.x <= platR
          ) {
            anchorSurfaceY = platTopY;
            break;
          }
        }
      }
      if (anchorSurfaceY !== null) {
        const isGlassFrame = Boolean(blk.glassFacadeAnchor);
        const isMasonry = !isGlassFrame && (blk.material === 'brick' || blk.material === 'steel');
        const anchorWorldX = blk.body.position.x;
        const anchorWorldY = anchorSurfaceY;
        this.joints.push({
          id: `jnt_${this.nextEntityUid++}`,
          blockAId: blk.id,
          blockBId: '__ground__',
          localA: this.worldToBodyLocal(blk.body, anchorWorldX, anchorWorldY),
          localB: { x: anchorWorldX, y: anchorWorldY },
          restAngleDiff: this.normalizeAngle(-blk.body.angle),
          maxStretch: isGlassFrame ? 6.5 : blk.material === 'steel' ? 16.0 : isMasonry ? 13.0 : 10.5,
          maxAngle: isGlassFrame ? 0.28 : isMasonry ? 0.36 : 0.42,
          stiffness: isGlassFrame ? 0.00058 : blk.material === 'steel' ? 0.0013 : isMasonry ? 0.0011 : 0.00088,
          angularStiffness: isGlassFrame ? 0.038 : blk.material === 'steel' ? 0.08 : isMasonry ? 0.068 : 0.054,
        });
      }
    }

    // Build tension + rotational bending mortar & nail seam joints between touching structural blocks
    for (let i = 0; i < spawnedStructural.length; i++) {
      const a = spawnedStructural[i];
      for (let j = i + 1; j < spawnedStructural.length; j++) {
        const b = spawnedStructural[j];
        const maxReach = (a.w + a.h + b.w + b.h) * 0.52;
        if (
          Math.abs(a.body.position.x - b.body.position.x) > maxReach ||
          Math.abs(a.body.position.y - b.body.position.y) > maxReach
        ) {
          continue;
        }
        const ptA = closestPointOnOBB(b.body.position, a.body.position, a.w, a.h, a.body.angle);
        const ptB = closestPointOnOBB(ptA, b.body.position, b.w, b.h, b.body.angle);
        const ptA2 = closestPointOnOBB(ptB, a.body.position, a.w, a.h, a.body.angle);
        const gap = Math.hypot(ptB.x - ptA2.x, ptB.y - ptA2.y);
        if (gap <= 3.5) {
          const seamX = (ptA2.x + ptB.x) * 0.5;
          const seamY = (ptA2.y + ptB.y) * 0.5;
          const isGlassFrame = Boolean(a.glassFacadeAnchor || b.glassFacadeAnchor);
          const isSteel = !isGlassFrame && (a.material === 'steel' || b.material === 'steel');
          const isMasonry = !isGlassFrame && (a.material === 'brick' || b.material === 'brick' || isSteel);
          const isRoof = !isGlassFrame && (a.material === 'roof' || b.material === 'roof');
          const isButtSlab = isHorizontalButtSlabSeam(
            { x: a.body.position.x, y: a.body.position.y, w: a.w, h: a.h },
            { x: b.body.position.x, y: b.body.position.y, w: b.w, h: b.h }
          );
          this.joints.push({
            id: `jnt_${this.nextEntityUid++}`,
            blockAId: a.id,
            blockBId: b.id,
            localA: this.worldToBodyLocal(a.body, seamX, seamY),
            localB: this.worldToBodyLocal(b.body, seamX, seamY),
            restAngleDiff: this.normalizeAngle(b.body.angle - a.body.angle),
            maxStretch: isGlassFrame ? 6.0 : isSteel ? 12.5 : isMasonry ? 9.6 : isRoof ? 8.0 : 7.2,
            maxAngle: isGlassFrame ? 0.28 : isMasonry ? 0.3 : isRoof ? 0.35 : 0.38,
            stiffness: isGlassFrame ? 0.00048 : isSteel ? 0.00086 : isMasonry ? 0.00068 : 0.00052,
            angularStiffness: isGlassFrame ? 0.032 : isSteel ? 0.062 : isMasonry ? 0.048 : 0.036,
            isButtSlab,
          });
        }
      }
    }

    const teamSize = team === 'left' ? (this.config.teamSizeLeft ?? 6) : (this.config.teamSizeRight ?? 6);
    const neighborBps = getNeighborBlueprints(team, mapId, proceduralSeed, {
      teamSize,
      bonusWeapons: Boolean(this.config.bonusWeapons),
      magnetBombEnabled: Boolean(this.config.magnetBombEnabled),
      squadPreset: this.config.squadPreset,
      seedRng: this.matchRng,
    });
    const neighborMaxHp = NEIGHBOR_MAX_HP;
    neighborBps.forEach((nbp, idx) => {
      const id = `nbr_${team}_${idx}`;
      const bodyScale = nbp.bodyScale ?? 1;
      const passiveId = getNeighborPassiveId(nbp.hatStyle, nbp.signatureWeapon);
      const body = Matter.Bodies.circle(houseX + nbp.x, GROUND_Y + nbp.y, 21, {
        density: 0.0024 * bodyScale,
        friction: 0.85,
        frictionStatic: 0.95,
        restitution: 0.12,
        frictionAir: 0.015,
        inertia: Infinity, // Upright collider with spring-pendulum visual/ragdoll balance!
        collisionFilter: { category: houseCategory, mask: CAT_ALL },
        label: id,
      });
      Matter.Composite.add(this.world, body);
      this.neighbors.set(id, {
        id,
        team,
        index: idx,
        name: nbp.name,
        signatureWeapon: nbp.signatureWeapon,
        passiveId,
        shirtColor: nbp.shirtColor,
        hairColor: nbp.hairColor,
        skinColor: nbp.skinColor,
        hatStyle: nbp.hatStyle,
        bodyScale,
        hp: neighborMaxHp,
        maxHp: neighborMaxHp,
        shieldHp: passiveId === 'shield_tech' ? 15 : 0,
        cooldownTurns: 0,
        bracedTurns: 0,
        lastStandActive: false,
        alive: true,
        corpseRemoved: false,
        koTimer: 0,
        hitFlash: 0,
        impactDmgCooldown: 0,
        pinCrushCooldown: 0,
        tiltAngle: 0,
        tiltVel: 0,
        squash: 0,
        squashVel: 0,
        preStepVx: 0,
        preStepVy: 0,
        body,
      });
      this.bodyLookup.set(body.id, { kind: 'neighbor', id });
    });
  }

  private wakeBody(body: Matter.Body): void {
    if (body.isStatic) return;
    (body as Matter.Body & { sleepCounter?: number }).sleepCounter = 0;
    if (body.isSleeping) {
      Matter.Sleeping.set(body, false);
    }
  }

  private wakeTeamBlocks(team: TeamId, durationTicks = 240): void {
    this.teamWakeUntilTick[team] = Math.max(this.teamWakeUntilTick[team], this.tick + durationTicks);
    if (!this.engine.enableSleeping) return;
    for (const blk of this.blocks.values()) {
      if (blk.team === team && !blk.isStatic) {
        this.wakeBody(blk.body);
      }
    }
    for (const nbr of this.neighbors.values()) {
      if (nbr.team === team && nbr.alive) {
        this.wakeBody(nbr.body);
      }
    }
    for (let i = 0; i < this.debris.length; i++) {
      const deb = this.debris[i];
      if (deb.team === team) {
        this.wakeBody(deb.body);
      }
    }
  }

  private wakeBodiesInRadius(origin: Vec2, radius: number, includeColumnAbove = true): void {
    for (const blk of this.blocks.values()) {
      if (blk.isStatic) continue;
      const dx = Math.abs(blk.body.position.x - origin.x);
      const halfSpan = radius + (blk.w + blk.h) * 0.5;
      if (dx > halfSpan) continue;
      const dy = blk.body.position.y - origin.y;
      if ((includeColumnAbove && dy <= halfSpan) || Math.abs(dy) <= halfSpan) {
        this.wakeBody(blk.body);
      }
    }
    if (!this.engine.enableSleeping) return;
    for (const nbr of this.neighbors.values()) {
      if (!nbr.alive) continue;
      const dx = Math.abs(nbr.body.position.x - origin.x);
      if (dx > radius + 48) continue;
      const dy = nbr.body.position.y - origin.y;
      if ((includeColumnAbove && dy <= radius + 48) || Math.abs(dy) <= radius + 48) {
        this.wakeBody(nbr.body);
      }
    }
    for (let i = 0; i < this.debris.length; i++) {
      const deb = this.debris[i];
      if (
        Math.abs(deb.body.position.x - origin.x) <= radius + 40 &&
        Math.abs(deb.body.position.y - origin.y) <= radius + 40
      ) {
        this.wakeBody(deb.body);
      }
    }
  }

  private wakeAllDynamic(durationTicks = 240): void {
    this.teamWakeUntilTick.left = Math.max(this.teamWakeUntilTick.left, this.tick + durationTicks);
    this.teamWakeUntilTick.right = Math.max(this.teamWakeUntilTick.right, this.tick + durationTicks);
    if (!this.engine.enableSleeping) return;
    for (const blk of this.blocks.values()) {
      if (!blk.isStatic) {
        this.wakeBody(blk.body);
      }
    }
    for (const nbr of this.neighbors.values()) {
      if (nbr.alive) {
        this.wakeBody(nbr.body);
      }
    }
    for (let i = 0; i < this.debris.length; i++) {
      this.wakeBody(this.debris[i].body);
    }
  }

  private calibrateRestingEquilibrium(dampMicroMotion: boolean): void {
    for (const jnt of this.joints) {
      const a = this.blocks.get(jnt.blockAId);
      if (!a) continue;
      if (jnt.blockBId === '__ground__') {
        const wa = this.bodyLocalToWorld(a.body, jnt.localA);
        jnt.localB = { x: wa.x, y: wa.y };
        jnt.restAngleDiff = this.normalizeAngle(-a.body.angle);
        continue;
      }
      const b = this.blocks.get(jnt.blockBId);
      if (!b) continue;
      const wa = this.bodyLocalToWorld(a.body, jnt.localA);
      const wb = this.bodyLocalToWorld(b.body, jnt.localB);
      const mx = (wa.x + wb.x) * 0.5;
      const my = (wa.y + wb.y) * 0.5;
      jnt.localA = this.worldToBodyLocal(a.body, mx, my);
      jnt.localB = this.worldToBodyLocal(b.body, mx, my);
      jnt.restAngleDiff = this.normalizeAngle(b.body.angle - a.body.angle);
    }
    for (const blk of this.blocks.values()) {
      blk.restX = blk.body.position.x;
      blk.restY = blk.body.position.y;
      blk.stress = 0;
      blk.fatigue = 0;
      if (blk.propKind === 'rolling_boulder' && !blk.boulderActive) {
        blk.boulderRestX = blk.body.position.x;
        blk.boulderRestY = blk.body.position.y;
        Matter.Body.setVelocity(blk.body, { x: 0, y: 0 });
        Matter.Body.setAngularVelocity(blk.body, 0);
      } else if (dampMicroMotion && !blk.isStatic) {
        const v = blk.body.velocity;
        if (Math.hypot(v.x, v.y) < 1.2) {
          Matter.Body.setVelocity(blk.body, { x: v.x * 0.15, y: v.y * 0.15 });
          Matter.Body.setAngularVelocity(blk.body, blk.body.angularVelocity * 0.15);
        }
      }
    }
    if (this.chandelierHooks.size > 0) {
      for (const [chId, hook] of this.chandelierHooks.entries()) {
        const ch = this.blocks.get(chId);
        const ceil = this.blocks.get(hook.ceilingBlockId);
        if (!ch || !ceil) continue;
        hook.localOffset = this.worldToBodyLocal(ceil.body, ch.body.position.x, ch.body.position.y);
        hook.restRelAngle = this.normalizeAngle(ch.body.angle - ceil.body.angle);
      }
    }
    if (dampMicroMotion) {
      for (const nbr of this.neighbors.values()) {
        if (!nbr.alive) continue;
        const v = nbr.body.velocity;
        if (Math.hypot(v.x, v.y) < 1.2) {
          Matter.Body.setVelocity(nbr.body, { x: v.x * 0.15, y: v.y * 0.15 });
        }
      }
    }
  }

  private refreshLoadBearingClassification(): void {
    if (this.loadBearingCacheVersion === this.structureVersion) return;
    this.loadBearingCacheVersion = this.structureVersion;
    this.lastLoadBearingTick = this.tick;
    const input: Array<{
      id: string;
      team: TeamId;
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
    }> = [];
    for (const b of this.blocks.values()) {
      input.push({
        id: b.id,
        team: b.team,
        x: b.body.position.x,
        y: b.body.position.y,
        w: b.w,
        h: b.h,
        material: b.material,
        propKind: b.propKind,
        hp: b.hp,
        maxHp: b.maxHp,
        isStatic: b.isStatic,
        isLandscape: b.isLandscape,
      });
    }
    const classified = classifyLoadBearingBlocks(input);
    for (const blk of this.blocks.values()) {
      const status = classified.get(blk.id);
      blk.loadBearing = status?.loadBearing ?? false;
      blk.criticalWeak = status?.criticalWeak ?? false;
    }
  }

  private releaseChandelierHook(chandelierId: string): void {
    const hook = this.chandelierHooks.get(chandelierId);
    if (!hook) return;
    this.chandelierHooks.delete(chandelierId);
    const ch = this.blocks.get(chandelierId);
    if (ch) {
      ch.body.collisionFilter.mask = CAT_ALL;
      if (ch.body.isStatic) {
        Matter.Body.setStatic(ch.body, false);
        this.wakeBody(ch.body);
        Matter.Body.setVelocity(ch.body, { x: 0, y: 1.5 });
      }
      ch.chandelierDropped = true;
    }
  }

  private addHype(team: TeamId, amount: number, origin?: Vec2): void {
    if (this.config.ambientPreview || this.powerUpsMode === 'off' || amount <= 0) return;
    const prev = this.hypeMeter[team];
    const next = Math.min(100, prev + Math.round(amount));
    this.hypeMeter[team] = next;
    if (prev < 100 && next >= 100) {
      this.hypeMeter[team] = 0;
      const wmdPool: WeaponId[] = ['banana', 'holy', 'donkey'];
      const chosenWmd = wmdPool[Math.floor(this.matchRng() * wmdPool.length) % wmdPool.length];
      this.enqueueSuperWeapon(team, chosenWmd);
      if (this.ammo[team][chosenWmd] >= 0) {
        this.ammo[team][chosenWmd] = Math.max(1, this.ammo[team][chosenWmd]);
      }
      const hx = origin?.x ?? (team === 'left' ? LEFT_HOUSE_X : RIGHT_HOUSE_X);
      const hy = origin?.y ?? GROUND_Y - 320;
      this.pushEvent({
        type: 'hype_ready',
        x: hx,
        y: hy,
        team,
        weapon: chosenWmd,
        intensity: 1.4,
        text: `HYPE 100%! ${WEAPONS[chosenWmd].name.toUpperCase()} ARMED!`,
        color: '#facc15',
      });
    }
  }

  private emitSpeechBark(neighborId: string, text: string, color = '#ffffff'): void {
    if (this.config.ambientPreview || this.turnBarksEmitted >= 2) return;
    const nbr = this.neighbors.get(neighborId);
    if (!nbr || !nbr.alive) return;
    this.turnBarksEmitted += 1;
    this.pushEvent({
      type: 'speech_bark',
      x: nbr.body.position.x,
      y: nbr.body.position.y - 38,
      neighborId: nbr.id,
      team: nbr.team,
      text,
      color,
    });
  }

  private igniteBlock(blk: BlockEntity, sourcePt?: Vec2, allowLiveSpread = true): void {
    if (blk.isStatic || blk.burning || !this.blocks.has(blk.id)) return;
    if (!isFlammableMaterial(blk.material) && !isFlammableProp(blk.propKind)) return;
    blk.burning = true;
    // Primary ignitions burn for 2 turn ticks and can spread 1 hop; secondary spread smolders for 1 tick then dies out naturally!
    blk.burnTurnsLeft = allowLiveSpread ? FIRE_TURN_BURN_TICKS : 1;
    blk.burnLiveTimer = allowLiveSpread ? FIRE_LIVE_DURATION_SEC : 0;
    blk.burnCanSpread = allowLiveSpread;
    this.pushEvent({
      type: sourcePt ? 'fire_spread' : 'fire_ignite',
      x: blk.body.position.x,
      y: blk.body.position.y,
      fromX: sourcePt?.x,
      fromY: sourcePt?.y,
      intensity: 0.9,
      color: '#fb923c',
    });
  }

  private triggerSteelElectricGrid(origin: Vec2, triggerRadius = 95): void {
    const steelBlocks = Array.from(this.blocks.values())
      .filter((b) => b.material === 'steel')
      .map((b) => ({
        id: b.id,
        x: b.body.position.x,
        y: b.body.position.y,
        w: b.w,
        h: b.h,
        material: b.material,
        isStatic: b.isStatic,
      }));
    if (steelBlocks.length === 0) return;

    const result = propagateElectricGrid(origin, triggerRadius, steelBlocks, this.joints, 6);
    if (result.shockedSteelIds.length === 0) return;

    for (const arc of result.arcs) {
      this.pushEvent({
        type: 'steel_conduct',
        fromX: arc.from.x,
        fromY: arc.from.y,
        x: arc.to.x,
        y: arc.to.y,
        intensity: 1.15,
        text: arc === result.arcs[0] ? 'HIGH VOLTAGE!' : undefined,
        color: '#38bdf8',
      });
    }

    const shockedSet = new Set(result.shockedSteelIds);
    const shockedNeighbors = new Set<string>();
    const ignitedExplosives = new Set<string>();

    for (const steelId of result.shockedSteelIds) {
      const sBlk = this.blocks.get(steelId);
      if (!sBlk) continue;
      sBlk.electrifiedTimer = 0.85;

      // Shock any alive neighbor touching or standing on an electrified steel girder (18 dmg)
      for (const nbr of this.neighbors.values()) {
        if (!nbr.alive || shockedNeighbors.has(nbr.id)) continue;
        const cp = closestPointOnOBB(nbr.body.position, sBlk.body.position, sBlk.w, sBlk.h, sBlk.body.angle);
        if (Math.hypot(nbr.body.position.x - cp.x, nbr.body.position.y - cp.y) <= 34) {
          shockedNeighbors.add(nbr.id);
          this.pushEvent({
            type: 'steel_conduct',
            fromX: cp.x,
            fromY: cp.y,
            x: nbr.body.position.x,
            y: nbr.body.position.y - 8,
            intensity: 1.1,
            color: '#38bdf8',
          });
          this.damageNeighbor(nbr.id, 18, 'SHOCKED!');
        }
      }

      // Ignite adjacent explosive props touching electrified steel!
      for (const prop of Array.from(this.blocks.values())) {
        if (shockedSet.has(prop.id) || ignitedExplosives.has(prop.id) || prop.isStatic) continue;
        if (
          prop.propKind === 'tnt' ||
          prop.propKind === 'gas_grill' ||
          prop.propKind === 'firework_stash'
        ) {
          const cp = closestPointOnOBB(prop.body.position, sBlk.body.position, sBlk.w, sBlk.h, sBlk.body.angle);
          if (Math.hypot(prop.body.position.x - cp.x, prop.body.position.y - cp.y) <= 44) {
            ignitedExplosives.add(prop.id);
            this.damageBlock(prop, 48, cp);
          }
        }
      }
    }
  }

  private worldToBodyLocal(body: Matter.Body, wx: number, wy: number): Vec2 {
    const dx = wx - body.position.x;
    const dy = wy - body.position.y;
    const cos = Math.cos(-body.angle);
    const sin = Math.sin(-body.angle);
    return {
      x: dx * cos - dy * sin,
      y: dx * sin + dy * cos,
    };
  }

  private bodyLocalToWorld(body: Matter.Body, local: Vec2): Vec2 {
    const cos = Math.cos(body.angle);
    const sin = Math.sin(body.angle);
    return {
      x: body.position.x + local.x * cos - local.y * sin,
      y: body.position.y + local.x * sin + local.y * cos,
    };
  }

  private normalizeAngle(a: number): number {
    return wrapAngleRad(a);
  }

  private setupCollisionHandler(): void {
    this.collisionStartHandler = (event) => {
      if (this.destroyed || this.config.ambientPreview) return;

      for (const pair of event.pairs) {
        const a = this.bodyLookup.get(pair.bodyA.id);
        const b = this.bodyLookup.get(pair.bodyB.id);
        if (!a || !b) continue;

        const isProjectilePair = a.kind === 'projectile' || b.kind === 'projectile';
        if (this.settleGrace > 0 && !isProjectilePair) continue;

        // Matter.js 0.20 body.velocity is raw 120Hz (8.33ms) displacement inside collisionStart;
        // Matter.Body.getVelocity normalizes cleanly to exact 60Hz units!
        const velA = Matter.Body.getVelocity(pair.bodyA);
        const velB = Matter.Body.getVelocity(pair.bodyB);
        const relSpeed = Math.hypot(velA.x - velB.x, velA.y - velB.y);

        // Falling/flying rigid-body rubble chunks can smack squishy neighbors!
        if (a.kind === 'debris' || b.kind === 'debris') {
          if (relSpeed > 3.0) {
            if (a.kind === 'neighbor' && b.kind === 'debris') {
              this.damageNeighborFromDebris(a.id, pair.bodyB, relSpeed);
            } else if (b.kind === 'neighbor' && a.kind === 'debris') {
              this.damageNeighborFromDebris(b.id, pair.bodyA, relSpeed);
            }
          }
          continue;
        }
        const contactPt: Vec2 =
          pair.activeContacts && pair.activeContacts.length > 0 && pair.activeContacts[0].vertex
            ? { x: pair.activeContacts[0].vertex.x, y: pair.activeContacts[0].vertex.y }
            : {
                x: (pair.bodyA.position.x + pair.bodyB.position.x) * 0.5,
                y: (pair.bodyA.position.y + pair.bodyB.position.y) * 0.5,
              };

        // Projectile hitting something (may cleave glass, bounce couch, ricochet steel, or pierce walls!)
        let cleaved = false;
        if (a.kind === 'projectile') {
          const pA = this.projectiles.get(a.id);
          if (pA && pA.ccdHitTick === this.tick) continue;
          cleaved = this.handleProjectileImpact(a.id, b, relSpeed, contactPt);
        }
        if (b.kind === 'projectile') {
          const pB = this.projectiles.get(b.id);
          if (pB && pB.ccdHitTick === this.tick) continue;
          cleaved = this.handleProjectileImpact(b.id, a, relSpeed, contactPt) || cleaved;
        }
        if (cleaved) continue;

        // Giant Rolling Boulder hazard crushing blocks and neighbors with momentum conservation!
        let boulderCrushed = false;
        if (a.kind === 'block' && b.kind !== 'projectile') {
          boulderCrushed = this.handleRollingBoulderImpact(a.id, b, relSpeed, contactPt);
        }
        if (b.kind === 'block' && a.kind !== 'projectile') {
          boulderCrushed = this.handleRollingBoulderImpact(b.id, a, relSpeed, contactPt) || boulderCrushed;
        }
        if (boulderCrushed) continue;

        // Block-to-block & heavy ground-slam structural impact damage + material-aware clack/dust
        if (relSpeed > 3.1) {
          if (a.kind === 'block') {
            this.damageBlockFromCollision(a.id, relSpeed, pair.bodyB.mass, b.kind === 'projectile', contactPt);
          }
          if (b.kind === 'block') {
            this.damageBlockFromCollision(b.id, relSpeed, pair.bodyA.mass, a.kind === 'projectile', contactPt);
          }
          if (
            relSpeed > 4.0 &&
            this.impactClackEventsThisStep < 3 &&
            (a.kind === 'block' || b.kind === 'block') &&
            a.kind !== 'projectile' &&
            b.kind !== 'projectile'
          ) {
            this.impactClackEventsThisStep += 1;
            const isGroundHit = a.kind === 'ground' || b.kind === 'ground';
            const heavyIntensity = Math.min(1.2, (relSpeed - 3.4) / 8.5);
            const hitBlk = a.kind === 'block' ? this.blocks.get(a.id) : this.blocks.get(b.id);
            this.pushEvent({
              type: isGroundHit ? 'debris_dust' : 'impact_clack',
              x: contactPt.x,
              y: isGroundHit ? GROUND_Y - 2 : contactPt.y,
              intensity: heavyIntensity,
              text: isGroundHit ? undefined : hitBlk?.material,
            });
          }
        }

        // Squishy neighbor crush, debris & fall-slam damage!
        if (relSpeed > 1.75) {
          if (a.kind === 'neighbor' && b.kind !== 'projectile') {
            this.damageNeighborFromCollision(a.id, pair.bodyB, b.kind, relSpeed);
          }
          if (b.kind === 'neighbor' && a.kind !== 'projectile') {
            this.damageNeighborFromCollision(b.id, pair.bodyA, a.kind, relSpeed);
          }
        }
      }
    };

    // Continuous crushing / pinning under collapsed beams, walls & roofs (OG rapid-crush feel!)
    this.collisionActiveHandler = (event) => {
      if (this.destroyed || this.settleGrace > 0 || this.config.ambientPreview) return;

      const pinMap = new Map<
        string,
        { overheadMass: number; maxOverheadSpeed: number; pinnedBelow: boolean }
      >();

      for (const pair of event.pairs) {
        const a = this.bodyLookup.get(pair.bodyA.id);
        const b = this.bodyLookup.get(pair.bodyB.id);
        if (!a || !b) continue;
        if (a.kind !== 'neighbor' && b.kind !== 'neighbor') continue;

        const nbrMeta = a.kind === 'neighbor' ? a : b;
        const otherMeta = a.kind === 'neighbor' ? b : a;
        const otherBody = a.kind === 'neighbor' ? pair.bodyB : pair.bodyA;
        const nbr = this.neighbors.get(nbrMeta.id);
        if (!nbr || !nbr.alive || nbr.pinCrushCooldown > 0) continue;

        let rec = pinMap.get(nbr.id);
        if (!rec) {
          rec = { overheadMass: 0, maxOverheadSpeed: 0, pinnedBelow: false };
          pinMap.set(nbr.id, rec);
        }

        if (otherMeta.kind === 'ground') {
          rec.pinnedBelow = true;
          continue;
        }

        if (otherMeta.kind === 'block') {
          const blk = this.blocks.get(otherMeta.id);
          if (!blk) continue;

          // Supporting surface underneath the neighbor
          if (otherBody.position.y > nbr.body.position.y + 8) {
            rec.pinnedBelow = true;
            continue;
          }

          // Only collapsed/shifted structural blocks (incl. steel) or rolling boulders crush from above!
          const isHeavyStruct =
            isStructuralMaterial(blk.material) || blk.propKind === 'rolling_boulder';
          if (!isHeavyStruct) continue;

          const distFromRest = Math.hypot(
            blk.body.position.x - blk.restX,
            blk.body.position.y - blk.restY
          );
          const blkVel = Matter.Body.getVelocity(blk.body);
          const blkSpeed = Math.hypot(blkVel.x, blkVel.y);
          // Only crush when a heavy beam has genuinely fallen/tilted onto them — never on minor blast tremors!
          const isCollapsedOrShifted =
            distFromRest > 20 ||
            Math.abs(blk.body.angle) > 0.2 ||
            blkVel.y > 0.75;

          if (isCollapsedOrShifted && otherBody.position.y < nbr.body.position.y - 4) {
            rec.overheadMass += otherBody.mass;
            rec.maxOverheadSpeed = Math.max(rec.maxOverheadSpeed, blkSpeed);
          }
        }
      }

      for (const [neighborId, rec] of pinMap) {
        if (rec.overheadMass <= 0) continue;
        const nbr = this.neighbors.get(neighborId);
        if (!nbr || !nbr.alive || nbr.pinCrushCooldown > 0) continue;

        const dmg = calculateNeighborPinCrushDamage(
          rec.overheadMass,
          rec.maxOverheadSpeed,
          rec.pinnedBelow
        );
        const resistScale =
          (nbr.passiveId === 'hard_hat' ? 0.6 : 1.0) * (nbr.bracedTurns > 0 ? 0.5 : 1.0);
        const finalDmg = Math.round(dmg * resistScale);
        if (finalDmg >= 8) {
          nbr.pinCrushCooldown = 0.14;
          nbr.squash = 0.34;
          this.damageNeighbor(neighborId, finalDmg, rec.pinnedBelow ? 'SQUISHED!' : 'CRUSHED!');
        }
      }
    };

    Matter.Events.on(this.engine, 'collisionStart', this.collisionStartHandler);
    Matter.Events.on(this.engine, 'collisionActive', this.collisionActiveHandler);
  }

  private awakenRollingBoulder(blk: BlockEntity): void {
    if (blk.boulderActive) return;
    blk.boulderActive = true;
    this.wakeBody(blk.body);
    this.wakeBodiesInRadius(blk.body.position, 140, false);
    Matter.Body.setDensity(blk.body, 0.0145);
    blk.body.friction = 0.22;
    blk.body.frictionStatic = 0.25;
    blk.body.frictionAir = 0.0018;
    blk.body.restitution = 0.26;

    const curVel = Matter.Body.getVelocity(blk.body);
    const curOmega = Matter.Body.getAngularVelocity(blk.body);
    const vx = curVel.x;

    if (blk.isLandscape) {
      // House-reaching center-valley boulder launch!
      const shooterX = this.getActiveShooterOrigin().x;
      const launch = computeLandscapeBoulderLaunch(blk.body.position.x, shooterX);
      blk.body.frictionAir = launch.frictionAir;
      Matter.Body.setVelocity(blk.body, { x: launch.vx, y: launch.vy });
      Matter.Body.setAngularVelocity(blk.body, curOmega + launch.rollDir * 0.22);
    } else {
      let rollDir: number;
      if (Math.abs(vx) > 0.45) {
        rollDir = Math.sign(vx);
      } else if (blk.isNeutral) {
        rollDir = this.activeTeam === 'left' ? 1 : -1;
      } else {
        const houseCenterX = blk.team === 'left' ? LEFT_HOUSE_X : RIGHT_HOUSE_X;
        rollDir =
          Math.abs(houseCenterX - blk.body.position.x) > 40
            ? Math.sign(houseCenterX - blk.body.position.x)
            : blk.team === 'left'
              ? 1
              : -1;
      }

      Matter.Body.setVelocity(blk.body, {
        x: vx + rollDir * 1.45,
        y: Math.max(curVel.y, 0.35),
      });
      Matter.Body.setAngularVelocity(blk.body, curOmega + rollDir * 0.065);
    }

    this.pushEvent({
      type: 'boulder_crush',
      x: blk.body.position.x,
      y: blk.body.position.y,
      intensity: 1.15,
      text: 'ROLLING BOULDER!',
      color: '#e2e8f0',
    });
  }

  private handleRollingBoulderImpact(
    blockId: string,
    other: { kind: 'block' | 'neighbor' | 'projectile' | 'debris' | 'ground'; id: string },
    relSpeed: number,
    contactPt: Vec2
  ): boolean {
    const blk = this.blocks.get(blockId);
    if (!blk || blk.propKind !== 'rolling_boulder') return false;
    if (other.kind === 'projectile' || other.kind === 'debris') return false;

    const curVel = Matter.Body.getVelocity(blk.body);
    const preVx = blk.boulderPreVx ?? curVel.x;
    const preVy = blk.boulderPreVy ?? curVel.y;
    const preSpeed = Math.max(relSpeed, Math.hypot(preVx, preVy));

    if (!blk.boulderActive) {
      if (preSpeed > 3.8) {
        this.awakenRollingBoulder(blk);
      } else {
        return false;
      }
    }

    if (other.kind === 'block') {
      const target = this.blocks.get(other.id);
      if (!target || target.propKind === 'rolling_boulder') return false;
      if (preSpeed < 2.8) return false;

      const crushDmg = Math.round(preSpeed * 20 + 30);
      const prevBlockExists = this.blocks.has(target.id);
      this.damageBlock(target, crushDmg, contactPt);

      const shatteredOrIgnited =
        prevBlockExists && (!this.blocks.has(target.id) || (target.tntFuse ?? 0) > 0 || (target.grillFuse ?? 0) > 0);
      if (shatteredOrIgnited) {
        // Momentum-conserving crush-through with realistic kinetic energy bleed on each smashed wall/slab
        Matter.Body.setVelocity(blk.body, {
          x: preVx * 0.74,
          y: preVy * 0.74,
        });
        Matter.Body.setAngularVelocity(
          blk.body,
          (blk.boulderPreOmega ?? Matter.Body.getAngularVelocity(blk.body)) * 0.82
        );
        if ((blk.boulderCrushCooldown ?? 0) <= 0) {
          blk.boulderCrushCooldown = 0.09;
          this.pushEvent({
            type: 'boulder_crush',
            x: contactPt.x,
            y: contactPt.y,
            intensity: Math.min(1.4, 0.72 + preSpeed * 0.06),
          });
        }
        return true;
      }
      return false;
    }

    if (other.kind === 'neighbor') {
      const nbr = this.neighbors.get(other.id);
      if (!nbr || !nbr.alive || preSpeed < 1.45) return false;
      if (nbr.impactDmgCooldown <= 0) {
        const crushDmg = Math.round(preSpeed * 24 + 56);
        nbr.impactDmgCooldown = 0.14;
        nbr.squash = 0.3;
        this.damageNeighbor(nbr.id, crushDmg, 'CRUSHED!');
        if ((blk.boulderCrushCooldown ?? 0) <= 0) {
          blk.boulderCrushCooldown = 0.1;
          this.pushEvent({
            type: 'boulder_crush',
            x: contactPt.x,
            y: contactPt.y,
            intensity: 1.25,
          });
        }
      }
      Matter.Body.setVelocity(blk.body, { x: preVx * 0.9, y: preVy * 0.9 });
      return true;
    }

    if (other.kind === 'ground' && preSpeed > 4.2 && (blk.boulderCrushCooldown ?? 0) <= 0) {
      blk.boulderCrushCooldown = 0.16;
      this.pushEvent({
        type: 'boulder_crush',
        x: contactPt.x,
        y: GROUND_Y - 4,
        intensity: Math.min(1.3, preSpeed / 9),
      });
    }

    return false;
  }

  private handleProjectileImpact(
    projectileId: string,
    other: { kind: 'block' | 'neighbor' | 'projectile' | 'debris' | 'ground'; id: string },
    relSpeed: number,
    contactPt: Vec2
  ): boolean {
    const proj = this.projectiles.get(projectileId);
    if (!proj || proj.detonated) return false;

    // Brief ceiling escape grace for firework_stash mini-rockets so they clear their own room ceiling!
    if ((proj.graceTicks ?? 0) > 0 && other.kind === 'block') {
      return true;
    }

    // Ignore already-pierced walls on the same projectile & ignore dead neighbor corpses!
    if (other.kind === 'block' && proj.piercedBlockIds?.has(other.id)) {
      return true;
    }
    if (other.kind === 'neighbor') {
      const hitNbr = this.neighbors.get(other.id);
      if (!hitNbr || !hitNbr.alive) return true;
    }

    const hitBlk = other.kind === 'block' ? this.blocks.get(other.id) : undefined;
    const isNeutralBlock = Boolean(hitBlk && (hitBlk.isLandscape || hitBlk.isNeutral));
    const hitAliveNbr = other.kind === 'neighbor' ? this.neighbors.get(other.id) : undefined;
    if (hitBlk && !hitBlk.isStatic) {
      this.wakeBody(hitBlk.body);
      this.wakeBodiesInRadius(contactPt, 140, true);
    } else if (hitAliveNbr && hitAliveNbr.alive) {
      this.wakeBody(hitAliveNbr.body);
    }
    const isOpponentTarget =
      (other.kind === 'block' && hitBlk !== undefined && !isNeutralBlock && hitBlk.team !== proj.team) ||
      (other.kind === 'neighbor' && hitAliveNbr !== undefined && hitAliveNbr.alive && hitAliveNbr.team !== proj.team);

    // Interactive House-Reaching Center Landscape Hazards (Volcano Vent eruption & Giant Redwood timber fall!)
    if (other.kind === 'block' && hitBlk?.isLandscape && relSpeed > 4.0 && !this.config.ambientPreview) {
      if (this.landscapeFeature === 'volcano_vent' && !this.volcanoErupted) {
        this.volcanoErupted = true;
        const targetTeam: TeamId = proj.team === 'left' ? 'right' : 'left';
        const magmaRocks = computeVolcanoEruptionRocks(contactPt, targetTeam, this.matchRng);
        this.pushEvent({
          type: 'volcano_erupt',
          x: contactPt.x,
          y: contactPt.y - 16,
          team: proj.team,
          intensity: 1.45,
          text: 'VOLCANO ERUPTION!',
          color: '#f97316',
        });
        for (const rock of magmaRocks) {
          const rProj = this.spawnProjectile(
            'cannon',
            proj.team,
            { x: rock.x, y: rock.y },
            { x: rock.vx, y: rock.vy },
            true,
            true
          );
          rProj.boosted = true;
          rProj.fuseRemaining = 4.6;
        }
      } else if (this.landscapeFeature === 'giant_redwood' && !this.redwoodFelled && !hitBlk.isStatic) {
        this.redwoodFelled = true;
        this.wakeBody(hitBlk.body);
        this.wakeBodiesInRadius(hitBlk.body.position, 260, true);
        const timber = computeRedwoodTimberImpulse(hitBlk.body.position.x, proj.body.position.x);
        Matter.Body.setVelocity(hitBlk.body, { x: timber.vx, y: timber.vy });
        Matter.Body.setAngularVelocity(hitBlk.body, timber.angularVelocity);
        this.pushEvent({
          type: 'wood_break',
          x: hitBlk.body.position.x,
          y: hitBlk.body.position.y - 30,
          team: proj.team,
          intensity: 1.25,
          text: 'TIMBER!',
          color: '#ca8a04',
        });
        for (const cone of timber.pineconeDrops) {
          const pProj = this.spawnProjectile(
            'cannon',
            proj.team,
            { x: hitBlk.body.position.x + cone.dx, y: hitBlk.body.position.y + cone.dy },
            { x: cone.vx, y: cone.vy },
            true,
            true
          );
          pProj.fuseRemaining = 3.8;
        }
      }
    }

    if (isOpponentTarget && !this.currentTurnScoredHit) {
      this.currentTurnScoredHit = true;
      this.shotsHit[proj.team] += 1;
    }

    // GLASS WINDOW CLEAVING ("Smash-Through" Momentum Conservation!):
    if (other.kind === 'block' && hitBlk && proj.variant !== 'flare' && proj.variant !== 'donkey' && proj.variant !== 'vortex') {
      const preSpeed = Math.hypot(proj.preStepVx, proj.preStepVy);
      if (hitBlk.material === 'glass' && preSpeed >= 4.2) {
        const keepRatio =
          proj.weapon === 'sniper'
            ? 0.95
            : proj.weapon === 'boulder' || proj.weapon === 'mole'
              ? 0.92
              : proj.weapon === 'cannon'
                ? 0.88
                : proj.weapon === 'holy'
                  ? 0.68
                  : 0.82;
        proj.preStepVx *= keepRatio;
        proj.preStepVy *= keepRatio;
        Matter.Body.setVelocity(proj.body, { x: proj.preStepVx, y: proj.preStepVy });
        Matter.Body.setAngularVelocity(proj.body, proj.preStepOmega);

        // Glacier ice shatter extinguishes nearby burning blocks!
        if (hitBlk.isLandscape && this.landscapeFeature === 'frozen_glacier') {
          for (const b of this.blocks.values()) {
            if (b.burning && Math.hypot(b.body.position.x - contactPt.x, b.body.position.y - contactPt.y) <= 280) {
              b.burning = false;
              b.burnTurnsLeft = 0;
              b.burnLiveTimer = 0;
            }
          }
        }

        this.spawnBlockDebris(hitBlk, contactPt, { x: proj.preStepVx * 0.45, y: proj.preStepVy * 0.45 });
        this.pushEvent({
          type: 'glass_cleave',
          x: contactPt.x,
          y: contactPt.y,
          vx: proj.preStepVx,
          vy: proj.preStepVy,
          intensity: 1.0,
        });
        this.removeBlock(hitBlk.id);
        return true;
      }

      // BOUNCY COUCH TRAMPOLINE REBOUND!
      if (
        hitBlk.propKind === 'couch' &&
        preSpeed >= COUCH_BOUNCE.minProjectileSpeed &&
        (proj.smashCooldown ?? 0) <= 0
      ) {
        const rebound = computeCouchBounceVelocity(
          proj.preStepVx,
          proj.preStepVy,
          hitBlk.body.position,
          proj.body.position
        );
        proj.smashCooldown = 0.14;
        proj.bounces += 1;
        proj.trickShotCount = (proj.trickShotCount ?? 0) + 1;
        proj.hasHit = true;
        proj.preStepVx = rebound.x;
        proj.preStepVy = rebound.y;
        Matter.Body.setVelocity(proj.body, rebound);
        Matter.Body.setAngularVelocity(proj.body, Math.max(-0.45, Math.min(0.45, rebound.x * 0.03)));
        this.damageBlock(hitBlk, COUCH_BOUNCE.wearDamagePerBounce, contactPt);
        this.pushEvent({
          type: 'couch_bounce',
          x: contactPt.x,
          y: contactPt.y,
          vx: rebound.x,
          vy: rebound.y,
          intensity: 1.0,
          text: COUCH_BOUNCE.label,
          color: COUCH_BOUNCE.color,
        });
        return true;
      }

      // REINFORCED STEEL RICOCHET! (Bazooka Afterburner ignores steel ricochet & cracks steel armor!)
      if (
        !proj.armedToExplode &&
        !proj.afterburner &&
        proj.bounces < 3 &&
        (proj.smashCooldown ?? 0) <= 0 &&
        shouldRicochetOffSteel(hitBlk.material, proj.weapon, relSpeed)
      ) {
        proj.smashCooldown = 0.12;
        proj.bounces += 1;
        proj.trickShotCount = (proj.trickShotCount ?? 0) + 1;
        proj.hasHit = true;
        const curVel = Matter.Body.getVelocity(proj.body);
        const dx = proj.body.position.x - hitBlk.body.position.x;
        const dy = proj.body.position.y - hitBlk.body.position.y;
        const horizSlab = hitBlk.w >= hitBlk.h;
        const reflVx = horizSlab ? proj.preStepVx * 0.72 : -proj.preStepVx * 0.65;
        const reflVy = horizSlab
          ? (dy < 0 ? -Math.max(7.5, Math.abs(proj.preStepVy) * 0.72) : Math.max(6.5, Math.abs(proj.preStepVy) * 0.65))
          : Math.min(-4.5, curVel.y * 0.6 - 3.5);
        proj.preStepVx = reflVx;
        proj.preStepVy = reflVy;
        Matter.Body.setVelocity(proj.body, { x: reflVx, y: reflVy });
        Matter.Body.setAngularVelocity(proj.body, (dx >= 0 ? 1 : -1) * 0.35);

        // Toddler Sniper cracks steel mortar seams on impact!
        if (proj.weapon === 'sniper') {
          this.crackBlockJoints(hitBlk.id, contactPt, SNIPER_JOINT_STRAIN_MULT);
        }

        this.damageBlock(hitBlk, Math.round(relSpeed * 2.5 + 12), contactPt);
        this.pushEvent({
          type: 'steel_ricochet',
          x: contactPt.x,
          y: contactPt.y,
          vx: reflVx,
          vy: reflVy,
          intensity: Math.min(1.2, relSpeed / 14),
          weapon: proj.weapon,
          text: 'CLANG!',
          color: '#cbd5e1',
        });
        return true;
      }
    }

    // Direct projectile hit on an opponent neighbor delivers immediate punchy damage!
    if (other.kind === 'neighbor' && isOpponentTarget && relSpeed > 2.0 && proj.variant !== 'flare') {
      this.directHits[proj.team] += 1;
      if (proj.weapon === 'sniper') {
        this.sniperHits[proj.team] += 1;
      }
      const activeShooter = this.neighbors.get(this.activeNeighborId);
      const glassCannonMult =
        activeShooter && activeShooter.team === proj.team && activeShooter.passiveId === 'glass_cannon'
          ? 1.22
          : 1.0;
      const isBackstab = proj.weapon === 'boomerang' && proj.variant === 'returning';
      const backstabMult = isBackstab ? BOOMERANG_BACKSTAB_MULT : 1.0;
      const baseDmg = proj.isMini
        ? 22
        : proj.weapon === 'sniper'
          ? 58
          : proj.weapon === 'boulder' || proj.weapon === 'mole'
            ? 44
            : proj.weapon === 'babzooka'
              ? 38
              : 30;
      const dmg = Math.round(baseDmg * (proj.boosted ? 1.35 : 1) * glassCannonMult * backstabMult);
      const callout = isBackstab
        ? 'BACKSTAB!'
        : proj.weapon === 'sniper'
          ? 'SNIPED!'
          : proj.weapon === 'boulder'
            ? 'BOULDERED!'
            : 'DIRECT HIT!';
      this.damageNeighbor(other.id, dmg, callout);
      this.addHype(proj.team, 12, contactPt);

      if (isBackstab || (proj.trickShotCount ?? 0) > 0) {
        this.trickShots[proj.team] += 1;
        this.addHype(proj.team, 15, contactPt);
        this.pushEvent({
          type: 'trick_shot',
          x: contactPt.x,
          y: contactPt.y - 36,
          team: proj.team,
          weapon: proj.weapon,
          intensity: 1.35,
          text: isBackstab ? 'BACKSTAB TRICK!' : 'TRICK SHOT!',
          color: '#2dd4bf',
        });
      }
    }

    // 1. BOOM-COW (Catacow): 4.0s pulsing fuse · Mini-booms on Bounces 1 & 2, MEGA MOO-BOOM on 3rd impact!
    if (proj.weapon === 'cow' && other.kind !== 'projectile') {
      if (proj.armedToExplode || proj.bounces >= 2) {
        this.detonateProjectile(proj);
        return false;
      }
      if (relSpeed > 1.8 && (proj.smashCooldown ?? 0) <= 0) {
        proj.smashCooldown = 0.12;
        proj.bounces += 1;
        proj.hasHit = true;
        const origin = { x: proj.body.position.x, y: proj.body.position.y };
        this.pushEvent({
          type: 'moo',
          x: origin.x,
          y: origin.y,
          intensity: Math.min(1.1, relSpeed / 13),
        });
        const bounceBlast = getCatacowBounceBlast(proj.bounces);
        this.applyRadialExplosion(
          origin,
          bounceBlast.radius * (proj.boosted ? 1.18 : 1),
          bounceBlast.damage * (proj.boosted ? 1.38 : 1),
          bounceBlast.force * (proj.boosted ? 1.18 : 1),
          'cow',
          { text: bounceBlast.label, color: proj.bounces === 2 ? '#fb923c' : '#fde047' }
        );
        const forwardPush = proj.team === 'left' ? 2.6 : -2.6;
        const nextVx = proj.preStepVx * 0.84 + forwardPush;
        const nextVy = Math.min(-11.2, -Math.abs(proj.preStepVy) * 0.72 - 6.2);
        Matter.Body.setVelocity(proj.body, { x: nextVx, y: nextVy });
        Matter.Body.setAngularVelocity(proj.body, Math.max(-0.42, Math.min(0.42, nextVx * 0.028)));
      }
      return false;
    }

    // 2. TODDLER SNIPER: Overpen pierces wood, roof & prop (2 layers) + 3.2x mortar-joint cracker on brick/steel!
    if (proj.weapon === 'sniper' && other.kind !== 'projectile') {
      if (other.kind === 'block' && hitBlk) {
        if ((hitBlk.material === 'brick' || hitBlk.material === 'steel') && !hitBlk.isStatic) {
          this.crackBlockJoints(hitBlk.id, contactPt, SNIPER_JOINT_STRAIN_MULT);
        }
        if ((proj.sniperPiercesLeft ?? 0) > 0 && (hitBlk.material === 'wood' || hitBlk.material === 'roof' || hitBlk.material === 'prop')) {
          proj.sniperPiercesLeft = (proj.sniperPiercesLeft ?? 1) - 1;
          proj.ccdHitTick = this.tick;
          if (!proj.piercedBlockIds) proj.piercedBlockIds = new Set<string>();
          proj.piercedBlockIds.add(hitBlk.id);
          proj.preStepVx *= 0.86;
          proj.preStepVy *= 0.86;
          this.damageBlock(hitBlk, Math.round(175 * (proj.boosted ? 1.4 : 1)), contactPt);
          const spd = Math.max(0.01, Math.hypot(proj.preStepVx, proj.preStepVy));
          if (this.blocks.has(hitBlk.id)) {
            const nudge = Math.min(hitBlk.w, hitBlk.h) * 0.5 + proj.radius + 4;
            Matter.Body.setPosition(proj.body, {
              x: contactPt.x + (proj.preStepVx / spd) * nudge,
              y: contactPt.y + (proj.preStepVy / spd) * nudge,
            });
          }
          Matter.Body.setVelocity(proj.body, { x: proj.preStepVx, y: proj.preStepVy });
          Matter.Body.setAngularVelocity(proj.body, 0);
          this.pushEvent({
            type: 'sniper_pierce',
            x: contactPt.x,
            y: contactPt.y,
            vx: proj.preStepVx,
            vy: proj.preStepVy,
            intensity: 1.05,
            weapon: 'sniper',
            text: 'PIERCE!',
            color: '#f87171',
          });
          return true;
        }
      }
      if (relSpeed > 1.8 || other.kind === 'neighbor' || other.kind === 'ground') {
        this.detonateProjectile(proj);
      }
      return false;
    }

    // 3. DEATH BIRD (Flappy Bomb-Bird): Explodes immediately on solid impact!
    if (proj.weapon === 'bird' && other.kind !== 'projectile' && relSpeed > 2.4) {
      this.detonateProjectile(proj);
      return false;
    }

    // 4. TRIPLE CANNON: Heavy explosive shells (both main & split shells)
    if (proj.weapon === 'cannon' && other.kind !== 'projectile' && relSpeed > 2.4) {
      this.detonateProjectile(proj);
      return false;
    }

    // 5. HEAVY BOULDER (Stone Thrower): Energy-capped 2-wall breach (210 dmg, 0.72x momentum bleed)!
    if (proj.weapon === 'boulder' && other.kind !== 'projectile') {
      if (
        !proj.armedToExplode &&
        other.kind === 'block' &&
        hitBlk &&
        !hitBlk.isStatic &&
        hitBlk.material !== 'steel' &&
        (proj.boulderSmashesLeft ?? 0) > 0 &&
        (proj.smashCooldown ?? 0) <= 0
      ) {
        const breachDmg = Math.round(210 * (proj.boosted ? 1.4 : 1));
        proj.boulderSmashesLeft = (proj.boulderSmashesLeft ?? 1) - 1;
        proj.smashCooldown = 0.055;
        proj.hasHit = true;
        if (!proj.piercedBlockIds) proj.piercedBlockIds = new Set<string>();
        proj.piercedBlockIds.add(hitBlk.id);
        proj.preStepVx *= 0.72;
        proj.preStepVy *= 0.72;
        const absorbed = hitBlk.hp > breachDmg;
        this.damageBlock(hitBlk, breachDmg, contactPt);
        this.applyRadialExplosion(
          contactPt,
          80 * (proj.boosted ? 1.18 : 1),
          28 * (proj.boosted ? 1.38 : 1),
          0.16 * (proj.boosted ? 1.18 : 1),
          'boulder',
          { text: 'SMASH!', color: '#cbd5e1' }
        );
        this.pushEvent({
          type: 'boulder_crush',
          x: contactPt.x,
          y: contactPt.y,
          intensity: 1.0,
          weapon: 'boulder',
        });
        if (absorbed) {
          this.detonateProjectile(proj);
          return false;
        }
        Matter.Body.setVelocity(proj.body, { x: proj.preStepVx, y: proj.preStepVy });
        return true;
      }
      if (
        !proj.armedToExplode &&
        other.kind === 'block' &&
        hitBlk &&
        !hitBlk.isStatic &&
        hitBlk.material !== 'steel' &&
        (proj.smashCooldown ?? 0) > 0 &&
        (proj.boulderSmashesLeft ?? 0) > 0
      ) {
        Matter.Body.setVelocity(proj.body, { x: proj.preStepVx, y: proj.preStepVy });
        return true;
      }
      if (
        proj.armedToExplode ||
        other.kind === 'neighbor' ||
        proj.bounces >= 1 ||
        (other.kind === 'block' && (proj.boulderSmashesLeft ?? 0) <= 0)
      ) {
        this.detonateProjectile(proj);
        return false;
      }
      if (other.kind === 'ground' && proj.bounces === 0 && relSpeed > 2.4) {
        proj.bounces = 1;
        proj.hasHit = true;
        const forwardPush = proj.team === 'left' ? 1.8 : -1.8;
        const nextVx = proj.preStepVx * 0.8 + forwardPush;
        const nextVy = Math.min(-7.8, -Math.abs(proj.preStepVy) * 0.45 - 3.5);
        this.pushEvent({
          type: 'boulder_crush',
          x: contactPt.x,
          y: contactPt.y,
          intensity: 0.95,
          weapon: 'boulder',
          text: 'RUMBLE!',
          color: '#cbd5e1',
        });
        Matter.Body.setVelocity(proj.body, { x: nextVx, y: nextVy });
      }
      return false;
    }

    // 6. BABZOOKA: Heavy Armor-Buster RPG warhead!
    if (proj.weapon === 'babzooka' && other.kind !== 'projectile' && (proj.abilityUsed || relSpeed > 2.0)) {
      this.detonateProjectile(proj);
      return false;
    }

    // 7. STEERABLE FIREWORK: Explodes in a starburst blast on solid impact (+14% if turbo-boosted!)
    if (proj.weapon === 'firework' && other.kind !== 'projectile' && (proj.abilityUsed || relSpeed > 2.8)) {
      this.detonateProjectile(proj);
      return false;
    }

    // 8. BURROWING MOLE: Energy-capped drill (225 dmg) — pulverizes wood/roof/damaged brick, stops if full 265 HP brick absorbs it!
    if (proj.weapon === 'mole' && other.kind !== 'projectile') {
      if (
        other.kind === 'block' &&
        hitBlk &&
        !hitBlk.isStatic &&
        hitBlk.material !== 'steel' &&
        (proj.moleDigsLeft ?? 0) > 0 &&
        (proj.smashCooldown ?? 0) <= 0
      ) {
        const digCap = Math.round(225 * (proj.boosted ? 1.4 : 1));
        proj.moleDigsLeft = (proj.moleDigsLeft ?? 1) - 1;
        proj.smashCooldown = 0.055;
        proj.hasHit = true;
        if (!proj.piercedBlockIds) proj.piercedBlockIds = new Set<string>();
        proj.piercedBlockIds.add(hitBlk.id);
        proj.preStepVx *= 0.78;
        proj.preStepVy *= 0.78;

        const absorbedByHeavyBrick = hitBlk.hp > digCap;
        const appliedDmg = absorbedByHeavyBrick ? digCap : Math.max(Math.ceil(hitBlk.maxHp * 1.9), digCap);
        this.damageBlock(hitBlk, appliedDmg, contactPt);
        this.pushEvent({
          type: 'mole_dig',
          x: contactPt.x,
          y: contactPt.y,
          vx: proj.preStepVx,
          vy: proj.preStepVy,
          intensity: 1.05,
          weapon: 'mole',
          text: 'BURROW!',
          color: '#ca8a04',
        });
        if (absorbedByHeavyBrick) {
          this.detonateProjectile(proj);
          return false;
        }
        Matter.Body.setVelocity(proj.body, { x: proj.preStepVx, y: proj.preStepVy });
        return true;
      }
      if (
        other.kind === 'block' &&
        hitBlk &&
        !hitBlk.isStatic &&
        hitBlk.material !== 'steel' &&
        (proj.smashCooldown ?? 0) > 0 &&
        (proj.moleDigsLeft ?? 0) > 0
      ) {
        Matter.Body.setVelocity(proj.body, { x: proj.preStepVx, y: proj.preStepVy });
        return true;
      }
      if (relSpeed > 2.0 || other.kind === 'neighbor' || other.kind === 'ground' || (proj.moleDigsLeft ?? 0) <= 0) {
        this.detonateProjectile(proj);
      }
      return false;
    }

    // 9. WRECKING BOOMERANG: Cleaves 1 wood/glass/prop block on returning whip & deals +35% Backstab!
    if (proj.weapon === 'boomerang' && other.kind !== 'projectile') {
      if (
        proj.variant === 'returning' &&
        other.kind === 'block' &&
        hitBlk &&
        !hitBlk.isStatic &&
        (proj.boomerangCleavesLeft ?? 0) > 0 &&
        (hitBlk.material === 'wood' || hitBlk.material === 'glass' || hitBlk.material === 'prop')
      ) {
        proj.boomerangCleavesLeft = (proj.boomerangCleavesLeft ?? 1) - 1;
        proj.ccdHitTick = this.tick;
        if (!proj.piercedBlockIds) proj.piercedBlockIds = new Set<string>();
        proj.piercedBlockIds.add(hitBlk.id);
        proj.preStepVx *= 0.86;
        proj.preStepVy *= 0.86;
        this.damageBlock(hitBlk, Math.max(hitBlk.hp + 10, 195), contactPt);
        Matter.Body.setVelocity(proj.body, { x: proj.preStepVx, y: proj.preStepVy });
        this.pushEvent({
          type: 'boomerang_whip',
          x: contactPt.x,
          y: contactPt.y,
          vx: proj.preStepVx,
          vy: proj.preStepVy,
          team: proj.team,
          weapon: 'boomerang',
          intensity: 1.1,
          text: 'CLEAVE!',
          color: '#14b8a6',
        });
        return true;
      }
      if (relSpeed > 2.0 || other.kind === 'neighbor' || other.kind === 'ground') {
        this.detonateProjectile(proj);
      }
      return false;
    }

    // 10. MAGNET VORTEX: Activates inward-pulling vortex upon landing/settling or mid-flight trigger!
    if (proj.weapon === 'magnet' && other.kind !== 'projectile') {
      if (proj.variant === 'vortex') {
        return false;
      }
      proj.bounces += 1;
      proj.hasHit = true;
      if (other.kind === 'neighbor' || proj.bounces >= 1) {
        this.activateMagnetVortex(proj);
      }
      return false;
    }

    // 11. BANANA BOMB (Worms W.M.D): Super-bouncy banana that bursts into 5 hyper-bouncy mini-bananas!
    if (proj.weapon === 'banana' && other.kind !== 'projectile') {
      const pVel = Matter.Body.getVelocity(proj.body);
      if (proj.isMini) {
        if (other.kind === 'neighbor') {
          this.detonateProjectile(proj);
          return false;
        }
        proj.bounces += 1;
        proj.hasHit = true;
        Matter.Body.setAngularVelocity(
          proj.body,
          Math.max(-0.5, Math.min(0.5, pVel.x * 0.036))
        );
        if (relSpeed > 3.0) {
          this.pushEvent({
            type: 'bounce',
            x: proj.body.position.x,
            y: proj.body.position.y,
            intensity: Math.min(0.9, relSpeed / 16),
            weapon: 'banana',
          });
        }
        return false;
      }

      // Main Banana Bomb: splits & detonates on 2nd bounce or direct neighbor hit!
      if (other.kind === 'neighbor' || proj.bounces >= 1) {
        this.detonateProjectile(proj);
        return false;
      }
      proj.bounces += 1;
      proj.hasHit = true;
      if (proj.fuseRemaining > 1.05) {
        proj.fuseRemaining = 1.05;
      }
      if (relSpeed > 2.6) {
        const bouncePush = proj.team === 'left' ? 1.8 : -1.8;
        const nextVx = pVel.x * 0.85 + bouncePush;
        Matter.Body.setVelocity(proj.body, {
          x: nextVx,
          y: Math.min(-11.0, -Math.abs(pVel.y) * 0.85 - 4.5),
        });
        Matter.Body.setAngularVelocity(proj.body, Math.max(-0.45, Math.min(0.45, nextVx * 0.032)));
        this.pushEvent({
          type: 'bounce',
          x: proj.body.position.x,
          y: proj.body.position.y,
          intensity: 0.9,
          weapon: 'banana',
        });
      }
      return false;
    }

    // 12. HOLY HAND GRENADE (Worms W.M.D): Bounces heavily & waits to settle before singing Hallelujah!
    if (proj.weapon === 'holy' && other.kind !== 'projectile') {
      const pVel = Matter.Body.getVelocity(proj.body);
      proj.bounces += 1;
      proj.hasHit = true;
      Matter.Body.setAngularVelocity(
        proj.body,
        Math.max(-0.35, Math.min(0.35, pVel.x * 0.025))
      );
      if (relSpeed > 3.2) {
        this.pushEvent({
          type: 'bounce',
          x: proj.body.position.x,
          y: proj.body.position.y,
          intensity: Math.min(1, relSpeed / 16),
          weapon: 'holy',
        });
      }
      return false;
    }

    // 13. CONCRETE DONKEY (Worms W.M.D): Target Flare summons giant stone donkey from the sky!
    if (proj.weapon === 'donkey' && other.kind !== 'projectile') {
      if (proj.variant === 'flare') {
        const dropX = proj.body.position.x;
        const team = proj.team;
        const boosted = proj.boosted;
        this.removeProjectile(proj.id);
        this.summonConcreteDonkey(dropX, team, boosted);
        return false;
      }

      // Giant falling Concrete Donkey smashes repeatedly through roofs, floors & neighbors!
      if (proj.variant === 'donkey' && (proj.smashCooldown ?? 0) <= 0) {
        proj.smashCooldown = 0.16;
        proj.donkeySmashes = (proj.donkeySmashes ?? 0) + 1;
        proj.hasHit = true;
        const pos = { x: proj.body.position.x, y: proj.body.position.y };

        const hitGroundEnough = other.kind === 'ground' && proj.donkeySmashes >= 2;
        if (proj.donkeySmashes >= 5 || hitGroundEnough) {
          proj.detonated = true;
          this.applyRadialExplosion(
            { x: pos.x, y: pos.y + 12 },
            204 * (proj.boosted ? 1.2 : 1),
            124 * (proj.boosted ? 1.4 : 1),
            0.42 * (proj.boosted ? 1.2 : 1),
            'donkey',
            { text: 'DONKEY QUAKE!', color: '#e2e8f0' }
          );
          this.removeProjectile(proj.id);
          return false;
        }

        this.pushEvent({
          type: 'donkey_smash',
          x: pos.x,
          y: pos.y + 24,
          intensity: 1.2,
          weapon: 'donkey',
          text: 'DONKEY SMASH!',
          color: '#f8fafc',
        });
        this.applyRadialExplosion(
          { x: pos.x, y: pos.y + 24 },
          134 * (proj.boosted ? 1.18 : 1),
          104 * (proj.boosted ? 1.38 : 1),
          0.34 * (proj.boosted ? 1.18 : 1),
          'donkey'
        );
        const targetX = proj.donkeyTargetX ?? pos.x;
        Matter.Body.setVelocity(proj.body, {
          x: (targetX - pos.x) * 0.05,
          y: -10.2,
        });
        Matter.Body.setAngle(proj.body, 0);
        Matter.Body.setAngularVelocity(proj.body, 0);
      }
      return false;
    }

    return false;
  }

  private crackBlockJoints(blockId: string, origin: Vec2, strainMult: number): void {
    let snapped = 0;
    for (let i = this.joints.length - 1; i >= 0; i--) {
      const jnt = this.joints[i];
      if (jnt.blockAId !== blockId && jnt.blockBId !== blockId) continue;
      if (strainMult >= 2.5 && snapped < 2) {
        this.joints.splice(i, 1);
        snapped += 1;
      } else {
        jnt.maxStretch *= 0.45;
        jnt.maxAngle *= 0.5;
      }
    }
    if (snapped > 0) {
      this.pushEvent({
        type: 'joint_snap',
        x: origin.x,
        y: origin.y,
        intensity: 1.15,
        text: 'SEAM CRACK!',
        color: '#f87171',
      });
    }
  }

  private activateMagnetVortex(proj: ProjectileEntity): void {
    if (proj.variant === 'vortex' || proj.detonated) return;
    proj.variant = 'vortex';
    proj.abilityUsed = true;
    proj.abilityChargesLeft = 0;
    proj.armedToExplode = true;
    proj.vortexTimer = MAGNET_VORTEX_DURATION;
    proj.vortexPulseAccum = 0;
    proj.fuseRemaining = MAGNET_VORTEX_DURATION + 0.5;
    const curVel = Matter.Body.getVelocity(proj.body);
    Matter.Body.setVelocity(proj.body, { x: curVel.x * 0.12, y: curVel.y * 0.12 });

    // Stun any rival Moving Trampoline Shield within magnetic disruption reach for 1 turn!
    const vPos = proj.body.position;
    this.wakeBodiesInRadius(vPos, MAGNET_VORTEX_RADIUS + 90, true);
    for (const sh of this.trampolineShields) {
      if (sh.team === proj.team) continue;
      if (Math.hypot(sh.x - vPos.x, sh.y - vPos.y) <= MAGNET_VORTEX_RADIUS + 140) {
        this.shieldStunTurns.set(sh.id, 1);
        sh.flashTimer = 0.85;
        this.pushEvent({
          type: 'steel_conduct',
          fromX: vPos.x,
          fromY: vPos.y,
          x: sh.x,
          y: sh.y,
          team: proj.team,
          intensity: 1.2,
          text: 'SHIELD JAMMED!',
          color: '#a855f7',
        });
      }
    }

    this.pushEvent({
      type: 'magnet_pull',
      x: proj.body.position.x,
      y: proj.body.position.y,
      radius: MAGNET_VORTEX_RADIUS,
      intensity: 1.15,
      weapon: 'magnet',
      text: 'MAGNET VORTEX!',
      color: '#a855f7',
    });
  }

  private damageBlockFromCollision(
    blockId: string,
    relSpeed: number,
    otherMass: number,
    isProjectile: boolean,
    contactPt: Vec2
  ): void {
    const blk = this.blocks.get(blockId);
    if (!blk) return;

    // Dropped ceiling-hung chandelier shatters violently on impact below!
    if (blk.propKind === 'chandelier' && blk.chandelierDropped && relSpeed > 2.2) {
      this.damageBlock(blk, blk.hp + 10, contactPt);
      return;
    }

    const mat = MATERIAL_PROPS[blk.material];
    // Heavy pancake masonry crushes (`computeBlockCollisionMult`: 0.54 vs 0.24) cascade cleanly on structural beams (capped at 0.38 on wood/roof so 3-story houses don't self-flatten from 1 beam!) while props keep 0.24!
    const rawColMult = computeBlockCollisionMult(relSpeed, otherMass);
    const collisionMult = isProjectile
      ? 1.05
      : blk.material === 'glass'
        ? 0.95
        : blk.material === 'steel'
          ? 0.1
          : blk.material === 'prop'
            ? 0.24
            : blk.material === 'brick'
              ? rawColMult
              : Math.min(0.38, rawColMult);
    const dmg = calculateImpactDamage(relSpeed, otherMass, mat.damageResist) * collisionMult;
    if (dmg >= 4) {
      this.damageBlock(blk, Math.round(dmg), contactPt);
    }
  }

  private damageNeighborFromDebris(
    neighborId: string,
    debrisBody: Matter.Body,
    relSpeed: number
  ): void {
    const nbr = this.neighbors.get(neighborId);
    if (!nbr || !nbr.alive || nbr.impactDmgCooldown > 0) return;

    const debVel = Matter.Body.getVelocity(debrisBody);
    const isOverhead = debrisBody.position.y < nbr.body.position.y - 4 && debVel.y > 1.2;
    const raw = Math.round((relSpeed - 2.8) * (isOverhead ? 7.2 : 4.5));
    const resist = (nbr.passiveId === 'hard_hat' ? 0.6 : 1.0) * (nbr.bracedTurns > 0 ? 0.5 : 1.0);
    const dmg = Math.min(34, Math.round(raw * resist));
    if (dmg >= 6) {
      nbr.impactDmgCooldown = 0.08;
      const pushDir = nbr.body.position.x >= debrisBody.position.x ? 1 : -1;
      nbr.tiltVel += pushDir * Math.min(4.0, relSpeed * 0.45);
      nbr.squash = Math.min(0.26, nbr.squash + 0.14);
      this.damageNeighbor(neighborId, dmg, dmg >= 18 ? 'BONK!' : undefined);
    }
  }

  private damageNeighborFromCollision(
    neighborId: string,
    otherBody: Matter.Body,
    otherKind: 'block' | 'neighbor' | 'projectile' | 'debris' | 'ground',
    relSpeed: number
  ): void {
    const nbr = this.neighbors.get(neighborId);
    if (!nbr || !nbr.alive) return;

    const landedBlock = otherKind === 'block' ? this.blocks.get(otherBody.label) : undefined;
    const landedOnCouch = landedBlock?.propKind === 'couch';

    // HUMAN BOWLING COMEDY:
    // 1. Flung alive neighbor crashing through a glass window at relSpeed >= 6.5!
    if (
      otherKind === 'block' &&
      landedBlock &&
      landedBlock.material === 'glass' &&
      !landedBlock.isStatic &&
      relSpeed >= 6.5
    ) {
      const nVel = Matter.Body.getVelocity(nbr.body);
      const hitPt = { x: landedBlock.body.position.x, y: landedBlock.body.position.y };
      this.spawnBlockDebris(landedBlock, hitPt, { x: nVel.x * 0.45, y: nVel.y * 0.45 });
      this.removeBlock(landedBlock.id);
      Matter.Body.setVelocity(nbr.body, { x: nVel.x * 0.78, y: nVel.y * 0.78 });
      this.pushEvent({
        type: 'neighbor_glass_crash',
        x: hitPt.x,
        y: hitPt.y,
        neighborId: nbr.id,
        team: nbr.team,
        intensity: 1.15,
        text: 'CRASH!',
        color: '#bae6fd',
      });
      this.damageNeighbor(nbr.id, 10, 'GLASS CRASH!');
      return;
    }

    // 2. Flung alive neighbor colliding with interactive props (TNT, grill, TV, crate, stash) at relSpeed >= 5.5!
    if (
      otherKind === 'block' &&
      landedBlock &&
      !landedBlock.isStatic &&
      relSpeed >= 5.5 &&
      (landedBlock.propKind === 'tnt' ||
        landedBlock.propKind === 'gas_grill' ||
        landedBlock.propKind === 'tv' ||
        landedBlock.propKind === 'arcade' ||
        landedBlock.propKind === 'bonus_crate' ||
        landedBlock.propKind === 'firework_stash' ||
        landedBlock.propKind === 'lantern')
    ) {
      this.damageBlock(landedBlock, 35, nbr.body.position);
    }

    // Falling onto ground OR plummeting onto a lower floor/rubble slab both count as lethal fall-slams!
    const isFloorFallSlam =
      otherKind === 'block' &&
      otherBody.position.y > nbr.body.position.y + 8 &&
      nbr.preStepVy > 3.4;
    const isGroundSlam = otherKind === 'ground' || isFloorFallSlam;

    // 3. Bouncy Couch: 75% fall cushion + comedic upward trampoline rebound!
    if (landedOnCouch && (relSpeed >= 3.2 || nbr.preStepVy >= 3.2)) {
      this.wakeBody(nbr.body);
      const nVel = Matter.Body.getVelocity(nbr.body);
      Matter.Body.setVelocity(nbr.body, {
        x: nVel.x * 0.85,
        y: -9.5,
      });
      nbr.squash = Math.min(0.32, nbr.squash + 0.2);
      this.pushEvent({
        type: 'couch_bounce',
        x: nbr.body.position.x,
        y: nbr.body.position.y + 14,
        intensity: 0.9,
        text: 'BOING!',
        color: COUCH_BOUNCE.color,
      });
    } else if (isGroundSlam && nbr.preStepVy > 2.0) {
      nbr.squash = Math.min(0.32, nbr.squash + Math.min(0.26, nbr.preStepVy * 0.036));
    } else if (otherKind === 'block' && relSpeed > 1.75) {
      const pushDir = nbr.body.position.x >= otherBody.position.x ? 1 : -1;
      nbr.tiltVel += pushDir * Math.min(5.0, relSpeed * 0.5);
      nbr.squash = Math.min(0.28, nbr.squash + 0.12);
    }

    if (nbr.impactDmgCooldown > 0) return;

    // Overhead crush: a falling or tipping structural block slamming down onto the neighbor from above!
    const otherVel = Matter.Body.getVelocity(otherBody);
    const otherAngVel = Matter.Body.getAngularVelocity(otherBody);
    const isOverheadCrush =
      otherKind === 'block' &&
      otherBody.position.y < nbr.body.position.y - 4 &&
      (otherVel.y > 0.75 || Math.abs(otherAngVel) > 0.04);

    const effectiveSpeed = isGroundSlam ? Math.max(relSpeed, nbr.preStepVy) : relSpeed;
    let dmg = Math.round(calculateNeighborImpactDamage(effectiveSpeed, otherBody.mass, isOverheadCrush, isGroundSlam));
    if (isGroundSlam && landedOnCouch) {
      dmg = Math.round(dmg * COUCH_BOUNCE.neighborFallReduction);
    }
    if (isOverheadCrush && nbr.passiveId === 'hard_hat') {
      dmg = Math.round(dmg * 0.6);
    }
    if ((isOverheadCrush || isGroundSlam) && nbr.bracedTurns > 0) {
      dmg = Math.round(dmg * 0.5);
    }
    if (dmg >= 5) {
      nbr.impactDmgCooldown = 0.055;
      if (isOverheadCrush) {
        nbr.squash = 0.34;
      }
      const callout = isOverheadCrush && dmg >= 18 ? 'CRUSHED!' : isGroundSlam && dmg >= 18 ? 'SPLAT!' : undefined;
      this.damageNeighbor(neighborId, dmg, callout);
    }
  }

  private spawnBlockDebris(blk: BlockEntity, originPt: Vec2, biasVel?: Vec2): void {
    if (this.config.ambientPreview || this.settleGrace > 0) return;

    const mat = MATERIAL_PROPS[blk.material];
    const fill =
      blk.material === 'brick'
        ? blk.team === 'left'
          ? '#bd5442'
          : '#5f6f87'
        : blk.material === 'roof'
          ? TEAM_META[blk.team].roofColor
          : blk.material === 'glass'
            ? '#bae6fd'
            : blk.propKind === 'tnt' || blk.propKind === 'gas_grill'
              ? '#dc2626'
              : blk.propKind === 'bonus_crate'
                ? '#facc15'
                : blk.propKind === 'rolling_boulder'
                  ? '#78716c'
                  : mat.fill;
    const stroke = blk.material === 'glass' ? '#38bdf8' : mat.stroke;

    const chunkCount = blk.material === 'glass' ? 5 : 4;
    for (let i = 0; i < chunkCount; i++) {
      // Cap active rigid-body rubble to 64 pieces (FIFO ring eviction) for rich cascades at silky 120fps
      while (this.debris.length >= 64) {
        const oldest = this.debris.shift();
        if (oldest) {
          Matter.Composite.remove(this.world, oldest.body);
          this.bodyLookup.delete(oldest.body.id);
          this.prevPos.delete(oldest.id);
        }
      }

      const id = `deb_${this.nextEntityUid++}`;
      const cw =
        blk.material === 'glass'
          ? 8 + this.matchRng() * 8
          : Math.max(9, Math.min(26, Math.max(blk.w, blk.h) * 0.24 * (0.75 + this.matchRng() * 0.5)));
      const ch =
        blk.material === 'glass'
          ? 5 + this.matchRng() * 6
          : Math.max(7, Math.min(14, Math.min(blk.w, blk.h) * (0.55 + this.matchRng() * 0.35)));

      const spreadX = (this.matchRng() - 0.5) * Math.min(blk.w * 0.7, 46);
      const spreadY = (this.matchRng() - 0.5) * Math.min(blk.h * 0.7, 46);
      const sx = blk.body.position.x + spreadX;
      const sy = Math.min(GROUND_Y - ch, blk.body.position.y + spreadY);

      const body = Matter.Bodies.rectangle(sx, sy, cw, ch, {
        density: mat.density * 0.65,
        friction: mat.friction,
        restitution: Math.min(0.45, mat.restitution + 0.14),
        frictionAir: 0.01,
        angle: blk.body.angle + (this.matchRng() - 0.5) * 0.7,
        chamfer: { radius: 1.5 },
        collisionFilter: {
          category: CAT_DEBRIS,
          mask: CAT_GROUND | CAT_LEFT_HOUSE | CAT_RIGHT_HOUSE | CAT_DEBRIS,
        },
        label: id,
      });

      const blkVel = Matter.Body.getVelocity(blk.body);
      const outDx = sx - originPt.x;
      const outDy = sy - originPt.y;
      const outDist = Math.max(1, Math.hypot(outDx, outDy));
      const kick = 3.2 + this.matchRng() * 4.8;
      const vx =
        blkVel.x +
        (biasVel ? biasVel.x : (outDx / outDist) * kick) +
        (this.matchRng() - 0.5) * 3.2;
      const vy =
        blkVel.y +
        (biasVel ? biasVel.y : (outDy / outDist) * kick - 2.6) -
        this.matchRng() * 2.4;

      Matter.Body.setVelocity(body, { x: vx, y: vy });
      Matter.Body.setAngularVelocity(body, (this.matchRng() - 0.5) * 0.42);
      Matter.Composite.add(this.world, body);

      const maxLife = 2.6 + this.matchRng() * 1.1;
      this.debris.push({
        id,
        team: blk.team,
        material: blk.material,
        w: cw,
        h: ch,
        life: maxLife,
        maxLife,
        fill,
        stroke,
        body,
      });
      this.bodyLookup.set(body.id, { kind: 'debris', id });
      this.prevPos.set(id, { x: sx, y: sy, angle: body.angle });
    }
  }

  private triggerTvShortCircuit(origin: Vec2, sourceId: string): void {
    const zapRange = TV_SHORT_CIRCUIT.radius;
    let arcsLeft = TV_SHORT_CIRCUIT.maxArcs;
    let emitted = false;

    const nearbyNeighbors = Array.from(this.neighbors.values())
      .filter((n) => n.alive)
      .map((n) => ({
        nbr: n,
        dist: Math.hypot(n.body.position.x - origin.x, n.body.position.y - origin.y),
      }))
      .filter((item) => item.dist <= zapRange)
      .sort((a, b) => a.dist - b.dist);

    for (const item of nearbyNeighbors) {
      if (arcsLeft <= 0) break;
      arcsLeft -= 1;
      emitted = true;
      this.pushEvent({
        type: 'tv_zap',
        x: origin.x,
        y: origin.y,
        targetX: item.nbr.body.position.x,
        targetY: item.nbr.body.position.y - 10,
        intensity: 1.05,
        text: TV_SHORT_CIRCUIT.label,
        color: TV_SHORT_CIRCUIT.color,
      });
      this.damageNeighbor(item.nbr.id, TV_SHORT_CIRCUIT.neighborDamage, 'ZAP!');
    }

    if (arcsLeft > 0) {
      const nearbyProps = Array.from(this.blocks.values())
        .filter(
          (b) =>
            b.id !== sourceId &&
            !b.isStatic &&
            (b.material === 'glass' ||
              b.propKind === 'tnt' ||
              b.propKind === 'gas_grill' ||
              b.propKind === 'firework_stash')
        )
        .map((b) => ({
          blk: b,
          dist: Math.hypot(b.body.position.x - origin.x, b.body.position.y - origin.y),
        }))
        .filter((item) => item.dist <= zapRange && item.dist > 6)
        .sort((a, b) => a.dist - b.dist);

      for (const item of nearbyProps) {
        if (arcsLeft <= 0 || !this.blocks.has(item.blk.id)) break;
        arcsLeft -= 1;
        emitted = true;
        this.pushEvent({
          type: 'tv_zap',
          x: origin.x,
          y: origin.y,
          targetX: item.blk.body.position.x,
          targetY: item.blk.body.position.y,
          intensity: 0.95,
          color: TV_SHORT_CIRCUIT.color,
        });
        this.damageBlock(item.blk, TV_SHORT_CIRCUIT.propDamage, origin);
      }
    }

    if (!emitted) {
      this.pushEvent({
        type: 'tv_zap',
        x: origin.x,
        y: origin.y,
        intensity: 0.9,
        text: TV_SHORT_CIRCUIT.label,
        color: TV_SHORT_CIRCUIT.color,
      });
    }
    // Conduct TV/Arcade short-circuit discharge through any nearby Steel structural grid!
    this.triggerSteelElectricGrid(origin, 95);
  }

  private damageBlock(blk: BlockEntity, amount: number, impactPoint?: Vec2): void {
    if (blk.isStatic || amount <= 0 || !this.blocks.has(blk.id)) return;
    if (blk.tntFuse !== undefined && blk.tntFuse > 0) return; // Already sizzling toward detonation!
    if (blk.grillFuse !== undefined && blk.grillFuse > 0) return; // Already leaking propane toward detonation!
    if ((blk.boilerFuse !== undefined && blk.boilerFuse > 0) || blk.boilerLaunching) return; // Already pressurizing/launching!

    blk.hp -= amount;
    blk.hitFlash = 0.12;
    const pos = { x: blk.body.position.x, y: blk.body.position.y };

    // Release ceiling-hung chandelier hook if the chandelier itself is struck!
    if (blk.propKind === 'chandelier' && amount >= 8) {
      this.releaseChandelierHook(blk.id);
    }

    // Interactive TV / Arcade short-circuit sparks on significant hit OR destruction!
    if (
      isElectricProp(blk.propKind) &&
      !blk.tvZapped &&
      !this.config.ambientPreview &&
      (amount >= 10 || blk.hp <= 0)
    ) {
      blk.tvZapped = true;
      this.turnPropsTriggered += 1;
      this.triggerTvShortCircuit(pos, blk.id);
    }

    if (blk.hp > 0) {
      if (blk.loadBearing && blk.hp / Math.max(1, blk.maxHp) < 0.48) {
        blk.criticalWeak = true;
      }
      return;
    }

    const overkill = -blk.hp;
    const hitPt = impactPoint ?? pos;
    const isTnt = blk.propKind === 'tnt';
    const isGrill = blk.propKind === 'gas_grill';
    const isBoiler = blk.propKind === 'steam_boiler';

    const blkVel = Matter.Body.getVelocity(blk.body);

    // STAGGERED TNT CHAIN-REACTION IGNITION:
    if (isTnt && !this.config.ambientPreview) {
      blk.hp = 1;
      blk.tntFuse = 0.085 + this.matchRng() * 0.055;
      this.wakeBody(blk.body);
      Matter.Body.setVelocity(blk.body, {
        x: blkVel.x + (this.matchRng() - 0.5) * 1.4,
        y: Math.min(blkVel.y, -2.4),
      });
      this.pushEvent({
        type: 'tnt_ignite',
        x: pos.x,
        y: pos.y - blk.h * 0.4,
        intensity: 1.0,
        color: '#facc15',
      });
      return;
    }

    // BACKYARD PROPANE GAS GRILL IGNITION:
    if (isGrill && !this.config.ambientPreview) {
      blk.hp = 1;
      blk.grillFuse = GAS_GRILL_BLAST.fuseMin + this.matchRng() * GAS_GRILL_BLAST.fuseJitter;
      this.wakeBody(blk.body);
      Matter.Body.setVelocity(blk.body, {
        x: blkVel.x + (this.matchRng() - 0.5) * 1.2,
        y: Math.min(blkVel.y, -2.0),
      });
      this.pushEvent({
        type: 'grill_ignite',
        x: pos.x,
        y: pos.y - blk.h * 0.4,
        intensity: 1.0,
        text: 'GAS LEAK!',
        color: GAS_GRILL_BLAST.color,
      });
      return;
    }

    // PRESSURIZED STEAM BOILER LAUNCH:
    if (isBoiler && !this.config.ambientPreview) {
      blk.hp = 1;
      blk.boilerFuse = 0.18;
      this.wakeBody(blk.body);
      Matter.Body.setVelocity(blk.body, {
        x: blkVel.x * 0.3,
        y: -1.8,
      });
      this.pushEvent({
        type: 'boiler_launch',
        x: pos.x,
        y: pos.y - blk.h * 0.4,
        intensity: 1.05,
        text: 'STEAM BOILER!',
        color: '#38bdf8',
      });
      return;
    }

    // MULTI-STAGE DYNAMIC RIGID-BODY BEAM FRACTURE (up to 2 cascading splits!):
    if (
      !isTnt &&
      !isGrill &&
      blk.fractureDepth < 2 &&
      blk.propKind === undefined &&
      (blk.material === 'wood' || blk.material === 'brick' || blk.material === 'roof') &&
      overkill < blk.maxHp * (blk.fractureDepth === 0 ? 0.82 : 0.65) &&
      this.settleGrace <= 0 &&
      !this.config.ambientPreview
    ) {
      const pieces = computeBeamFracture(
        {
          x: pos.x,
          y: pos.y,
          w: blk.w,
          h: blk.h,
          angle: blk.body.angle,
          vx: blkVel.x,
          vy: blkVel.y,
          angularVelocity: Matter.Body.getAngularVelocity(blk.body),
        },
        hitPt,
        blk.fractureDepth
      );

      if (pieces) {
        const blockCategory =
          blk.isLandscape || blk.isNeutral
            ? CAT_GROUND
            : blk.team === 'left'
              ? CAT_LEFT_HOUSE
              : CAT_RIGHT_HOUSE;
        const mat = MATERIAL_PROPS[blk.material];
        const nextDepth = blk.fractureDepth + 1;
        // Cap fractured sub-beam HP budget so snapping a beam never inflates house integrityPct upward!
        const subHp = Math.max(22, Math.round(blk.maxHp * (nextDepth === 1 ? 0.28 : 0.24)));
        this.removeBlock(blk.id);

        for (const spec of pieces) {
          const subId = `blk_${blk.team}_${this.nextEntityUid++}`;
          const subBody = Matter.Bodies.rectangle(spec.x, spec.y, spec.w, spec.h, {
            density: mat.density,
            friction: mat.friction,
            frictionStatic: 0.95,
            restitution: mat.restitution,
            frictionAir: 0.008,
            angle: spec.angle,
            chamfer: { radius: 2 },
            collisionFilter: { category: blockCategory, mask: CAT_ALL },
            label: subId,
          });
          Matter.Body.setVelocity(subBody, { x: spec.vx, y: spec.vy });
          Matter.Body.setAngularVelocity(subBody, spec.angularVelocity);
          Matter.Composite.add(this.world, subBody);
          this.blocks.set(subId, {
            id: subId,
            team: blk.team,
            material: blk.material,
            style: blk.style,
            isLandscape: blk.isLandscape,
            isNeutral: blk.isNeutral,
            w: spec.w,
            h: spec.h,
            hp: subHp,
            maxHp: subHp,
            hitFlash: 0.12,
            fractured: true,
            fractureDepth: nextDepth,
            fractureSide: spec.fractureSide,
            stress: 0.32,
            fatigue: 0,
            restX: spec.x,
            restY: spec.y,
            wasDisturbed: true,
            body: subBody,
          });
          this.bodyLookup.set(subBody.id, { kind: 'block', id: subId });
          this.prevPos.set(subId, { x: spec.x, y: spec.y, angle: spec.angle });
        }

        this.structureVersion += 1;
        this.pushEvent({
          type: 'beam_snap',
          x: hitPt.x,
          y: hitPt.y,
          intensity: nextDepth === 1 ? 1.0 : 0.78,
        });
        return;
      }
    }

    const destroyedPropKind = blk.propKind;
    const destroyedTeam = blk.team;
    const wasNeutralOrLand = Boolean(blk.isNeutral || blk.isLandscape);
    const wasChandelierDropped = Boolean(blk.chandelierDropped);
    const wasGlacierIce = Boolean(
      blk.isLandscape && this.landscapeFeature === 'frozen_glacier' && blk.material === 'glass'
    );
    this.spawnBlockDebris(blk, hitPt);
    this.removeBlock(blk.id);

    // Release any ceiling-hung chandelier whose supporting ceiling slab just broke!
    for (const [chId, hook] of Array.from(this.chandelierHooks.entries())) {
      if (hook.ceilingBlockId === blk.id || chId === blk.id) {
        this.releaseChandelierHook(chId);
      }
    }

    if (wasGlacierIce) {
      for (const b of this.blocks.values()) {
        if (b.burning && Math.hypot(b.body.position.x - pos.x, b.body.position.y - pos.y) <= 280) {
          b.burning = false;
          b.burnTurnsLeft = 0;
          b.burnLiveTimer = 0;
        }
      }
    }

    if (!wasNeutralOrLand && this.settleGrace <= 0 && !this.config.ambientPreview) {
      this.turnBlocksBroken += 1;
      if (this.phase === 'flying' || this.phase === 'settling') {
        this.liveCombo = {
          blocks: this.turnBlocksBroken,
          props: this.turnPropsTriggered,
          damage: this.turnDamageDealt,
          kos: this.turnKoCount,
        };
        if (this.turnBlocksBroken > this.maxCollapseBlocks[this.activeTeam]) {
          this.maxCollapseBlocks[this.activeTeam] = this.turnBlocksBroken;
        }
      }
      if (this.turnBlocksBroken === 5 && !this.turnComboAnnounced) {
        this.turnComboAnnounced = true;
        this.addHype(this.activeTeam, 10, pos);
        this.pushEvent({
          type: 'damage_text',
          x: pos.x,
          y: pos.y - 36,
          text: `DEMOLITION x${this.turnBlocksBroken}!`,
          color: '#facc15',
        });
      } else if (this.turnBlocksBroken === 10 || this.turnBlocksBroken === 16) {
        this.addHype(this.activeTeam, 12, pos);
        this.pushEvent({
          type: 'trick_shot',
          x: pos.x,
          y: pos.y - 44,
          team: this.activeTeam,
          intensity: 1.35,
          count: this.turnBlocksBroken,
          text: this.turnBlocksBroken >= 16 ? 'TOTAL COLLAPSE!' : 'HOUSE WRECKER!',
          color: '#f97316',
        });
      }
    }

    const evtType =
      blk.material === 'steel'
        ? 'steel_ricochet'
        : blk.material === 'glass'
          ? 'shatter'
          : blk.material === 'brick' || blk.material === 'roof'
            ? 'brick_break'
            : 'wood_break';
    this.pushEvent({
      type: evtType,
      x: pos.x,
      y: pos.y,
      intensity: 0.85,
    });

    // Hybrid Fire: explosive props & oil lanterns ignite nearby flammable wood/roof/furniture!
    if (!this.config.ambientPreview && (shouldPropIgniteOnDestroy(destroyedPropKind) || destroyedPropKind === 'lantern')) {
      this.igniteBlocksNear(pos, FIRE_SPREAD_RADIUS);
    }

    // Reactive Architectural House Surprises & Golden Bonus Crates!
    if (!this.config.ambientPreview && destroyedPropKind) {
      if (destroyedPropKind === 'bonus_crate') {
        const earner = this.activeTeam;
        this.cratesBroken[earner] += 1;
        this.turnPropsTriggered += 1;
        this.tacticalTokens[earner] = Math.min(3, this.tacticalTokens[earner] + 1);
        this.addHype(earner, 12, pos);
        this.pushEvent({
          type: 'crate_break',
          x: pos.x,
          y: pos.y,
          team: earner,
          intensity: 1.2,
          text: 'BONUS CRATE!',
          color: '#facc15',
        });
        const ownAlive = Array.from(this.neighbors.values()).filter((n) => n.team === earner && n.alive).length;
        const rivalAlive = Array.from(this.neighbors.values()).filter((n) => n.team !== earner && n.alive).length;
        const reward = pickCratePowerUp(this.matchRng, {
          earningTeam: earner,
          aliveDiff: ownAlive - rivalAlive,
          lastPowerUp: this.lastCratePowerUp[earner],
          houseIntegrityPct: this.computeTeamIntegrityPct(earner),
        });
        this.lastCratePowerUp[earner] = reward;
        this.triggerPowerUp(earner, reward);
      } else if (destroyedPropKind === 'firework_stash') {
        this.turnPropsTriggered += 1;
        if (this.turnPropsTriggered >= 2) this.addHype(this.activeTeam, 15, pos);
        this.pushEvent({
          type: 'firework_stash_burst',
          x: pos.x,
          y: pos.y,
          intensity: 1.25,
          text: 'FIREWORK STASH!',
          color: '#f472b6',
        });
        const angles = [-2.55, -1.95, -1.2, -0.6];
        angles.forEach((a, idx) => {
          const spd = 16.0 + (idx % 2 === 1 ? 2.2 : 0);
          const rocket = this.spawnProjectile(
            'firework',
            this.activeTeam,
            { x: pos.x + Math.cos(a) * 18, y: pos.y + Math.sin(a) * 18 - 10 },
            { x: Math.cos(a) * spd, y: Math.sin(a) * spd },
            true,
            true
          );
          rocket.fuseRemaining = 0.78 + idx * 0.12;
          rocket.graceTicks = 4; // brief ceiling escape grace without ghosting across whole rooms
          rocket.variant = 'mini';
        });
      } else if (destroyedPropKind === 'bell') {
        this.turnPropsTriggered += 1;
        this.triggerBellGong(pos);
      } else if (destroyedPropKind === 'crystal') {
        this.turnPropsTriggered += 1;
        this.triggerCrystalChainLightning(pos, destroyedTeam);
      } else if (destroyedPropKind === 'chandelier') {
        this.turnPropsTriggered += 1;
        const shatterDmg = wasChandelierDropped ? 38 : 28;
        this.pushEvent({
          type: 'shatter',
          x: pos.x,
          y: pos.y,
          intensity: 1.3,
          text: 'CHANDELIER CRASH!',
          color: '#fef08a',
        });
        for (const nbr of this.neighbors.values()) {
          if (!nbr.alive) continue;
          const dx = Math.abs(nbr.body.position.x - pos.x);
          const dy = nbr.body.position.y - pos.y;
          if (dx < 96 && dy >= -24 && dy < 195) {
            this.damageNeighbor(nbr.id, shatterDmg, 'SHATTER!');
          }
        }
      } else if (destroyedPropKind === 'lantern') {
        this.turnPropsTriggered += 1;
        this.applyRadialExplosion(pos, 68, 16, 0.05, 'firework', {
          text: 'OIL FIRE!',
          color: '#fb923c',
        });
      } else if (destroyedPropKind === 'bookshelf') {
        this.turnPropsTriggered += 1;
        for (const nbr of this.neighbors.values()) {
          if (!nbr.alive) continue;
          if (Math.hypot(nbr.body.position.x - pos.x, nbr.body.position.y - pos.y) <= 78) {
            this.damageNeighbor(nbr.id, 16, 'BOOK BONK!');
          }
        }
      } else if (destroyedPropKind === 'clock') {
        this.turnPropsTriggered += 1;
        this.pushEvent({
          type: 'bell_gong',
          x: pos.x,
          y: pos.y,
          radius: 120,
          intensity: 0.9,
          text: 'CUCKOO CHIME!',
          color: '#fde047',
        });
        for (const otherBlk of Array.from(this.blocks.values())) {
          if (otherBlk.material === 'glass' && Math.hypot(otherBlk.body.position.x - pos.x, otherBlk.body.position.y - pos.y) <= 125) {
            this.damageBlock(otherBlk, 30, pos);
          }
        }
      }
    }
  }

  private igniteBlocksNear(origin: Vec2, radius = FIRE_SPREAD_RADIUS): void {
    const candidates = Array.from(this.blocks.values()).map((b) => ({
      id: b.id,
      x: b.body.position.x,
      y: b.body.position.y,
      w: b.w,
      h: b.h,
      material: b.material,
      propKind: b.propKind,
      isStatic: b.isStatic,
      burning: b.burning,
    }));
    const targets = findFireSpreadTargets([{ x: origin.x, y: origin.y }], candidates, radius);
    for (const t of targets.slice(0, 2)) {
      const targetBlk = this.blocks.get(t.targetId);
      if (targetBlk) {
        this.igniteBlock(targetBlk, undefined, true);
      }
    }
  }

  private triggerBellGong(origin: Vec2): void {
    const gongRadius = 205;
    this.wakeBodiesInRadius(origin, gongRadius + 60, true);
    this.pushEvent({
      type: 'bell_gong',
      x: origin.x,
      y: origin.y,
      radius: gongRadius,
      intensity: 1.25,
      text: 'CATHEDRAL GONG!',
      color: '#facc15',
    });

    for (const blk of Array.from(this.blocks.values())) {
      if (blk.isStatic || !this.blocks.has(blk.id)) continue;
      const dx = blk.body.position.x - origin.x;
      const dy = blk.body.position.y - origin.y;
      const dist = Math.hypot(dx, dy);
      if (dist > gongRadius || dist < 1) continue;
      const falloff = 1 - dist / gongRadius;
      const nx = dx / dist;
      const ny = dy / dist;
      if (blk.propKind === 'rolling_boulder' && !blk.boulderActive) {
        this.awakenRollingBoulder(blk);
      }
      const rattle = 0.11 * falloff * Math.min(2.4, blk.body.mass * 0.18);
      Matter.Body.applyForce(blk.body, blk.body.position, {
        x: nx * rattle,
        y: (ny - 0.18) * rattle,
      });
      if (blk.material === 'glass') {
        this.damageBlock(blk, Math.round(48 * falloff + 18), origin);
      } else if (blk.propKind === 'tnt' || blk.propKind === 'gas_grill' || blk.propKind === 'firework_stash') {
        this.damageBlock(blk, Math.round(30 * falloff + 12), origin);
      }
    }

    for (const nbr of this.neighbors.values()) {
      if (!nbr.alive) continue;
      const dx = nbr.body.position.x - origin.x;
      const dy = nbr.body.position.y - origin.y;
      const dist = Math.hypot(dx, dy);
      if (dist > gongRadius) continue;
      const falloff = 1 - dist / gongRadius;
      const pushDir = dx >= 0 ? 1 : -1;
      nbr.tiltVel += pushDir * (7.5 * falloff + 2.2);
      nbr.squash = Math.min(0.3, nbr.squash + 0.18 * falloff);
      Matter.Body.applyForce(nbr.body, nbr.body.position, {
        x: pushDir * 0.085 * falloff,
        y: -0.055 * falloff,
      });
      const dmg = Math.round(16 * falloff + 6);
      this.damageNeighbor(nbr.id, dmg, 'GONG!');
    }
  }

  private triggerCrystalChainLightning(origin: Vec2, crystalTeam: TeamId): void {
    const zapRange = 285;
    let zappedAny = false;
    let arcsLeft = 3;

    // Prioritize nearby alive neighbors first (especially defenders of the crystal's house)
    const nearbyNeighbors = Array.from(this.neighbors.values())
      .filter((n) => n.alive)
      .map((n) => ({
        nbr: n,
        dist: Math.hypot(n.body.position.x - origin.x, n.body.position.y - origin.y),
      }))
      .filter((item) => item.dist <= zapRange)
      .sort((a, b) => (a.nbr.team === crystalTeam ? -40 : 0) + a.dist - ((b.nbr.team === crystalTeam ? -40 : 0) + b.dist));

    for (const item of nearbyNeighbors) {
      if (arcsLeft <= 0) break;
      arcsLeft -= 1;
      zappedAny = true;
      this.pushEvent({
        type: 'crystal_zap',
        x: origin.x,
        y: origin.y,
        targetX: item.nbr.body.position.x,
        targetY: item.nbr.body.position.y - 10,
        intensity: 1.15,
        text: 'CHAIN ZAP!',
        color: '#38bdf8',
      });
      this.damageNeighbor(item.nbr.id, 18, 'ZAPPED!');
    }

    // Arc remaining bolts into nearby glass panes or explosive props!
    if (arcsLeft > 0) {
      const glassOrProps = Array.from(this.blocks.values())
        .filter(
          (b) =>
            !b.isStatic &&
            (b.material === 'glass' ||
              b.propKind === 'tnt' ||
              b.propKind === 'gas_grill' ||
              b.propKind === 'firework_stash')
        )
        .map((b) => ({
          blk: b,
          dist: Math.hypot(b.body.position.x - origin.x, b.body.position.y - origin.y),
        }))
        .filter((item) => item.dist <= zapRange && item.dist > 8)
        .sort((a, b) => a.dist - b.dist);

      for (const item of glassOrProps) {
        if (arcsLeft <= 0 || !this.blocks.has(item.blk.id)) break;
        arcsLeft -= 1;
        zappedAny = true;
        this.pushEvent({
          type: 'crystal_zap',
          x: origin.x,
          y: origin.y,
          targetX: item.blk.body.position.x,
          targetY: item.blk.body.position.y,
          intensity: 0.95,
          color: '#38bdf8',
        });
        this.damageBlock(item.blk, 65, origin);
      }
    }

    if (!zappedAny) {
      this.pushEvent({
        type: 'crystal_zap',
        x: origin.x,
        y: origin.y,
        intensity: 0.9,
        text: 'ARCANE SPARK!',
        color: '#38bdf8',
      });
    }
    this.triggerSteelElectricGrid(origin, 105);
  }

  private damageNeighbor(neighborId: string, amount: number, label?: string): void {
    const nbr = this.neighbors.get(neighborId);
    if (!nbr || !nbr.alive || amount <= 0) return;

    let incoming = Math.round(amount);
    if (nbr.shieldHp > 0 && label !== 'RING OUT!') {
      const blocked = Math.min(nbr.shieldHp, incoming);
      nbr.shieldHp -= blocked;
      incoming -= blocked;
      nbr.hitFlash = Math.max(nbr.hitFlash, 0.55);
      this.pushEvent({
        type: 'shield_block',
        x: nbr.body.position.x,
        y: nbr.body.position.y - 24,
        team: nbr.team,
        intensity: nbr.shieldHp === 0 ? 1.15 : 0.85,
        text: nbr.shieldHp === 0 ? 'SHIELD BROKEN!' : `SHIELD -${blocked}`,
        color: '#38bdf8',
      });
      if (incoming <= 0) return;
    }

    const clamped = Math.min(nbr.hp, incoming);
    nbr.hp -= clamped;
    nbr.hitFlash = 1.0;
    nbr.squash = Math.min(0.3, nbr.squash + 0.14);

    // Track accidental friendly fire / self-damage & live combo damage!
    if (this.phase === 'flying' || this.phase === 'settling') {
      if (nbr.team === this.activeTeam) {
        this.selfDamage[this.activeTeam] += clamped;
      } else {
        this.turnDamageDealt += clamped;
        this.liveCombo = {
          blocks: this.turnBlocksBroken,
          props: this.turnPropsTriggered,
          damage: this.turnDamageDealt,
          kos: this.turnKoCount,
        };
      }
    }

    this.pushEvent({
      type: 'damage_text',
      x: nbr.body.position.x,
      y: nbr.body.position.y - 26,
      text: label ? `${label} -${clamped}` : `-${clamped}`,
      color: label ? '#f97316' : '#ef4444',
    });

    if (nbr.hp <= 0) {
      nbr.hp = 0;
      nbr.alive = false;
      nbr.koTimer = 1.25;
      nbr.body.collisionFilter.mask = CAT_GROUND;
      this.wakeBody(nbr.body);
      Matter.Body.setInertia(nbr.body, 900);
      Matter.Body.setAngle(nbr.body, nbr.tiltAngle);
      const spinDir = nbr.team === 'left' ? -1 : 1;
      const curVel = Matter.Body.getVelocity(nbr.body);
      Matter.Body.setAngularVelocity(nbr.body, nbr.tiltVel * 0.04 + spinDir * 0.28);
      Matter.Body.setVelocity(nbr.body, {
        x: curVel.x * 0.55 + spinDir * 4.8,
        y: Math.min(-7.5, curVel.y - 6.8),
      });
      this.pushEvent({
        type: 'ko',
        x: nbr.body.position.x,
        y: nbr.body.position.y,
        team: nbr.team,
        text: `${nbr.name} KO!`,
        color: '#f59e0b',
      });

      this.turnKoCount += 1;
      const attackerTeam: TeamId = nbr.team === 'left' ? 'right' : 'left';
      if (label === 'CRUSHED!' || label === 'SQUISHED!') {
        this.crushKos[attackerTeam] += 1;
        this.addHype(attackerTeam, 15, nbr.body.position);
      } else if (nbr.team !== this.activeTeam) {
        this.addHype(this.activeTeam, 12, nbr.body.position);
      }
      // Comeback Hype for losing an ally!
      this.addHype(nbr.team, 18, nbr.body.position);

      if (this.phase === 'flying' || this.phase === 'settling') {
        this.liveCombo = {
          blocks: this.turnBlocksBroken,
          props: this.turnPropsTriggered,
          damage: this.turnDamageDealt,
          kos: this.turnKoCount,
        };
      }

      // Medic Chef passive: scoring a rival KO heals lowest-HP ally +12 HP!
      const shooter = this.neighbors.get(this.activeNeighborId);
      if (
        shooter &&
        shooter.alive &&
        shooter.team !== nbr.team &&
        shooter.passiveId === 'medic_chef'
      ) {
        const injuredAllies = Array.from(this.neighbors.values())
          .filter((a) => a.team === shooter.team && a.alive && a.hp < a.maxHp)
          .sort((a, b) => a.hp - b.hp);
        if (injuredAllies.length > 0) {
          const healed = injuredAllies[0];
          const gain = Math.min(12, healed.maxHp - healed.hp);
          healed.hp += gain;
          this.pushEvent({
            type: 'damage_text',
            x: healed.body.position.x,
            y: healed.body.position.y - 32,
            team: healed.team,
            text: `+${gain} SOUP HEAL!`,
            color: '#10b981',
          });
        }
      }

      if (this.turnKoCount >= 2) {
        this.pushEvent({
          type: 'trick_shot',
          x: nbr.body.position.x,
          y: nbr.body.position.y - 54,
          team: this.activeTeam,
          count: this.turnKoCount,
          intensity: 1.4,
          text: this.turnKoCount === 2 ? 'DOUBLE KO!' : `MULTI KO x${this.turnKoCount}!`,
          color: '#facc15',
        });
      }

      // Check Last Stand (dropping to 1 survivor in >=2v2) & Comeback Kid tracking!
      const teamAll = Array.from(this.neighbors.values()).filter((n) => n.team === nbr.team);
      const teamAlive = teamAll.filter((n) => n.alive);
      const rivalAliveCount = Array.from(this.neighbors.values()).filter((n) => n.team !== nbr.team && n.alive).length;
      if (rivalAliveCount - teamAlive.length >= 2) {
        this.trailedByTwo[nbr.team] = true;
      }
      if (teamAll.length >= 2 && teamAlive.length === 1 && !teamAlive[0].lastStandActive && !this.config.ambientPreview) {
        const last = teamAlive[0];
        last.lastStandActive = true;
        last.shieldHp = Math.min(60, last.shieldHp + 20);
        this.pushEvent({
          type: 'last_stand',
          x: last.body.position.x,
          y: last.body.position.y - 26,
          neighborId: last.id,
          team: last.team,
          intensity: 1.35,
          text: 'LAST STAND! +20 SHIELD!',
          color: '#f59e0b',
        });
        this.emitSpeechBark(last.id, "IT'S UP TO ME!", '#fde047');
      }

      // Defensive guard: if a late collapse/storm kills a neighbor during aiming/ai_thinking
      if ((this.phase === 'aiming' || this.phase === 'ai_thinking') && !this.config.ambientPreview) {
        const winner = this.checkVictoryNow();
        if (winner) {
          this.finishMatch(winner);
        } else if (nbr.id === this.activeNeighborId) {
          this.refreshLoadBearingClassification();
          this.selectNextActiveNeighbor(this.activeTeam);
          if (this.phase === 'ai_thinking') {
            this.prepareAiTurn();
          }
        }
      }
    }
  }

  private triggerHolyChoir(proj: ProjectileEntity): void {
    if (proj.variant === 'singing' || proj.detonated) return;
    proj.variant = 'singing';
    proj.abilityUsed = true;
    proj.abilityChargesLeft = 0;
    proj.armedToExplode = true;
    proj.fuseRemaining = 1.05;
    const curVel = Matter.Body.getVelocity(proj.body);
    Matter.Body.setVelocity(proj.body, { x: curVel.x * 0.25, y: curVel.y * 0.25 });
    this.pushEvent({
      type: 'hallelujah',
      x: proj.body.position.x,
      y: proj.body.position.y - 24,
      intensity: 1.3,
      weapon: 'holy',
      text: 'HALLELUJAH!',
      color: '#fde047',
    });
  }

  private summonConcreteDonkey(dropX: number, team: TeamId, boosted = false): void {
    const clampedX = Math.max(120, Math.min(WORLD_WIDTH - 120, dropX));
    const spawnY = computeSkyDropAltitude(this.getMinStructureTopY(), 140);
    const id = `proj_${this.nextEntityUid++}`;
    const radius = 38;
    const body = Matter.Bodies.circle(clampedX, spawnY, radius, {
      density: 0.032,
      restitution: 0.25,
      friction: 0.15,
      frictionAir: 0.001,
      inertia: Infinity,
      sleepThreshold: Infinity,
      collisionFilter: { category: CAT_PROJECTILE, mask: CAT_ALL & ~CAT_DEBRIS },
      label: id,
    });
    Matter.Body.setVelocity(body, { x: 0, y: 19 });
    Matter.Composite.add(this.world, body);

    const entity: ProjectileEntity = {
      id,
      weapon: 'donkey',
      team,
      radius,
      fuseRemaining: 6.5,
      abilityUsed: true,
      abilityChargesLeft: 0,
      bounces: 0,
      armedToExplode: true,
      variant: 'donkey',
      donkeyTargetX: clampedX,
      donkeySmashes: 0,
      smashCooldown: 0,
      isMini: false,
      boosted,
      age: 0,
      hasHit: false,
      detonated: false,
      exitedOwnHouse: true,
      preStepVx: 0,
      preStepVy: 19,
      preStepOmega: 0,
      body,
    };
    this.projectiles.set(id, entity);
    this.bodyLookup.set(body.id, { kind: 'projectile', id });
    this.prevPos.set(id, { x: clampedX, y: spawnY, angle: 0 });

    this.pushEvent({
      type: 'donkey_call',
      x: clampedX,
      y: Math.min(160, spawnY + 210),
      intensity: 1.4,
      weapon: 'donkey',
      text: 'CONCRETE DONKEY!',
      color: '#e2e8f0',
    });
  }

  private detonateProjectile(proj: ProjectileEntity): void {
    if (proj.detonated) return;
    proj.detonated = true;
    const spec = WEAPONS[proj.weapon];
    const origin = { x: proj.body.position.x, y: proj.body.position.y };
    const boostMult = !proj.isMini && proj.weapon === 'firework' && proj.abilityUsed ? 1.14 : 1.0;
    const miniMult = proj.isMini
      ? proj.weapon === 'banana'
        ? 0.8
        : proj.weapon === 'firework'
          ? 0.58
          : 0.76
      : 1.0;
    const powerRadiusMult = proj.boosted ? 1.22 : 1.0;
    const powerDmgMult = proj.boosted ? 1.45 : 1.0;
    const powerForceMult = proj.boosted ? 1.2 : 1.0;
    const activeShooter = this.neighbors.get(this.activeNeighborId);
    const lastStandMult =
      activeShooter && activeShooter.team === proj.team && activeShooter.lastStandActive ? 1.15 : 1.0;
    const isBackstab = proj.weapon === 'boomerang' && proj.variant === 'returning';
    const backstabMult = isBackstab ? BOOMERANG_BACKSTAB_MULT : 1.0;
    const suddenDeathDmgMult = this.suddenDeathActive ? 1 + 0.15 * this.suddenDeathLevel : 1.0;
    const radius = spec.explosionRadius * miniMult * boostMult * powerRadiusMult;
    const maxDamage =
      spec.explosionDamage *
      miniMult *
      boostMult *
      powerDmgMult *
      lastStandMult *
      backstabMult *
      suddenDeathDmgMult;
    const maxForce = spec.explosionForce * miniMult * boostMult * powerForceMult;

    const calloutMap: Partial<Record<WeaponId, { text: string; color: string }>> = {
      cow: { text: 'MEGA MOO-BOOM!', color: '#fef08a' },
      sniper: { text: 'AP CRACK!', color: '#f87171' },
      bird: { text: 'SQUAWK-BOOM!', color: '#7dd3fc' },
      cannon: { text: 'KABOOM!', color: '#f97316' },
      boulder: { text: 'ROCKSLIDE!', color: '#cbd5e1' },
      babzooka: { text: proj.afterburner ? 'ARMOR BUSTER!' : 'BABZOOKA BOOM!', color: '#fb923c' },
      firework: { text: proj.abilityUsed ? 'MEGA STARBURST!' : 'STARBURST!', color: '#f472b6' },
      mole: { text: 'MOLE BOOM!', color: '#f59e0b' },
      boomerang: { text: isBackstab ? 'BACKSTAB SLAM!' : 'BOOMERANG SLAM!', color: '#10b981' },
      magnet: { text: 'VORTEX BURST!', color: '#a855f7' },
      banana: { text: 'BANANA SPLIT!', color: '#fde047' },
      holy: { text: 'HALLELUJAH BOOM!', color: '#fef08a' },
      donkey: { text: 'DONKEY QUAKE!', color: '#e2e8f0' },
    };
    const callout = !proj.isMini ? calloutMap[proj.weapon] : undefined;

    this.applyRadialExplosion(origin, radius, maxDamage, maxForce, proj.weapon, callout, {
      afterburner: proj.afterburner,
      backstab: isBackstab,
    });

    // Hybrid Fire: fiery main weapons ignite adjacent flammable wood/roof/furniture (never spam-igniting from 4x mini stash rockets!)
    if (!this.config.ambientPreview && !proj.isMini && shouldWeaponIgnite(proj.weapon)) {
      this.igniteBlocksNear(origin, Math.min(FIRE_SPREAD_RADIUS, radius * 0.6));
    }

    // Worms W.M.D Banana Bomb spawns 5 hyper-bouncy explosive mini-bananas!
    if (proj.weapon === 'banana' && !proj.isMini) {
      this.pushEvent({
        type: 'banana_split',
        x: origin.x,
        y: origin.y,
        intensity: 1.1,
        weapon: 'banana',
      });
      const parentVel = Matter.Body.getVelocity(proj.body);
      const carryVx = Math.max(-6, Math.min(6, parentVel.x * 0.35));
      const fanAngles = [-2.45, -2.02, -1.57, -1.12, -0.69];
      fanAngles.forEach((a, idx) => {
        const sp = 11.5 + (idx % 2) * 3.2;
        const mini = this.spawnProjectile(
          'banana',
          proj.team,
          { x: origin.x + Math.cos(a) * 18, y: origin.y + Math.sin(a) * 18 - 8 },
          { x: Math.cos(a) * sp + carryVx, y: Math.sin(a) * sp - 2.5 },
          true,
          true
        );
        mini.fuseRemaining = 0.88 + idx * 0.11;
        mini.variant = 'mini';
        mini.boosted = proj.boosted;
      });
    }

    this.removeProjectile(proj.id);
  }

  private applyRadialExplosion(
    origin: Vec2,
    radius: number,
    maxDamage: number,
    maxForce: number,
    weapon?: WeaponId,
    callout?: { text: string; color: string },
    opts?: { afterburner?: boolean; backstab?: boolean }
  ): void {
    const intensity = Math.min(1.65, radius / 118);
    this.wakeBodiesInRadius(origin, radius * 1.65, true);

    this.pushEvent({
      type: 'explosion',
      x: origin.x,
      y: origin.y,
      radius,
      intensity,
      weapon,
      text: callout?.text,
      color: callout?.color,
    });

    // Spatially filter blast occluders to blocks near the blast radius (cuts occlusion work in half!)
    const maxOccDist = radius * 1.65;
    const occluders: BlastOccluder[] = [];
    for (const b of this.blocks.values()) {
      if (b.material === 'prop') continue;
      const reach = (b.w + b.h) * 0.55;
      if (
        Math.abs(b.body.position.x - origin.x) > maxOccDist + reach ||
        Math.abs(b.body.position.y - origin.y) > maxOccDist + reach
      ) {
        continue;
      }
      occluders.push({
        id: b.id,
        x: b.body.position.x,
        y: b.body.position.y,
        w: b.w,
        h: b.h,
        angle: b.body.angle,
        material: b.material,
      });
    }

    // Create a real finite-speed propagating pressure wavefront:
    const coreRadius = radius * 0.44;
    const waveColor =
      weapon === 'holy'
        ? '#fef08a'
        : weapon === 'firework'
          ? '#f472b6'
          : weapon === 'sniper'
            ? '#f87171'
            : weapon === 'magnet'
              ? '#a855f7'
              : weapon === 'donkey'
                ? '#e2e8f0'
                : '#fde047';

    const wave: ActiveShockwave = {
      id: `sw_${this.nextEntityUid++}`,
      origin: { x: origin.x, y: origin.y },
      radius: coreRadius,
      prevRadius: 0,
      coreRadius,
      blastRadius: radius,
      maxRadius: radius * 1.58,
      speed: 1850,
      maxDamage,
      maxForce,
      intensity,
      color: waveColor,
      weapon,
      afterburner: opts?.afterburner,
      backstab: opts?.backstab,
      occluders,
      hitBlocks: new Set<string>(),
      hitNeighbors: new Set<string>(),
      hitDebris: new Set<string>(),
    };

    // Immediately process inner fireball core [0 .. coreRadius]
    this.applyShockwaveBand(wave, 0, coreRadius);
    this.shockwaves.push(wave);

    // Kick up ground dust plume if blast occurred close to the lawn/asphalt
    if (origin.y > GROUND_Y - radius * 0.95) {
      this.pushEvent({
        type: 'debris_dust',
        x: origin.x,
        y: GROUND_Y - 2,
        intensity: Math.min(1.4, intensity * 1.1),
      });
    }
  }

  private applyShockwaveBand(wave: ActiveShockwave, innerR: number, outerR: number): void {
    const origin = wave.origin;
    const radius = wave.blastRadius;

    // 1. Blocks crossed by the pressure wavefront [innerR .. outerR]
    for (const blk of Array.from(this.blocks.values())) {
      if (wave.hitBlocks.has(blk.id)) continue;
      const contactPt = closestPointOnOBB(origin, blk.body.position, blk.w, blk.h, blk.body.angle);
      const dx = contactPt.x - origin.x;
      const dy = contactPt.y - origin.y;
      const dist = Math.hypot(dx, dy);
      const effectiveRadius = blk.propKind === 'tnt' || blk.propKind === 'gas_grill' ? radius * 1.0 : radius;
      if (dist > outerR) continue;

      wave.hitBlocks.add(blk.id);
      if (dist >= effectiveRadius) {
        // Outer air-overpressure nudge rattles distant windows & furniture slightly!
        if (dist < wave.maxRadius && (blk.material === 'glass' || blk.material === 'prop')) {
          this.wakeBody(blk.body);
          const gust = (1 - dist / wave.maxRadius) * wave.maxForce * 0.1;
          const dNorm = Math.max(1, dist);
          Matter.Body.applyForce(blk.body, contactPt, {
            x: (dx / dNorm) * gust,
            y: (dy / dNorm - 0.14) * gust,
          });
        }
        continue;
      }

      if (blk.isStatic) continue;
      const rawOcc = computeBlastOcclusionFactor(origin, blk.body.position, wave.occluders, blk.id);
      const occ = blk.propKind === 'tnt' || blk.propKind === 'gas_grill' ? Math.max(0.62, rawOcc) : rawOcc;
      const { damage, forceMagnitude } = calculateExplosionEffect(
        dist,
        effectiveRadius,
        wave.maxDamage * occ,
        wave.maxForce * occ
      );

      if (damage > 0 || forceMagnitude > 0) {
        const cmDx = blk.body.position.x - origin.x;
        const cmDy = blk.body.position.y - origin.y;
        const cmDist = Math.max(0.01, Math.hypot(cmDx, cmDy));
        const nx = dist > 0.5 ? dx / dist : cmDx / cmDist;
        const ny = dist > 0.5 ? dy / dist : cmDy / cmDist;

        // Heavy structural walls (incl. reinforced steel) resist lateral sliding so blasts breach & collapse rooms cleanly
        const isDonkey = wave.weapon === 'donkey';
        const isHeavyStructural = isStructuralMaterial(blk.material);
        const blockForceScale = isDonkey
          ? 0.92
          : getMaterialBlastForceScale(blk.material);
        const scaledForce = forceMagnitude * blockForceScale;
        const leverWeight = isHeavyStructural && !isDonkey ? 0.3 : 0.65;
        const liftBias = isHeavyStructural && !isDonkey ? 0.07 : 0.24;
        const leverPt = {
          x: blk.body.position.x * (1 - leverWeight) + contactPt.x * leverWeight,
          y: blk.body.position.y * (1 - leverWeight) + contactPt.y * leverWeight,
        };
        this.wakeBody(blk.body);
        Matter.Body.applyForce(blk.body, leverPt, {
          x: nx * scaledForce,
          y: (ny - liftBias) * scaledForce,
        });

        // Physics-first destruction rebalance + Bazooka Afterburner anti-armor counters!
        const blastMult =
          blk.propKind === 'tnt' || blk.propKind === 'gas_grill'
            ? 1.42
            : blk.material === 'steel'
              ? wave.afterburner
                ? BABZOOKA_STEEL_MULT
                : 0.52
              : blk.material === 'glass' || blk.material === 'prop'
                ? 1.0
                : isDonkey
                  ? 2.35
                  : wave.afterburner && blk.material === 'brick'
                    ? BABZOOKA_BRICK_MULT
                    : wave.weapon === 'holy'
                      ? 1.12
                      : 1.0;
        const scaledDmg = Math.round((damage * blastMult) / MATERIAL_PROPS[blk.material].damageResist);
        if (scaledDmg > 0) {
          this.damageBlock(blk, scaledDmg, contactPt);
        }
      }
    }

    // 2. Scatter physical rubble chunks as the shockwave sweeps past them!
    for (const deb of this.debris) {
      if (wave.hitDebris.has(deb.id)) continue;
      const dx = deb.body.position.x - origin.x;
      const dy = deb.body.position.y - origin.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= outerR && dist < radius * 1.45 && dist > 0.01) {
        wave.hitDebris.add(deb.id);
        this.wakeBody(deb.body);
        const falloff = 1 - dist / (radius * 1.45);
        const f = wave.maxForce * 0.26 * falloff;
        Matter.Body.applyForce(deb.body, deb.body.position, {
          x: (dx / dist) * f,
          y: (dy / dist - 0.38) * f,
        });
      }
    }

    // 3. Ripple neighbors with pressure stagger & wall-shielded blast damage!
    for (const nbr of this.neighbors.values()) {
      if (!nbr.alive || wave.hitNeighbors.has(nbr.id)) continue;
      const dx = nbr.body.position.x - origin.x;
      const dy = nbr.body.position.y - origin.y;
      const dist = Math.hypot(dx, dy);
      if (dist > outerR) continue;
      wave.hitNeighbors.add(nbr.id);

      // Outer pressure wave makes neighbors teeter & duck even outside lethal radius!
      if (dist < wave.maxRadius) {
        const waveFactor = 1 - dist / wave.maxRadius;
        const pushSign = dx >= 0 ? 1 : -1;
        nbr.tiltVel += pushSign * waveFactor * 9.0;
        nbr.squash = Math.min(0.3, nbr.squash + waveFactor * 0.24);
      }

      // Solid walls meaningfully shield neighbors until breached (~0.48 min occlusion vs old 0.82 wall-bleed)!
      const occ = Math.max(0.48, computeBlastOcclusionFactor(origin, nbr.body.position, wave.occluders));
      const { damage, forceMagnitude } = calculateExplosionEffect(
        dist,
        radius * 1.22,
        wave.maxDamage * 1.12 * occ,
        wave.maxForce * 0.85 * occ
      );
      if (damage > 0) {
        const nx = dist > 0.01 ? dx / dist : 0;
        const ny = dist > 0.01 ? dy / dist : -1;
        this.wakeBody(nbr.body);
        Matter.Body.applyForce(nbr.body, nbr.body.position, {
          x: nx * forceMagnitude,
          y: (ny - 0.44) * forceMagnitude,
        });
        this.damageNeighbor(nbr.id, damage);
      }
    }
  }

  private stepShockwaves(): void {
    if (this.shockwaves.length === 0) return;
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const wave = this.shockwaves[i];
      const step = computeShockwaveStep(wave.radius, wave.maxRadius, wave.speed, FIXED_DT);
      wave.prevRadius = step.prevRadius;
      wave.radius = step.nextRadius;
      this.applyShockwaveBand(wave, step.prevRadius, step.nextRadius);
      if (step.finished) {
        this.shockwaves.splice(i, 1);
      }
    }
  }

  /**
   * Continuous Collision Detection (CCD) pre-step sweep for supersonic/fast projectiles.
   * Prevents Sniper rounds, Turbo Rockets & Babzookas from ever tunneling through thin glass or wood walls!
   */
  private sweepFastProjectiles(): void {
    if (this.config.ambientPreview || this.projectiles.size === 0) return;

    const ownHouseMask = (team: TeamId) => (team === 'left' ? CAT_LEFT_HOUSE : CAT_RIGHT_HOUSE);

    for (const proj of Array.from(this.projectiles.values())) {
      if (
        proj.detonated ||
        !this.projectiles.has(proj.id) ||
        proj.ccdHitTick === this.tick ||
        proj.variant === 'vortex'
      ) {
        continue;
      }
      // Matter.js 0.20 velocity (via getVelocity) is in px per 16.667ms; at 120Hz (8.333ms) per-step displacement is vel * 0.5
      const pVel = Matter.Body.getVelocity(proj.body);
      const stepDx = pVel.x * 0.5;
      const stepDy = pVel.y * 0.5;
      const stepDist = Math.hypot(stepDx, stepDy);
      if (stepDist <= proj.radius * 0.78) continue;

      const p0: Vec2 = { x: proj.body.position.x, y: proj.body.position.y };
      const p1: Vec2 = { x: p0.x + stepDx, y: p0.y + stepDy };
      const segMinX = Math.min(p0.x, p1.x) - proj.radius;
      const segMaxX = Math.max(p0.x, p1.x) + proj.radius;
      const segMinY = Math.min(p0.y, p1.y) - proj.radius;
      const segMaxY = Math.max(p0.y, p1.y) + proj.radius;
      const mask = proj.body.collisionFilter.mask ?? CAT_ALL;

      let bestHit: {
        t: number;
        point: Vec2;
        other: { kind: 'block' | 'neighbor'; id: string };
        otherBody: Matter.Body;
      } | null = null;

      // Test against blocks (use actual Matter collisionFilter.category so neutral landscape/structures get symmetric CCD!)
      for (const blk of this.blocks.values()) {
        if (proj.piercedBlockIds?.has(blk.id)) continue;
        const blkCat = blk.body.collisionFilter.category ?? CAT_GROUND;
        if ((mask & blkCat) === 0) continue;
        const reach = (blk.w + blk.h) * 0.55;
        if (
          blk.body.position.x + reach < segMinX ||
          blk.body.position.x - reach > segMaxX ||
          blk.body.position.y + reach < segMinY ||
          blk.body.position.y - reach > segMaxY
        ) {
          continue;
        }
        const hit = raycastSegmentAgainstOBB(
          p0,
          p1,
          blk.body.position,
          blk.w,
          blk.h,
          blk.body.angle,
          proj.radius * 0.45
        );
        if (hit && (!bestHit || hit.t < bestHit.t)) {
          bestHit = {
            t: hit.t,
            point: hit.point,
            other: { kind: 'block', id: blk.id },
            otherBody: blk.body,
          };
        }
      }

      // Test against alive neighbors (ray-circle check)
      for (const nbr of this.neighbors.values()) {
        if (!nbr.alive) continue;
        const nbrCat = nbr.body.collisionFilter.category ?? ownHouseMask(nbr.team);
        if ((mask & nbrCat) === 0) continue;
        const r = 21 + proj.radius * 0.5;
        const fx = p0.x - nbr.body.position.x;
        const fy = p0.y - nbr.body.position.y;
        const a = stepDx * stepDx + stepDy * stepDy;
        const b = 2 * (fx * stepDx + fy * stepDy);
        const c = fx * fx + fy * fy - r * r;
        const disc = b * b - 4 * a * c;
        if (disc >= 0 && a > 1e-6) {
          const t = (-b - Math.sqrt(disc)) / (2 * a);
          if (t >= 0 && t <= 1 && (!bestHit || t < bestHit.t)) {
            bestHit = {
              t,
              point: { x: p0.x + stepDx * t, y: p0.y + stepDy * t },
              other: { kind: 'neighbor', id: nbr.id },
              otherBody: nbr.body,
            };
          }
        }
      }

      if (bestHit) {
        proj.ccdHitTick = this.tick;
        const otherVel = Matter.Body.getVelocity(bestHit.otherBody);
        const relSpeed = Math.hypot(pVel.x - otherVel.x, pVel.y - otherVel.y);
        // Move projectile right to exact surface contact point so explosions/pierces originate cleanly on the wall!
        Matter.Body.setPosition(proj.body, bestHit.point);
        this.handleProjectileImpact(proj.id, bestHit.other, relSpeed, bestHit.point);
      }
    }
  }

  private removeBlock(id: string): void {
    const blk = this.blocks.get(id);
    if (!blk) return;
    const pos = { x: blk.body.position.x, y: blk.body.position.y };
    const isShared = Boolean(blk.isNeutral || blk.isLandscape);
    const blkTeam = blk.team;
    Matter.Composite.remove(this.world, blk.body);
    this.bodyLookup.delete(blk.body.id);
    this.blocks.delete(id);
    this.prevPos.delete(id);
    this.structureVersion += 1;
    if (isShared) {
      this.wakeBodiesInRadius(pos, Math.max(blk.w, blk.h) + 120, true);
    } else {
      this.wakeTeamBlocks(blkTeam);
    }
  }

  private removeProjectile(id: string): void {
    const proj = this.projectiles.get(id);
    if (!proj) return;
    Matter.Composite.remove(this.world, proj.body);
    this.bodyLookup.delete(proj.body.id);
    this.projectiles.delete(id);
    this.prevPos.delete(id);
  }

  private checkVictoryNow(): TeamId | null {
    return evaluateVictory(Array.from(this.neighbors.values()), {
      activeTeam: this.activeTeam,
      leftIntegrityPct: this.computeTeamIntegrityPct('left'),
      rightIntegrityPct: this.computeTeamIntegrityPct('right'),
    });
  }

  private buildAiBlockSnapshots(): BlockState[] {
    const out: BlockState[] = [];
    for (const blk of this.blocks.values()) {
      out.push({
        id: blk.id,
        team: blk.team,
        material: blk.material,
        style: blk.style,
        propKind: blk.propKind,
        isStatic: blk.isStatic,
        isLandscape: blk.isLandscape,
        isNeutral: blk.isNeutral,
        x: blk.body.position.x,
        y: blk.body.position.y,
        w: blk.w,
        h: blk.h,
        angle: blk.body.angle,
        hp: blk.hp,
        maxHp: blk.maxHp,
        fractured: blk.fractured,
        fractureDepth: blk.fractureDepth,
        fractureSide: blk.fractureSide,
        stress: blk.stress,
        burning: blk.burning || undefined,
        electrified: (blk.electrifiedTimer ?? 0) > 0 || undefined,
        loadBearing: blk.loadBearing || undefined,
        criticalWeak: blk.criticalWeak || undefined,
        overhangCreaking: blk.overhangCreaking || undefined,
      });
    }
    return out;
  }

  private buildAiNeighborSnapshots(): NeighborState[] {
    const out: NeighborState[] = [];
    for (const nbr of this.neighbors.values()) {
      out.push({
        id: nbr.id,
        team: nbr.team,
        index: nbr.index,
        name: nbr.name,
        signatureWeapon: nbr.signatureWeapon,
        passiveId: nbr.passiveId,
        shirtColor: nbr.shirtColor,
        hairColor: nbr.hairColor,
        skinColor: nbr.skinColor,
        hatStyle: nbr.hatStyle,
        bodyScale: nbr.bodyScale,
        x: nbr.body.position.x,
        y: nbr.body.position.y,
        angle: nbr.alive ? nbr.tiltAngle : nbr.body.angle,
        hp: nbr.hp,
        maxHp: nbr.maxHp,
        shieldHp: nbr.shieldHp > 0 ? nbr.shieldHp : undefined,
        cooldownTurns: nbr.cooldownTurns > 0 ? nbr.cooldownTurns : undefined,
        bracedTurns: nbr.bracedTurns > 0 ? nbr.bracedTurns : undefined,
        lastStandActive: nbr.lastStandActive || undefined,
        alive: nbr.alive,
        koTimer: nbr.koTimer,
        hitFlash: nbr.hitFlash,
        squash: nbr.squash,
      });
    }
    return out;
  }

  private selectNextActiveNeighbor(team: TeamId): void {
    const alive = Array.from(this.neighbors.values())
      .filter((n) => n.team === team && n.alive)
      .sort((a, b) => a.index - b.index);
    if (alive.length === 0) return;

    const superWep = this.getPendingSuperWeapon(team);
    let chosen: NeighborEntity | null = null;

    if (this.turnOrder === 'pick') {
      const ready = alive.filter((n) => n.cooldownTurns <= 0);
      const pool = ready.length > 0 ? ready : alive;
      if (this.config.aiTeams[team]) {
        const pickedSnap = pickBestAiNeighbor({
          team,
          neighbors: this.buildAiNeighborSnapshots(),
          blocks: this.buildAiBlockSnapshots(),
          trampolineShields: this.trampolineShields,
          personality: this.aiPersonality ?? undefined,
          pendingSuperWeapon: superWep,
          rng: this.matchRng,
        });
        if (pickedSnap) {
          chosen = this.neighbors.get(pickedSnap.id) ?? null;
        }
      }
      if (!chosen) {
        chosen = pickNextRoundRobinNeighbor(pool, this.lastShooterIndex[team]);
      }
    } else {
      chosen = pickNextRoundRobinNeighbor(alive, this.lastShooterIndex[team]);
    }

    if (!chosen) return;
    this.lastShooterIndex[team] = chosen.index;
    this.activeNeighborId = chosen.id;

    // Strictly lock weapon to this neighbor's unique signature weapon,
    // UNLESS this team unlocked a 1-shot W.M.D. Super-Weapon from a Sky Surprise crate or Hype 100%!
    if (superWep && this.hasAmmo(team, superWep)) {
      this.selectedWeapon = superWep;
    } else {
      this.selectedWeapon = chosen.signatureWeapon;
    }
  }

  public selectActiveNeighbor(team: TeamId, neighborId: string): boolean {
    if (this.phase !== 'aiming' || team !== this.activeTeam || this.turnOrder !== 'pick') {
      return false;
    }
    const nbr = this.neighbors.get(neighborId);
    if (!nbr || !nbr.alive || nbr.team !== team) return false;

    const aliveTeamCount = Array.from(this.neighbors.values()).filter(
      (n) => n.team === team && n.alive
    ).length;
    if (nbr.cooldownTurns > 0 && aliveTeamCount >= 2) {
      return false;
    }

    this.activeNeighborId = nbr.id;
    this.lastShooterIndex[team] = nbr.index;

    // Preserve armed W.M.D. super-weapon when switching which neighbor launches it!
    const pendingSuper = this.getPendingSuperWeapon(team);
    if (!(pendingSuper && this.selectedWeapon === pendingSuper && this.hasAmmo(team, pendingSuper))) {
      this.selectedWeapon = nbr.signatureWeapon;
    }

    if (this.aimPreview && this.aimPreview.team === team) {
      this.aimPreview.shooterId = nbr.id;
      this.aimPreview.weapon = this.selectedWeapon;
      this.aimPreview.origin = this.getActiveShooterOrigin();
    }
    return true;
  }

  public performRoomHop(team: TeamId, spotIndex?: number): boolean {
    if (this.phase !== 'aiming' || team !== this.activeTeam) return false;
    if (this.tacticalTokens[team] <= 0) return false;
    const nbr = this.neighbors.get(this.activeNeighborId);
    if (!nbr || !nbr.alive || nbr.team !== team) return false;

    const ownSpec = team === 'left' ? this.leftMapSpec : this.rightMapSpec;
    const houseX = team === 'left' ? LEFT_HOUSE_X : RIGHT_HOUSE_X;
    const dir = team === 'left' ? 1 : -1;

    const candidates: Array<{ idx: number; x: number; y: number }> = [];
    ownSpec.neighborSpots.forEach((spot, idx) => {
      const wx = houseX + spot.x * dir;
      const wy = GROUND_Y + spot.y;

      // Skip current spot (must actually relocate!)
      if (Math.hypot(wx - nbr.body.position.x, wy - nbr.body.position.y) < 32) return;

      // Avoid landing directly on another living neighbor
      for (const other of this.neighbors.values()) {
        if (!other.alive || other.id === nbr.id) continue;
        if (Math.hypot(wx - other.body.position.x, wy - other.body.position.y) < 36) return;
      }

      // Check solid support underneath AND no obstructing structural block overlapping the destination
      let hasSupport = GROUND_Y - wy <= 56;
      for (const blk of this.blocks.values()) {
        if (blk.propKind !== undefined) continue;
        const dx = Math.abs(blk.body.position.x - wx);
        const dy = Math.abs(blk.body.position.y - wy);
        if (dx < blk.w * 0.5 + 14 && dy < blk.h * 0.5 + 14) {
          return; // blocked by debris/wall
        }
        if (!hasSupport && dx <= blk.w * 0.5 + 10) {
          const topY = blk.body.position.y - blk.h * 0.5;
          if (topY >= wy + 6 && topY <= wy + 65) {
            hasSupport = true;
          }
        }
      }

      if (hasSupport) {
        candidates.push({ idx, x: wx, y: wy });
      }
    });

    if (candidates.length === 0) return false;

    let chosen: { idx: number; x: number; y: number } | undefined;
    if (spotIndex !== undefined) {
      chosen = candidates.find((c) => c.idx === spotIndex);
      if (!chosen) return false;
    } else {
      // Find closest current spot index so repeated Room-Hops cycle cleanly across intact rooms
      let nearestIdx = 0;
      let nearestDist = Infinity;
      ownSpec.neighborSpots.forEach((spot, idx) => {
        const d = Math.hypot(houseX + spot.x * dir - nbr.body.position.x, GROUND_Y + spot.y - nbr.body.position.y);
        if (d < nearestDist) {
          nearestDist = d;
          nearestIdx = idx;
        }
      });
      chosen =
        candidates.find((c) => c.idx > nearestIdx) ??
        candidates[0];
    }

    const fromX = nbr.body.position.x;
    const fromY = nbr.body.position.y;
    this.wakeBody(nbr.body);
    Matter.Body.setPosition(nbr.body, { x: chosen.x, y: chosen.y });
    Matter.Body.setVelocity(nbr.body, { x: 0, y: 0 });
    nbr.preStepVx = 0;
    nbr.preStepVy = 0;
    nbr.squash = 0.16;
    this.prevPos.set(nbr.id, { x: chosen.x, y: chosen.y, angle: nbr.tiltAngle });
    this.aimPreview = null;
    this.tacticalTokens[team] = Math.max(0, this.tacticalTokens[team] - 1);

    this.pushEvent({
      type: 'room_hop',
      fromX,
      fromY,
      x: chosen.x,
      y: chosen.y,
      neighborId: nbr.id,
      team,
      intensity: 1.0,
      text: 'ROOM HOP!',
      color: '#38bdf8',
    });
    return true;
  }

  public performBrace(team: TeamId): boolean {
    if (this.phase !== 'aiming' || team !== this.activeTeam) return false;
    if (this.tacticalTokens[team] <= 0) return false;
    const nbr = this.neighbors.get(this.activeNeighborId);
    if (!nbr || !nbr.alive || nbr.team !== team) return false;
    if (nbr.bracedTurns >= 2) return false;

    this.tacticalTokens[team] = Math.max(0, this.tacticalTokens[team] - 1);
    nbr.shieldHp = Math.min(60, nbr.shieldHp + 25);
    nbr.bracedTurns = 2;
    nbr.squash = 0.2;

    this.pushEvent({
      type: 'neighbor_brace',
      x: nbr.body.position.x,
      y: nbr.body.position.y - 16,
      neighborId: nbr.id,
      team,
      intensity: 1.0,
      text: 'BRACED! +25 SHIELD',
      color: '#22d3ee',
    });
    return true;
  }

  public setAiTeams(aiTeams: Record<TeamId, boolean>): void {
    this.config = {
      ...this.config,
      aiTeams: { left: Boolean(aiTeams.left), right: Boolean(aiTeams.right) },
    };
    if (this.config.ambientPreview || this.phase === 'gameover') return;
    if (this.phase === 'aiming' && this.config.aiTeams[this.activeTeam]) {
      this.phase = 'ai_thinking';
      this.prepareAiTurn();
    } else if (this.phase === 'ai_thinking' && !this.config.aiTeams[this.activeTeam]) {
      this.phase = 'aiming';
      this.aiPlannedPull = null;
      this.aiShotPlan = null;
      this.aimPreview = null;
    }
  }

  public getTurnMeta(): {
    activeTeam: TeamId;
    phase: TurnPhase;
    activeNeighborId: string;
    selectedWeapon: WeaponId;
    origin: Vec2;
  } {
    return {
      activeTeam: this.activeTeam,
      phase: this.phase,
      activeNeighborId: this.activeNeighborId,
      selectedWeapon: this.selectedWeapon,
      origin: this.getActiveShooterOrigin(),
    };
  }

  public triggerPowerUp(team: TeamId, kind: PowerUpKind): void {
    const meta = POWERUP_META[kind];
    const ownHouseX = team === 'left' ? LEFT_HOUSE_X : RIGHT_HOUSE_X;
    const enemyHouseX = team === 'left' ? RIGHT_HOUSE_X : LEFT_HOUSE_X;

    if (kind === 'trampoline_shield') {
      const ownSpec = team === 'left' ? this.leftMapSpec : this.rightMapSpec;
      let outerEdgeX: number | undefined;
      for (const blk of this.blocks.values()) {
        if (blk.team !== team || blk.isStatic || blk.isLandscape || blk.isNeutral) continue;
        const edge =
          team === 'left'
            ? blk.body.position.x + blk.w * 0.5
            : blk.body.position.x - blk.w * 0.5;
        if (outerEdgeX === undefined) {
          outerEdgeX = edge;
        } else {
          outerEdgeX = team === 'left' ? Math.max(outerEdgeX, edge) : Math.min(outerEdgeX, edge);
        }
      }
      this.trampolineShields = this.trampolineShields.filter((s) => s.team !== team);
      const shield = createTrampolineShield(
        team,
        ownSpec.footprintWidth,
        `shield_${this.nextEntityUid++}`,
        outerEdgeX
      );
      this.trampolineShields.push(shield);
      this.pushEvent({
        type: 'shield_grant',
        x: shield.x,
        y: shield.y,
        team,
        intensity: 1.25,
        text: meta.banner,
        color: meta.color,
      });
      return;
    }

    if (kind === 'sky_bomb_rain') {
      const dropY = computeSkyDropAltitude(this.getMinStructureTopY(), 110);
      const driftVx = team === 'left' ? 1.8 : -1.8;
      const offsets = [-360, -240, -120, 0, 120, 240, 360];
      offsets.forEach((dx, idx) => {
        const bx = Math.max(
          180,
          Math.min(WORLD_WIDTH - 180, enemyHouseX + dx + (this.matchRng() - 0.5) * 48)
        );
        const by = dropY - idx * 36;
        const bomb = this.spawnProjectile(
          'cannon',
          team,
          { x: bx, y: by },
          { x: driftVx, y: 15.5 + (idx % 3) * 1.4 },
          true,
          true
        );
        bomb.boosted = true;
        bomb.fuseRemaining = 5.5;
      });
      this.pushEvent({
        type: 'meteor_call',
        x: enemyHouseX,
        y: Math.max(120, this.getMinStructureTopY()),
        team,
        intensity: 1.35,
        text: meta.banner,
        color: meta.color,
      });
      return;
    }

    if (kind === 'duct_tape_repair') {
      let topY = GROUND_Y - 140;
      let anchorX = ownHouseX;
      const teamBlocks: BlockEntity[] = [];
      for (const blk of this.blocks.values()) {
        if (blk.team !== team || blk.isStatic || blk.isLandscape || blk.isNeutral) continue;
        teamBlocks.push(blk);
        // Extinguish active fires on repaired house!
        if (blk.burning) {
          blk.burning = false;
          blk.burnTurnsLeft = 0;
          blk.burnLiveTimer = 0;
        }
        if (blk.hp < blk.maxHp) {
          blk.hp = Math.min(blk.maxHp, blk.hp + Math.round(blk.maxHp * 0.35));
        }
        if (blk.propKind === undefined && blk.body.position.y - blk.h * 0.5 < topY) {
          topY = blk.body.position.y - blk.h * 0.5;
          anchorX = blk.body.position.x;
        }
      }

      // Also patch up the most injured alive ally (+15 HP & +15 Shield)!
      const injuredAllies = Array.from(this.neighbors.values())
        .filter((n) => n.team === team && n.alive)
        .sort((a, b) => a.hp + a.shieldHp - (b.hp + b.shieldHp));
      if (injuredAllies.length > 0) {
        const ally = injuredAllies[0];
        ally.hp = Math.min(ally.maxHp, ally.hp + 15);
        ally.shieldHp = Math.min(60, ally.shieldHp + 15);
      }

      // Avoid overlapping any alive neighbor standing on top of the roof
      const beamW = 176;
      const beamH = 24;
      let beamY = topY - beamH * 0.5 - 2;
      for (const nbr of this.neighbors.values()) {
        if (!nbr.alive || nbr.team !== team) continue;
        if (
          Math.abs(nbr.body.position.x - anchorX) < beamW * 0.5 + 24 &&
          Math.abs(nbr.body.position.y - beamY) < 42
        ) {
          beamY = Math.min(beamY, nbr.body.position.y - 46);
        }
      }

      const id = `blk_${this.nextEntityUid++}`;
      const mat = MATERIAL_PROPS.roof;
      const hp = getBlockInitialHp('roof');
      const ownHouseCat = team === 'left' ? CAT_LEFT_HOUSE : CAT_RIGHT_HOUSE;
      const body = Matter.Bodies.rectangle(anchorX, beamY, beamW, beamH, {
        density: mat.density,
        friction: mat.friction,
        frictionStatic: 0.72,
        restitution: mat.restitution,
        frictionAir: 0.008,
        collisionFilter: { category: ownHouseCat, mask: CAT_ALL },
        label: id,
      });
      Matter.Composite.add(this.world, body);
      const canopy: BlockEntity = {
        id,
        team,
        material: 'roof',
        style: 'standard',
        isStatic: false,
        w: beamW,
        h: beamH,
        hp,
        maxHp: hp,
        fractured: false,
        fractureDepth: 0,
        stress: 0,
        fatigue: 0,
        restX: anchorX,
        restY: beamY,
        hitFlash: 0.25,
        body,
      };
      this.blocks.set(id, canopy);
      this.bodyLookup.set(body.id, { kind: 'block', id });
      this.prevPos.set(id, { x: anchorX, y: beamY, angle: 0 });

      // Anchor canopy beam cleanly to any underlying support blocks within reach
      for (const sup of teamBlocks) {
        if (sup.propKind !== undefined) continue;
        const dx = Math.abs(sup.body.position.x - anchorX);
        const dy = sup.body.position.y - sup.h * 0.5 - (beamY + beamH * 0.5);
        if (dx <= (sup.w + beamW) * 0.48 && Math.abs(dy) <= 44) {
          const sx = Math.max(
            sup.body.position.x - sup.w * 0.4,
            Math.min(sup.body.position.x + sup.w * 0.4, anchorX)
          );
          const sy = (beamY + beamH * 0.5 + (sup.body.position.y - sup.h * 0.5)) * 0.5;
          this.joints.push({
            id: `jnt_${this.nextEntityUid++}`,
            blockAId: canopy.id,
            blockBId: sup.id,
            localA: this.worldToBodyLocal(canopy.body, sx, sy),
            localB: this.worldToBodyLocal(sup.body, sx, sy),
            restAngleDiff: this.normalizeAngle(sup.body.angle - canopy.body.angle),
            stiffness: 0.0011,
            angularStiffness: 0.068,
            maxStretch: 24,
            maxAngle: 0.34,
          });
        }
      }
      this.structureVersion += 1;
      this.wakeTeamBlocks(team);

      this.pushEvent({
        type: 'duct_tape_repair',
        x: anchorX,
        y: beamY,
        team,
        intensity: 1.2,
        text: meta.banner,
        color: meta.color,
      });
      return;
    }

    if (kind === 'double_overcharge') {
      this.overchargeTeam[team] = true;
      this.extraTurnCount[team] += 1;
      this.pushEvent({
        type: 'mystery_box_pickup',
        x: ownHouseX,
        y: GROUND_Y - 260,
        team,
        intensity: 1.3,
        text: meta.banner,
        color: meta.color,
      });
      return;
    }

    if (kind === 'gust_shifter') {
      this.wind = computeGustShiftWind(this.wind, team, this.matchRng());
      this.pushEvent({
        type: 'jetstream_boost',
        x: WORLD_WIDTH / 2,
        y: GROUND_Y - 340,
        vx: this.wind * 2.5,
        vy: 0,
        team,
        intensity: 1.25,
        text: meta.banner,
        color: meta.color,
      });
    }
  }

  public hasAmmo(team: TeamId, weapon: WeaponId): boolean {
    const count = this.ammo[team][weapon];
    return count === -1 || count > 0;
  }

  public getActiveShooterOrigin(): Vec2 {
    const nbr = this.neighbors.get(this.activeNeighborId);
    if (nbr && nbr.alive) {
      const forwardOffset = nbr.team === 'left' ? 28 : -28;
      return {
        x: nbr.body.position.x + forwardOffset,
        y: nbr.body.position.y - 34,
      };
    }
    return {
      x: this.activeTeam === 'left' ? LEFT_HOUSE_X : RIGHT_HOUSE_X,
      y: GROUND_Y - 180,
    };
  }

  public selectWeapon(team: TeamId, weapon: WeaponId): boolean {
    if (this.phase !== 'aiming' || team !== this.activeTeam) return false;
    const active = this.neighbors.get(this.activeNeighborId);
    const allowedSuper = this.getPendingSuperWeapon(team);
    // Each neighbor is strictly locked to their own signature weapon (or an earned 1-shot W.M.D. crate!)
    if (!active || (weapon !== active.signatureWeapon && weapon !== allowedSuper)) return false;
    this.selectedWeapon = weapon;
    if (this.aimPreview && this.aimPreview.team === team) {
      this.aimPreview.weapon = weapon;
    }
    return true;
  }

  public setAimPreview(aim: AimPreview | null): void {
    this.aimPreview = aim ? { ...aim } : null;
  }

  public fireShot(team: TeamId, pull: Vec2, weapon?: WeaponId): boolean {
    if (!canFireInPhase(this.phase)) return false;
    if (team !== this.activeTeam) return false;

    const activeNbr = this.neighbors.get(this.activeNeighborId);
    const allowedSuper = this.getPendingSuperWeapon(team);
    let chosenWeapon = this.selectedWeapon;
    if (weapon && this.hasAmmo(team, weapon)) {
      if (this.config.strictWeaponLock) {
        if (activeNbr && (weapon === activeNbr.signatureWeapon || weapon === allowedSuper)) {
          chosenWeapon = weapon;
        }
      } else {
        chosenWeapon = weapon;
      }
    }
    if (!this.hasAmmo(team, chosenWeapon)) return false;

    const { velocity, valid } = computeSlingshotVelocity(pull, chosenWeapon);
    if (!valid) return false;

    const origin = this.getActiveShooterOrigin();
    const proj = this.spawnProjectile(chosenWeapon, team, origin, velocity, false);
    if (this.overchargeTeam[team]) {
      proj.boosted = true;
      this.overchargeTeam[team] = false;
    }
    this.lastShotPull[team] = {
      origin: { x: origin.x, y: origin.y },
      pull: { x: pull.x, y: pull.y },
      weapon: chosenWeapon,
      wind: this.wind,
    };

    // Snappy physical recoil kickback on the firing neighbor (scaled to weapon punch!)
    const shooter = this.neighbors.get(this.activeNeighborId);
    if (shooter && shooter.alive) {
      const recoilDir = team === 'left' ? -1 : 1;
      const recoilPower =
        chosenWeapon === 'babzooka'
          ? 6.4
          : chosenWeapon === 'sniper' || chosenWeapon === 'cannon' || chosenWeapon === 'boulder'
            ? 5.0
            : 3.2;
      shooter.tiltVel += recoilDir * recoilPower;
      shooter.squash = Math.min(0.24, shooter.squash + 0.12);
    }

    // Pick-mode 1-turn Reload Cooldown: tick existing team cooldowns down, then put shooter on 1-turn reload (when >=2 alive)!
    if (this.turnOrder === 'pick') {
      const aliveTeammates = Array.from(this.neighbors.values()).filter(
        (n) => n.team === team && n.alive
      );
      for (const mate of aliveTeammates) {
        if (mate.cooldownTurns > 0) {
          mate.cooldownTurns = Math.max(0, mate.cooldownTurns - 1);
        }
      }
      if (shooter && shooter.alive && aliveTeammates.length >= 2) {
        shooter.cooldownTurns = 1;
      }
    }

    if (this.ammo[team][chosenWeapon] > 0) {
      this.ammo[team][chosenWeapon] -= 1;
    }
    this.consumePendingSuperWeapon(team, chosenWeapon);
    this.shotsFired[team] += 1;
    this.currentTurnScoredHit = false;
    this.turnKoCount = 0;
    this.turnBlocksBroken = 0;
    this.turnDamageDealt = 0;
    this.turnPropsTriggered = 0;
    this.turnLiveFireSpreads = 0;
    this.turnBarksEmitted = 0;
    this.turnStartRivalIntegrity = this.computeTeamIntegrityPct(team === 'left' ? 'right' : 'left');
    this.turnComboAnnounced = false;
    this.liveCombo = null;
    this.aimPreview = null;
    this.phase = 'flying';
    this.settleTimer = 0;
    // Gently pre-wake the rival house while the projectile is in flight so its Matter.js contact pairs
    // re-warm smoothly under gravity before impact (zero cold-wake jolt while shooter's own house stays asleep!).
    this.wakeTeamBlocks(team === 'left' ? 'right' : 'left', 420);

    if (shooter && shooter.alive) {
      const isWmd = chosenWeapon === 'banana' || chosenWeapon === 'holy' || chosenWeapon === 'donkey';
      const barkHash = (this.turnNumber * 17 + this.shotsFired[team] * 31 + shooter.index * 13) % 100;
      if (isWmd || barkHash < 36) {
        const wmdBarks = ['LOOK OUT BELOW!', 'SPECIAL DELIVERY!', 'GAME CHANGER!'];
        const stdBarks = ['EAT THIS!', 'INCOMING!', 'TIMBER!', 'HOLD MY COFFEE!', 'WATCH THIS!'];
        const pool = isWmd ? wmdBarks : stdBarks;
        const bark = pool[barkHash % pool.length];
        this.emitSpeechBark(shooter.id, bark, isWmd ? '#fde047' : '#ffffff');
      }
    }

    this.pushEvent({
      type: 'shot_fired',
      x: origin.x,
      y: origin.y,
      vx: velocity.x,
      vy: velocity.y,
      team,
      weapon: chosenWeapon,
    });
    if (chosenWeapon === 'sniper') {
      this.pushEvent({
        type: 'sniper_fire',
        x: origin.x,
        y: origin.y,
        vx: velocity.x,
        vy: velocity.y,
        team,
        weapon: 'sniper',
        intensity: 1.1,
      });
    }
    return true;
  }

  private spawnProjectile(
    weapon: WeaponId,
    team: TeamId,
    origin: Vec2,
    velocity: Vec2,
    isMini: boolean,
    exitedOwnHouseOverride?: boolean
  ): ProjectileEntity {
    const spec = WEAPONS[weapon];
    const id = `proj_${this.nextEntityUid++}`;
    const radius = isMini ? spec.radius * 0.72 : spec.radius;
    // Ignore debris chunks always, and ignore own-house walls until projectile exits its home house!
    const hasExitedOwn = exitedOwnHouseOverride ?? isMini;
    const ownHouseCat = team === 'left' ? CAT_LEFT_HOUSE : CAT_RIGHT_HOUSE;
    const baseMask = CAT_ALL & ~CAT_DEBRIS;
    const initialMask = hasExitedOwn ? baseMask : baseMask & ~ownHouseCat;
    const isNoseAligned = weapon === 'firework' || (weapon === 'donkey' && !isMini);
    const isForwardAligned =
      weapon === 'bird' || weapon === 'sniper' || weapon === 'babzooka' || weapon === 'mole';
    const initialAngle = isNoseAligned
      ? Math.atan2(velocity.y, velocity.x) + Math.PI / 2
      : isForwardAligned
        ? Math.atan2(velocity.y, velocity.x)
        : 0;

    const body = Matter.Bodies.circle(origin.x, origin.y, radius, {
      density: spec.density,
      restitution: spec.restitution,
      friction: spec.friction,
      frictionAir: 0.003,
      angle: initialAngle,
      sleepThreshold: Infinity,
      collisionFilter: { category: CAT_PROJECTILE, mask: initialMask },
      label: id,
    });
    Matter.Body.setVelocity(body, velocity);
    const initSpin =
      weapon === 'boomerang'
        ? (velocity.x >= 0 ? 1 : -1) * 0.35
        : isNoseAligned || isForwardAligned
          ? 0
          : (velocity.x >= 0 ? 1 : -1) * (isMini ? 0.16 : 0.045);
    Matter.Body.setAngularVelocity(body, initSpin);
    Matter.Composite.add(this.world, body);

    const hasClickAbility = weaponHasMidFlightAbility(weapon, isMini);
    const entity: ProjectileEntity = {
      id,
      weapon,
      team,
      radius,
      fuseRemaining: spec.fuseSeconds,
      abilityUsed: !hasClickAbility,
      abilityChargesLeft: getWeaponAbilityCharges(weapon, isMini),
      bounces: 0,
      armedToExplode: false,
      sniperPiercesLeft: weapon === 'sniper' ? 2 : 0,
      boulderSmashesLeft: weapon === 'boulder' ? 2 : 0,
      moleDigsLeft: weapon === 'mole' ? MOLE_BURROW_LAYERS : 0,
      boomerangCleavesLeft: weapon === 'boomerang' ? 1 : 0,
      graceTicks: 0,
      trickShotCount: 0,
      piercedBlockIds: new Set<string>(),
      fuseTickAccum: 0,
      steerAngle:
        weapon === 'firework' && !isMini
          ? computeFireworkSteerHeading(origin, velocity, team).angle
          : undefined,
      variant: weapon === 'donkey' && !isMini ? 'flare' : isMini ? 'mini' : undefined,
      isMini,
      boosted: false,
      age: 0,
      hasHit: false,
      detonated: false,
      exitedOwnHouse: hasExitedOwn,
      preStepVx: velocity.x,
      preStepVy: velocity.y,
      preStepOmega: initSpin,
      body,
    };
    this.projectiles.set(id, entity);
    this.bodyLookup.set(body.id, { kind: 'projectile', id });
    this.prevPos.set(id, { x: origin.x, y: origin.y, angle: initialAngle });
    return entity;
  }

  private collectMysteryBox(box: MysteryBoxState, proj: ProjectileEntity): void {
    // Permanently remove this Mystery Box for the rest of the match (never respawns on turns!)
    this.mysteryBoxes.delete(box.id);
    this.cratesBroken[proj.team] += 1;

    if (box.reward === 'extra_turn') {
      this.extraTurnCount[proj.team] += 1;
      this.pushEvent({
        type: 'mystery_box_pickup',
        x: box.x,
        y: box.y,
        team: proj.team,
        intensity: 1.15,
        text: 'MYSTERY: EXTRA TURN!',
        color: '#facc15',
      });
    } else if (box.reward === 'heal') {
      for (const nbr of this.neighbors.values()) {
        if (nbr.team === proj.team && nbr.alive) {
          nbr.hp = Math.min(nbr.maxHp, nbr.hp + 20);
        }
      }
      this.pushEvent({
        type: 'mystery_box_pickup',
        x: box.x,
        y: box.y,
        team: proj.team,
        intensity: 1.1,
        text: 'MYSTERY: +20 HP HEAL!',
        color: '#10b981',
      });
    } else {
      proj.boosted = true;
      this.pushEvent({
        type: 'mystery_box_pickup',
        x: box.x,
        y: box.y,
        team: proj.team,
        intensity: 1.2,
        text: 'MYSTERY: POWER SHOT!',
        color: '#f97316',
      });
    }
  }

  private checkMysteryBoxPickups(): void {
    if (this.mysteryBoxes.size === 0 || this.projectiles.size === 0) return;

    for (const proj of this.projectiles.values()) {
      if (proj.detonated || proj.isMini) continue;
      const p1 = proj.body.position;
      const prev = this.prevPos.get(proj.id);
      const p0 = prev ? { x: prev.x, y: prev.y } : p1;
      const segDx = p1.x - p0.x;
      const segDy = p1.y - p0.y;
      const segLenSq = segDx * segDx + segDy * segDy;

      for (const box of Array.from(this.mysteryBoxes.values())) {
        const hitRadius = box.radius + proj.radius + 8;
        let closestX = p1.x;
        let closestY = p1.y;
        if (segLenSq > 1e-4) {
          const t = Math.max(
            0,
            Math.min(1, ((box.x - p0.x) * segDx + (box.y - p0.y) * segDy) / segLenSq)
          );
          closestX = p0.x + segDx * t;
          closestY = p0.y + segDy * t;
        }
        if (Math.hypot(closestX - box.x, closestY - box.y) <= hitRadius) {
          this.collectMysteryBox(box, proj);
        }
      }
    }
  }

  private distancePointToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    if (lenSq <= 1e-5) return Math.hypot(px - bx, py - by);
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
    return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
  }

  private stepSkySurprises(): void {
    if (this.skySurprises.length === 0) return;
    const minHoverY = Math.min(GROUND_Y - 150, GROUND_Y + this.landscapeClearY - 125);
    const minX = 1480;
    const maxX = WORLD_WIDTH - 1480;
    for (let idx = 0; idx < this.skySurprises.length; idx++) {
      const s = this.skySurprises[idx];
      const baseY = this.skyBaseY.get(s.id) ?? s.y;
      const phase = this.simTime * (s.kind === 'balloon' ? 2.1 : 3.0) + idx * 1.7;
      if (s.kind === 'balloon') {
        s.x += s.vx * FIXED_DT;
        if (s.x < minX) {
          s.x = minX;
          s.vx = Math.abs(s.vx);
        } else if (s.x > maxX) {
          s.x = maxX;
          s.vx = -Math.abs(s.vx);
        }
        s.y = baseY + Math.sin(phase) * 26;
      } else {
        s.x += (s.vx + Math.sin(phase) * 24) * FIXED_DT;
        if (s.x < minX) {
          s.x = minX;
          s.vx = Math.abs(s.vx);
        } else if (s.x > maxX) {
          s.x = maxX;
          s.vx = -Math.abs(s.vx);
        }
        if (s.y < minHoverY) {
          s.y = Math.min(minHoverY, s.y + s.vy * FIXED_DT);
          this.skyBaseY.set(s.id, s.y);
        } else {
          s.y = minHoverY + Math.sin(phase * 0.8) * 14;
        }
      }
    }
  }

  private checkSkySurprisePickups(): void {
    if (this.skySurprises.length === 0 || this.projectiles.size === 0) return;
    for (const proj of Array.from(this.projectiles.values())) {
      if (proj.detonated || proj.isMini) continue;
      const p1 = proj.body.position;
      const prev = this.prevPos.get(proj.id);
      const p0 = prev ? { x: prev.x, y: prev.y } : p1;

      for (let i = this.skySurprises.length - 1; i >= 0; i--) {
        const s = this.skySurprises[i];
        const balloonDist = this.distancePointToSegment(s.x, s.y, p0.x, p0.y, p1.x, p1.y);
        const crateDist = this.distancePointToSegment(s.x, s.y + 38, p0.x, p0.y, p1.x, p1.y);
        if (balloonDist <= s.radius + proj.radius + 14 || crateDist <= 28 + proj.radius) {
          this.skySurprises.splice(i, 1);
          this.skyBaseY.delete(s.id);
          this.applySkySurpriseReward(s, proj);
        }
      }
    }
  }

  private applySkySurpriseReward(s: SkySurpriseState, proj: ProjectileEntity): void {
    const meta = SURPRISE_REWARD_META[s.reward];
    this.pushEvent({
      type: 'balloon_pop',
      x: s.x,
      y: s.y,
      team: proj.team,
      intensity: 1.15,
      text: meta.banner,
      color: meta.color,
    });

    if (meta.wmdWeapon) {
      const wmd = meta.wmdWeapon;
      this.enqueueSuperWeapon(proj.team, wmd);
      if (this.ammo[proj.team][wmd] >= 0) {
        this.ammo[proj.team][wmd] = Math.max(1, this.ammo[proj.team][wmd]);
      }
      this.pushEvent({
        type: 'wmd_unlock',
        x: s.x,
        y: s.y - 26,
        team: proj.team,
        weapon: wmd,
        intensity: 1.35,
        text: `NEXT TURN: ${WEAPONS[wmd].name.toUpperCase()}!`,
        color: meta.color,
      });
      return;
    }

    if (s.reward === 'multishot_split') {
      const pos = proj.body.position;
      const vel = proj.body.velocity;
      const spd = Math.max(14, Math.hypot(vel.x, vel.y));
      const baseAngle = Math.atan2(vel.y, vel.x);
      const cloneWeapon: WeaponId = proj.variant === 'donkey' ? 'cannon' : proj.weapon;
      for (const offset of [-0.19, 0.19]) {
        const a = baseAngle + offset;
        const clone = this.spawnProjectile(
          cloneWeapon,
          proj.team,
          { x: pos.x + Math.cos(a) * 18, y: pos.y + Math.sin(a) * 18 },
          { x: Math.cos(a) * spd, y: Math.sin(a) * spd },
          true,
          true
        );
        clone.boosted = proj.boosted;
      }
      this.pushEvent({
        type: 'clone_split',
        x: pos.x,
        y: pos.y,
        team: proj.team,
        weapon: proj.weapon,
        intensity: 1.25,
        text: 'TRIPLE CLONE!',
        color: meta.color,
      });
      return;
    }

    if (s.reward === 'meteor_shower') {
      const enemyHouseX = proj.team === 'left' ? RIGHT_HOUSE_X : LEFT_HOUSE_X;
      const driftVx = proj.team === 'left' ? 2.1 : -2.1;
      const dropY = computeSkyDropAltitude(this.getMinStructureTopY(), 110);
      const offsets = [-200, 0, 200];
      offsets.forEach((dx, idx) => {
        const mx = Math.max(180, Math.min(WORLD_WIDTH - 180, enemyHouseX + dx + (this.matchRng() - 0.5) * 60));
        const my = dropY - idx * 55;
        const meteor = this.spawnProjectile(
          'cannon',
          proj.team,
          { x: mx, y: my },
          { x: driftVx, y: 16.5 + idx * 1.1 },
          true,
          true
        );
        meteor.boosted = true;
        meteor.fuseRemaining = 5.0;
      });
      this.pushEvent({
        type: 'meteor_call',
        x: enemyHouseX,
        y: 90,
        team: proj.team,
        intensity: 1.35,
        text: 'METEOR SHOWER!',
        color: meta.color,
      });
      return;
    }

    if (s.reward === 'shield_bubble') {
      const allies = Array.from(this.neighbors.values())
        .filter((n) => n.team === proj.team && n.alive)
        .sort((a, b) => a.hp + a.shieldHp - (b.hp + b.shieldHp));
      if (allies.length > 0) {
        const chosen = allies[0];
        chosen.shieldHp = Math.max(chosen.shieldHp, 40);
        this.pushEvent({
          type: 'shield_grant',
          x: chosen.body.position.x,
          y: chosen.body.position.y - 24,
          team: proj.team,
          intensity: 1.2,
          text: `${chosen.name}: SHIELD!`,
          color: meta.color,
        });
      }
      return;
    }

    if (s.reward === 'quake_rumble') {
      const enemyTeam: TeamId = proj.team === 'left' ? 'right' : 'left';
      const enemyHouseX = enemyTeam === 'left' ? LEFT_HOUSE_X : RIGHT_HOUSE_X;
      this.pushEvent({
        type: 'quake_rumble',
        x: enemyHouseX,
        y: GROUND_Y - 120,
        team: proj.team,
        intensity: 1.35,
        text: 'FOUNDATION QUAKE!',
        color: meta.color,
      });
      this.wakeTeamBlocks(enemyTeam);
      for (const blk of Array.from(this.blocks.values())) {
        if (blk.team !== enemyTeam || blk.isStatic || blk.isLandscape || blk.isNeutral) continue;
        if (blk.propKind === 'rolling_boulder' && !blk.boulderActive) {
          this.awakenRollingBoulder(blk);
          continue;
        }
        const joltX = (this.matchRng() - 0.5) * 0.08 * Math.min(2.6, blk.body.mass * 0.16);
        const joltY = -0.055 * Math.min(2.6, blk.body.mass * 0.16);
        Matter.Body.applyForce(blk.body, blk.body.position, { x: joltX, y: joltY });
        if (blk.material === 'glass' || blk.hp < blk.maxHp * 0.65) {
          this.damageBlock(blk, 18, { x: blk.body.position.x, y: blk.body.position.y });
        }
      }
      for (const nbr of this.neighbors.values()) {
        if (nbr.team !== enemyTeam || !nbr.alive) continue;
        nbr.tiltVel += (this.matchRng() > 0.5 ? 1 : -1) * 6.5;
        nbr.squash = Math.min(0.3, nbr.squash + 0.18);
      }
    }
  }

  private checkTrampolineShields(): void {
    for (const sh of this.trampolineShields) {
      stepTrampolineShield(sh, FIXED_DT);
    }
    if (this.trampolineShields.length === 0 || this.projectiles.size === 0) return;

    for (const proj of Array.from(this.projectiles.values())) {
      if (proj.detonated || proj.variant === 'donkey' || proj.variant === 'vortex') continue;
      const p1 = proj.body.position;
      const prev = this.prevPos.get(proj.id);
      const p0 = prev ? { x: prev.x, y: prev.y } : p1;
      const vel = Matter.Body.getVelocity(proj.body);

      for (const sh of this.trampolineShields) {
        if ((this.shieldStunTurns.get(sh.id) ?? 0) > 0) continue;
        const def = computeTrampolineDeflection(p1, proj.radius, vel, proj.team, sh, p0);
        if (def && def.hit) {
          Matter.Body.setPosition(proj.body, def.newPos);
          Matter.Body.setVelocity(proj.body, def.newVel);
          this.prevPos.set(proj.id, { x: def.newPos.x, y: def.newPos.y, angle: proj.body.angle });
          proj.exitedOwnHouse = true;
          proj.body.collisionFilter.mask = CAT_ALL & ~CAT_DEBRIS;
          proj.rocketHeading = undefined;
          proj.bounces += 1;
          sh.flashTimer = 0.45;
          this.pushEvent({
            type: 'trampoline_deflect',
            x: sh.x,
            y: sh.y,
            vx: def.newVel.x,
            vy: def.newVel.y,
            team: sh.team,
            intensity: 1.2,
            text: 'BOING! DEFLECTED!',
            color: '#22d3ee',
          });
          break;
        }
      }
    }
  }

  private checkArenaGadgets(): void {
    for (const g of this.arenaGadgets) {
      if ((g.pulseTimer ?? 0) > 0) {
        g.pulseTimer = Math.max(0, (g.pulseTimer ?? 0) - FIXED_DT);
      }
    }
    for (const [id, cd] of this.projGadgetCooldown) {
      const next = cd - FIXED_DT;
      if (next <= 0 || !this.projectiles.has(id)) this.projGadgetCooldown.delete(id);
      else this.projGadgetCooldown.set(id, next);
    }
    for (const [id, cd] of this.projJetstreamCooldown) {
      const next = cd - FIXED_DT;
      if (next <= 0 || !this.projectiles.has(id)) this.projJetstreamCooldown.delete(id);
      else this.projJetstreamCooldown.set(id, next);
    }

    if (this.arenaGadgets.length === 0 || this.projectiles.size === 0) return;

    for (const proj of Array.from(this.projectiles.values())) {
      if (proj.detonated || proj.variant === 'donkey' || proj.variant === 'vortex') continue;
      const p1 = proj.body.position;
      const prev = this.prevPos.get(proj.id);
      const p0 = prev ? { x: prev.x, y: prev.y } : p1;
      const vel = proj.body.velocity;

      // 1. Jetstream wind corridors continuously turbo-boost shots flying through!
      for (const g of this.arenaGadgets) {
        if (g.kind !== 'jetstream') continue;
        const halfW = (g.width ?? 470) * 0.5;
        const halfH = (g.height ?? 82) * 0.5;
        if (Math.abs(p1.x - g.x) <= halfW && Math.abs(p1.y - g.y) <= halfH) {
          const dirX = Math.abs(vel.x) > 0.8 ? Math.sign(vel.x) : proj.team === 'left' ? 1 : -1;
          const nextVx = Math.max(-29, Math.min(29, vel.x + dirX * 0.44));
          const nextVy = vel.y * 0.96;
          Matter.Body.setVelocity(proj.body, { x: nextVx, y: nextVy });
          proj.boosted = true;
          g.pulseTimer = Math.max(g.pulseTimer ?? 0, 0.25);
          if ((this.projJetstreamCooldown.get(proj.id) ?? 0) <= 0) {
            this.projJetstreamCooldown.set(proj.id, 0.45);
            this.pushEvent({
              type: 'jetstream_boost',
              x: p1.x,
              y: p1.y,
              vx: nextVx,
              vy: nextVy,
              intensity: 1.0,
              text: 'JETSTREAM!',
              color: g.color,
            });
          }
        }
      }

      if ((this.projGadgetCooldown.get(proj.id) ?? 0) > 0) continue;

      // 2. Linked Sky Warp Portals & Pinball Ricochet Bumpers
      for (const g of this.arenaGadgets) {
        if (g.kind === 'portal' && g.pairId) {
          const dist = this.distancePointToSegment(g.x, g.y, p0.x, p0.y, p1.x, p1.y);
          if (dist <= g.radius + proj.radius * 0.65) {
            const partner = this.arenaGadgets.find((o) => o.id === g.pairId);
            if (!partner) continue;
            const exit = computePortalExit({ x: vel.x, y: vel.y }, partner);
            Matter.Body.setPosition(proj.body, { x: exit.x, y: exit.y });
            Matter.Body.setVelocity(proj.body, { x: exit.vx, y: exit.vy });
            this.prevPos.set(proj.id, { x: exit.x, y: exit.y, angle: proj.body.angle });
            proj.exitedOwnHouse = true;
            proj.trickShotCount = (proj.trickShotCount ?? 0) + 1;
            proj.body.collisionFilter.mask = CAT_ALL & ~CAT_DEBRIS;
            g.pulseTimer = 0.6;
            partner.pulseTimer = 0.6;
            this.projGadgetCooldown.set(proj.id, 0.32);
            this.pushEvent({
              type: 'portal_warp',
              x: g.x,
              y: g.y,
              targetX: partner.x,
              targetY: partner.y,
              intensity: 1.15,
              text: 'WARP PORTAL!',
              color: partner.color,
            });
            break;
          }
        } else if (g.kind === 'bumper') {
          const dist = this.distancePointToSegment(g.x, g.y, p0.x, p0.y, p1.x, p1.y);
          if (dist <= g.radius + proj.radius + 4) {
            const bounce = computeBumperBounce({ x: p1.x, y: p1.y }, { x: vel.x, y: vel.y }, g);
            const pushDist = g.radius + proj.radius + 7;
            const outSpd = Math.max(0.01, Math.hypot(bounce.vx, bounce.vy));
            const outX = g.x + (bounce.vx / outSpd) * pushDist;
            const outY = g.y + (bounce.vy / outSpd) * pushDist;
            Matter.Body.setPosition(proj.body, { x: outX, y: outY });
            Matter.Body.setVelocity(proj.body, { x: bounce.vx, y: bounce.vy });
            proj.boosted = true;
            proj.trickShotCount = (proj.trickShotCount ?? 0) + 1;
            proj.exitedOwnHouse = true;
            proj.body.collisionFilter.mask = CAT_ALL & ~CAT_DEBRIS;
            g.pulseTimer = 0.55;
            this.projGadgetCooldown.set(proj.id, 0.22);
            this.pushEvent({
              type: 'bumper_bounce',
              x: g.x,
              y: g.y,
              vx: bounce.vx,
              vy: bounce.vy,
              intensity: 1.15,
              text: 'SUPER RICOCHET!',
              color: g.color,
            });
            break;
          }
        }
      }
    }
  }

  public triggerActiveAbility(team: TeamId, targetWorld?: Vec2 | null): boolean {
    if (!canTriggerAbilityInPhase(this.phase) || team !== this.activeTeam) return false;

    const active = Array.from(this.projectiles.values()).find(
      (p) => p.team === team && p.abilityChargesLeft > 0 && !p.detonated && !p.isMini
    );
    if (!active) return false;

    const pos = active.body.position;
    const vel = Matter.Body.getVelocity(active.body);

    // 1. DEATH BIRD (The Neighborhood): Multi-flap mid-air hop up to 4 times!
    if (active.weapon === 'bird') {
      active.abilityChargesLeft = Math.max(0, active.abilityChargesLeft - 1);
      if (active.abilityChargesLeft === 0) {
        active.abilityUsed = true;
      }
      const dir = active.team === 'left' ? 1 : -1;
      const nextVx = dir * Math.max(9.5, Math.min(18.5, Math.abs(vel.x) * 0.92 + 2.8));
      Matter.Body.setVelocity(active.body, { x: nextVx, y: -12.6 });
      this.pushEvent({
        type: 'squawk',
        x: pos.x,
        y: pos.y,
        weapon: 'bird',
        text: active.abilityChargesLeft > 0 ? `FLAP! (${active.abilityChargesLeft})` : 'LAST FLAP!',
        color: '#38bdf8',
      });
      return true;
    }

    // Consume single-use ability for active-special weapons
    active.abilityChargesLeft = 0;
    active.abilityUsed = true;

    // 2. TRIPLE CANNON (The Neighborhood): Splits into 3 explosive cannonballs fanning out!
    if (active.weapon === 'cannon') {
      const speed = Math.max(17, Math.hypot(vel.x, vel.y) * 1.12);
      const baseAngle = Math.atan2(vel.y, vel.x);
      const offsets = [-0.22, 0.22];
      for (const offset of offsets) {
        const a = baseAngle + offset;
        const splitShell = this.spawnProjectile(
          'cannon',
          active.team,
          { x: pos.x + Math.cos(a) * 16, y: pos.y + Math.sin(a) * 16 },
          { x: Math.cos(a) * speed, y: Math.sin(a) * speed },
          true,
          active.exitedOwnHouse
        );
        splitShell.boosted = active.boosted;
      }
      Matter.Body.setVelocity(active.body, {
        x: Math.cos(baseAngle) * speed,
        y: Math.sin(baseAngle) * speed,
      });
      this.pushEvent({
        type: 'rocket',
        x: pos.x,
        y: pos.y,
        weapon: 'cannon',
        text: 'TRIPLE CANNON!',
        color: '#f97316',
      });
      return true;
    }

    // 3. STONE THROWER (The Neighborhood): Meteor Crush Slam straight down through roofs (keeps wall-smashing power!)
    if (active.weapon === 'boulder') {
      active.armedToExplode = false;
      active.boulderSmashesLeft = Math.max(active.boulderSmashesLeft ?? 0, 2);
      Matter.Body.setVelocity(active.body, { x: vel.x * 0.3, y: 25 });
      this.pushEvent({
        type: 'boulder_crush',
        x: pos.x,
        y: pos.y,
        intensity: 1.2,
        weapon: 'boulder',
        text: 'METEOR SLAM!',
        color: '#cbd5e1',
      });
      return true;
    }

    // 3b. BOOM-COW (Catacow): Belly-Slam Stomp — cancels outward rebound and plunges straight down for MEGA MOO-BOOM!
    if (active.weapon === 'cow') {
      const slamVel = computeCowBellySlamVelocity(vel);
      active.armedToExplode = true;
      Matter.Body.setVelocity(active.body, slamVel);
      this.pushEvent({
        type: 'moo',
        x: pos.x,
        y: pos.y,
        intensity: 1.2,
        weapon: 'cow',
        text: 'BELLY SLAM!',
        color: '#fef08a',
      });
      return true;
    }

    // 3c. BAZOOKA: Armor-Buster Afterburner — straight-line lock with 3.2x Steel & 1.5x Brick anti-armor burst!
    if (active.weapon === 'babzooka') {
      const burn = computeBabzookaAfterburnerHeading(vel, active.team);
      active.afterburner = true;
      active.armedToExplode = true;
      active.rocketHeading = burn.heading;
      Matter.Body.setVelocity(active.body, {
        x: burn.heading.x * BABZOOKA_AFTERBURNER_SPEED,
        y: burn.heading.y * BABZOOKA_AFTERBURNER_SPEED,
      });
      Matter.Body.setAngle(active.body, burn.angle);
      Matter.Body.setAngularVelocity(active.body, 0);
      this.pushEvent({
        type: 'rocket',
        x: pos.x,
        y: pos.y,
        intensity: 1.25,
        weapon: 'babzooka',
        text: 'AFTERBURNER!',
        color: '#fb923c',
      });
      return true;
    }

    // 3d. SNIPER: Micro-Flak Pop — air-burst shrapnel popping right past cover or overhead props!
    if (active.weapon === 'sniper') {
      this.applyRadialExplosion(
        { x: pos.x, y: pos.y },
        SNIPER_FLAK_RADIUS,
        SNIPER_FLAK_DAMAGE,
        0.14,
        'sniper',
        { text: 'FLAK POP!', color: '#f87171' }
      );
      this.removeProjectile(active.id);
      return true;
    }

    // 4. STEERABLE FIREWORKS: Redirect toward clicked/tapped world coordinate (or tactical forward dive)!
    if (active.weapon === 'firework') {
      const steered = computeFireworkSteerHeading(pos, vel, active.team, targetWorld);
      const boostSpeed = 27;
      active.armedToExplode = true;
      active.rocketHeading = steered.heading;
      active.steerAngle = steered.angle;
      Matter.Body.setVelocity(active.body, {
        x: steered.heading.x * boostSpeed,
        y: steered.heading.y * boostSpeed,
      });
      Matter.Body.setAngle(active.body, steered.angle + Math.PI / 2);
      Matter.Body.setAngularVelocity(active.body, 0);
      this.pushEvent({
        type: 'rocket',
        x: pos.x,
        y: pos.y,
        intensity: 1.25,
        weapon: 'firework',
        text: targetWorld ? 'STEERED BOOST!' : 'FIREWORK BOOST!',
        color: '#ec4899',
      });
      return true;
    }

    // 5. BURROWING MOLE / LAWNMOWER DRILL: Power Drill Dive straight into roofs & walls!
    if (active.weapon === 'mole') {
      const diveVel = computeMoleDiveVelocity(vel, active.team);
      active.moleDigsLeft = Math.max(active.moleDigsLeft ?? 0, MOLE_BURROW_LAYERS);
      Matter.Body.setVelocity(active.body, diveVel);
      Matter.Body.setAngle(active.body, Math.atan2(diveVel.y, diveVel.x));
      this.pushEvent({
        type: 'mole_dig',
        x: pos.x,
        y: pos.y,
        team: active.team,
        weapon: 'mole',
        intensity: 1.15,
        text: 'POWER DRILL DIVE!',
        color: '#a16207',
      });
      return true;
    }

    // 6. WRECKING BOOMERANG: Mid-flight Return Whip reversing backward to smash rear facades!
    if (active.weapon === 'boomerang') {
      const whipVel = computeBoomerangWhipVelocity(vel, active.team);
      active.variant = 'returning';
      Matter.Body.setVelocity(active.body, whipVel);
      Matter.Body.setAngularVelocity(active.body, (whipVel.x >= 0 ? 1 : -1) * 0.45);
      this.pushEvent({
        type: 'boomerang_whip',
        x: pos.x,
        y: pos.y,
        vx: whipVel.x,
        vy: whipVel.y,
        team: active.team,
        weapon: 'boomerang',
        intensity: 1.2,
        text: 'RETURN WHIP!',
        color: '#14b8a6',
      });
      return true;
    }

    // 7. TACTICAL MAGNET BOMB: Detonate vortex immediately in mid-air to yank enemies & debris together!
    if (active.weapon === 'magnet') {
      this.activateMagnetVortex(active);
      return true;
    }

    // 8. BANANA BOMB (Worms W.M.D): Manual split into 5 hyper-bouncy mini-bananas right now!
    if (active.weapon === 'banana') {
      this.detonateProjectile(active);
      return true;
    }

    // 9. HOLY HAND GRENADE (Worms W.M.D): Trigger angelic choir countdown immediately!
    if (active.weapon === 'holy') {
      this.triggerHolyChoir(active);
      return true;
    }

    // 10. CONCRETE DONKEY (Worms W.M.D): Lock drop column right here & summon stone donkey!
    if (active.weapon === 'donkey' && active.variant === 'flare') {
      const dropX = pos.x;
      const ownerTeam = active.team;
      const boosted = active.boosted;
      this.removeProjectile(active.id);
      this.summonConcreteDonkey(dropX, ownerTeam, boosted);
      return true;
    }

    return false;
  }

  private prepareAiTurn(): void {
    this.refreshLoadBearingClassification();
    this.aiThinkTimer = 1.05;

    const shooterOrigin = this.getActiveShooterOrigin();
    // Strictly fire the active neighbor's locked signature weapon (or an unlocked W.M.D. Sky Surprise!)
    const activeNeighbor = this.neighbors.get(this.activeNeighborId);
    const superWep = this.getPendingSuperWeapon(this.activeTeam);
    this.aiPlannedWeapon =
      superWep && this.hasAmmo(this.activeTeam, superWep)
        ? superWep
        : (activeNeighbor?.signatureWeapon ?? this.selectedWeapon);
    this.selectedWeapon = this.aiPlannedWeapon;

    const anomalyG =
      this.activeAnomaly?.kind === 'moon_gravity' || this.mutators.has('moon_gravity') ? 0.58 : 1;
    const blockSnaps = this.buildAiBlockSnapshots();
    const neighborSnaps = this.buildAiNeighborSnapshots();
    const ownSpec = this.activeTeam === 'left' ? this.leftMapSpec : this.rightMapSpec;
    const aliveFriendly = neighborSnaps.filter((n) => n.team === this.activeTeam && n.alive).length;
    const aliveEnemy = neighborSnaps.filter((n) => n.team !== this.activeTeam && n.alive).length;
    const whiffMem = this.aiWhiffMemory[this.activeTeam];

    this.aiShotPlan = planSmartAiShot({
      team: this.activeTeam,
      shooterOrigin,
      weapon: this.aiPlannedWeapon,
      wind: this.wind,
      gravityMult: anomalyG,
      difficulty: this.aiDifficulty,
      personality: this.aiPersonality ?? undefined,
      ownFootprintWidth: ownSpec.footprintWidth,
      lastWhiffTarget: whiffMem.target,
      consecutiveWhiffs: whiffMem.count,
      aliveDiff: aliveFriendly - aliveEnemy,
      blocks: blockSnaps,
      neighbors: neighborSnaps,
      trampolineShields: this.trampolineShields,
      mysteryBoxes: Array.from(this.mysteryBoxes.values()),
      skySurprises: this.skySurprises,
      rng: this.matchRng,
    });
    this.aiPlannedPull = this.aiShotPlan.pull;
  }

  /**
   * Advances simulation by exactly one fixed 1/120s step.
   */
  public stepFixed(): void {
    if (this.destroyed) return;
    this.capturePrevTransforms();
    this.tick += 1;
    this.simTime += FIXED_DT;
    this.jointSnapEventsThisStep = 0;
    this.impactClackEventsThisStep = 0;

    if (this.settleGrace > 0) {
      this.settleGrace = Math.max(0, this.settleGrace - FIXED_DT);
      // Calibrate mortar/nail seam anchors, rest angles, chandelier mounts, and dormant boulder rest positions:
      // once lightly at tick 42, and definitively at tick 108 right before live play begins!
      if (this.tick === 42) {
        this.calibrateRestingEquilibrium(false);
      } else if (this.tick === 108) {
        this.calibrateRestingEquilibrium(true);
      }
      if (this.settleGrace <= 0 && !this.engine.enableSleeping) {
        this.engine.enableSleeping = true;
      }
    } else if (!this.engine.enableSleeping) {
      this.engine.enableSleeping = true;
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - FIXED_DT);
      if (this.bannerTimer === 0) {
        this.bannerText = null;
      }
    }

    // Advance propagating finite-speed blast shockwaves across the houses
    this.stepShockwaves();

    // Update neighbor hit flashes, impact cooldowns, pre-step velocities, KO timers & corpse cleanup
    for (const nbr of this.neighbors.values()) {
      nbr.preStepVx = nbr.body.velocity.x;
      nbr.preStepVy = nbr.body.velocity.y;
      if (this.engine.enableSleeping && nbr.alive && this.tick <= this.teamWakeUntilTick[nbr.team]) {
        this.wakeBody(nbr.body);
      }
      if (nbr.hitFlash > 0) {
        nbr.hitFlash = Math.max(0, nbr.hitFlash - FIXED_DT * 5);
      }
      if (nbr.impactDmgCooldown > 0) {
        nbr.impactDmgCooldown = Math.max(0, nbr.impactDmgCooldown - FIXED_DT);
      }
      if (nbr.pinCrushCooldown > 0) {
        nbr.pinCrushCooldown = Math.max(0, nbr.pinCrushCooldown - FIXED_DT);
      }
      if (!nbr.alive && nbr.koTimer > 0) {
        nbr.koTimer = Math.max(0, nbr.koTimer - FIXED_DT);
      }
      if (!nbr.alive && nbr.koTimer <= 0 && !nbr.corpseRemoved) {
        nbr.corpseRemoved = true;
        Matter.Composite.remove(this.world, nbr.body);
        this.bodyLookup.delete(nbr.body.id);
      }
      // Out-of-bounds KO (e.g. blasted off map)
      if (nbr.alive && (nbr.body.position.x < -120 || nbr.body.position.x > WORLD_WIDTH + 120 || nbr.body.position.y > GROUND_Y + 180)) {
        this.damageNeighbor(nbr.id, nbr.hp, 'RING OUT!');
      }
    }

    // Monitor ceiling-hung chandelier kinematic mounts: track intact ceiling smoothly, drop immediately when ceiling breaks/tilts (>13deg)/drops (>12px)!
    if (this.chandelierHooks.size > 0) {
      for (const [chId, hook] of Array.from(this.chandelierHooks.entries())) {
        const ch = this.blocks.get(chId);
        if (!ch) {
          this.chandelierHooks.delete(chId);
          continue;
        }
        const ceil = this.blocks.get(hook.ceilingBlockId);
        if (
          !ceil ||
          (this.settleGrace <= 0 &&
            !this.config.ambientPreview &&
            (Math.abs(ceil.body.angle) > 0.24 || ceil.body.position.y - ceil.restY > 18))
        ) {
          this.releaseChandelierHook(chId);
        } else {
          const targetPos = this.bodyLocalToWorld(ceil.body, hook.localOffset);
          Matter.Body.setPosition(ch.body, targetPos);
          Matter.Body.setAngle(ch.body, ceil.body.angle + hook.restRelAngle);
        }
      }
    }

    // Decay block stress/flash, tick sizzling TNT/gas-grill/boiler fuses, monitor rolling boulders & cull OOB blocks
    let activeFuses = 0;
    let boilerTopCeiling: number | null = null;
    this.blockIterBuf.length = 0;
    for (const b of this.blocks.values()) {
      this.blockIterBuf.push(b);
    }
    for (let bi = 0; bi < this.blockIterBuf.length; bi++) {
      const blk = this.blockIterBuf[bi];
      if (!this.blocks.has(blk.id)) continue;
      if (blk.hitFlash > 0) {
        blk.hitFlash = Math.max(0, blk.hitFlash - FIXED_DT);
      }
      if ((blk.electrifiedTimer ?? 0) > 0) {
        blk.electrifiedTimer = Math.max(0, (blk.electrifiedTimer ?? 0) - FIXED_DT);
      }
      // Hybrid Fire live burn phase: spreads at most once per live flame (capped at 2 live hops per turn)
      if (blk.burning && (blk.burnLiveTimer ?? 0) > 0) {
        const prevLive = blk.burnLiveTimer!;
        blk.burnLiveTimer = Math.max(0, prevLive - FIXED_DT);
        if (
          prevLive > 0.75 &&
          blk.burnLiveTimer <= 0.75 &&
          !this.config.ambientPreview &&
          this.turnLiveFireSpreads < 2
        ) {
          const candidates = Array.from(this.blocks.values()).map((c) => ({
            id: c.id,
            x: c.body.position.x,
            y: c.body.position.y,
            w: c.w,
            h: c.h,
            material: c.material,
            propKind: c.propKind,
            isStatic: c.isStatic,
            burning: c.burning,
          }));
          const spreadTargets = findFireSpreadTargets(
            [{ id: blk.id, x: blk.body.position.x, y: blk.body.position.y }],
            candidates,
            FIRE_SPREAD_RADIUS * 0.85
          );
          if (spreadTargets.length > 0) {
            const nxt = this.blocks.get(spreadTargets[0].targetId);
            if (nxt) {
              this.turnLiveFireSpreads += 1;
              blk.burnCanSpread = false;
              this.igniteBlock(nxt, { x: blk.body.position.x, y: blk.body.position.y }, false);
            }
          }
        }
      }
      if (blk.propKind === 'rolling_boulder') {
        blk.boulderPreVx = blk.body.velocity.x;
        blk.boulderPreVy = blk.body.velocity.y;
        blk.boulderPreOmega = blk.body.angularVelocity;
        if ((blk.boulderCrushCooldown ?? 0) > 0) {
          blk.boulderCrushCooldown = Math.max(0, (blk.boulderCrushCooldown ?? 0) - FIXED_DT);
        }
        if (!blk.boulderActive) {
          if (this.settleGrace <= 0 && !this.config.ambientPreview && !blk.body.isSleeping) {
            const restX = blk.boulderRestX ?? blk.body.position.x;
            const restY = blk.boulderRestY ?? blk.body.position.y;
            const dyDrop = blk.body.position.y - restY;
            const disp = Math.hypot(blk.body.position.x - restX, dyDrop);
            const spd = Math.hypot(blk.body.velocity.x, blk.body.velocity.y);
            // Only awaken when supporting blocks actually drop away underneath or a heavy direct hit knocks it loose!
            if (dyDrop > 18 || disp > 28 || spd > 3.6 || Math.abs(blk.body.angle) > 0.55) {
              this.awakenRollingBoulder(blk);
            }
          }
          // Damp tiny polygon-circle contact creep while peacefully perched on an intact ledge
          if (!blk.boulderActive && !blk.body.isSleeping) {
            const spd = Math.hypot(blk.body.velocity.x, blk.body.velocity.y);
            if (spd < 0.85) {
              Matter.Body.setVelocity(blk.body, {
                x: blk.body.velocity.x * 0.72,
                y: blk.body.velocity.y * 0.85,
              });
              Matter.Body.setAngularVelocity(blk.body, blk.body.angularVelocity * 0.65);
            }
          }
        } else if (blk.boulderActive) {
          const vx = blk.body.velocity.x;
          const vy = blk.body.velocity.y;
          if (Math.abs(vx) > 0.7 && Math.abs(vy) < 1.6) {
            // Keep rolling torque lively as it bowls through debris along floors/ground
            const targetOmega = vx / Math.max(18, blk.w * 0.5);
            Matter.Body.setAngularVelocity(blk.body, blk.body.angularVelocity * 0.75 + targetOmega * 0.25);
          }
        }
      }

      if (blk.isStatic) continue;
      if (
        this.engine.enableSleeping &&
        ((!blk.isNeutral && !blk.isLandscape && this.tick <= this.teamWakeUntilTick[blk.team]) ||
          blk.stress > 0.22 ||
          Math.abs(blk.body.velocity.x) + Math.abs(blk.body.velocity.y) > 0.14 ||
          Math.abs(blk.body.angularVelocity) > 0.005)
      ) {
        this.wakeBody(blk.body);
      }
      if (blk.tntFuse !== undefined && blk.tntFuse > 0) {
        activeFuses += 1;
        blk.tntFuse -= FIXED_DT;
        if (blk.tntFuse <= 0) {
          const pos = { x: blk.body.position.x, y: blk.body.position.y };
          this.spawnBlockDebris(blk, pos);
          this.removeBlock(blk.id);
          this.applyRadialExplosion(pos, 132, 56, 0.24, 'cannon', {
            text: 'TNT KABOOM!',
            color: '#f97316',
          });
          continue;
        }
      }

      // Interactive Propane BBQ Gas Grill: short pressurized hiss then PROPANE BOOM!
      if (blk.grillFuse !== undefined && blk.grillFuse > 0) {
        activeFuses += 1;
        blk.grillFuse -= FIXED_DT;
        if (blk.grillFuse <= 0) {
          const pos = { x: blk.body.position.x, y: blk.body.position.y };
          this.spawnBlockDebris(blk, pos);
          this.removeBlock(blk.id);
          this.applyRadialExplosion(
            pos,
            GAS_GRILL_BLAST.radius,
            GAS_GRILL_BLAST.damage,
            GAS_GRILL_BLAST.force,
            'cannon',
            {
              text: GAS_GRILL_BLAST.label,
              color: GAS_GRILL_BLAST.color,
            }
          );
          continue;
        }
      }

      // Pressurized Steam Boiler: hisses briefly, then rockets straight up through ceilings before bursting!
      if (blk.boilerFuse !== undefined && blk.boilerFuse > 0) {
        activeFuses += 1;
        blk.boilerFuse -= FIXED_DT;
        this.wakeBody(blk.body);
        Matter.Body.setVelocity(blk.body, {
          x: (this.matchRng() - 0.5) * 2.2,
          y: -1.4,
        });
        if (blk.boilerFuse <= 0) {
          blk.boilerFuse = 0;
          blk.boilerLaunching = true;
          blk.boilerFlightTime = 0.44;
          Matter.Body.setVelocity(blk.body, {
            x: (this.matchRng() - 0.5) * 2.0,
            y: -21.5,
          });
        }
        continue;
      }

      if (blk.boilerLaunching) {
        activeFuses += 1;
        blk.boilerFlightTime = (blk.boilerFlightTime ?? 0) - FIXED_DT;
        this.wakeBody(blk.body);
        Matter.Body.setVelocity(blk.body, {
          x: blk.body.velocity.x * 0.94,
          y: Math.min(blk.body.velocity.y - 1.5, -19.5),
        });
        // Smash upward through ceilings & props directly in its flight path (capped vs Steel armor!)
        for (const other of Array.from(this.blocks.values())) {
          if (other.id === blk.id || other.isStatic || !this.blocks.has(other.id)) continue;
          const dx = Math.abs(other.body.position.x - blk.body.position.x);
          const dy = blk.body.position.y - other.body.position.y;
          if (dx < (other.w + blk.w) * 0.52 && dy > 0 && dy < (other.h + blk.h) * 0.55 + 12) {
            const boilerDmg = other.material === 'steel' ? 12 : 46;
            this.damageBlock(other, boilerDmg, { x: blk.body.position.x, y: blk.body.position.y - blk.h * 0.5 });
          }
        }
        // Scald & launch nearby neighbors caught in the steam jet!
        for (const nbr of this.neighbors.values()) {
          if (!nbr.alive || nbr.impactDmgCooldown > 0) continue;
          const dist = Math.hypot(
            nbr.body.position.x - blk.body.position.x,
            nbr.body.position.y - blk.body.position.y
          );
          if (dist <= 64) {
            nbr.impactDmgCooldown = 0.24;
            this.wakeBody(nbr.body);
            Matter.Body.setVelocity(nbr.body, {
              x: nbr.body.velocity.x * 0.5 + (nbr.body.position.x >= blk.body.position.x ? 2.5 : -2.5),
              y: -12,
            });
            this.damageNeighbor(nbr.id, 24, 'SCALDED!');
          }
        }
        if (boilerTopCeiling === null) {
          boilerTopCeiling = Math.min(-120, this.getMinStructureTopY() - 120);
        }
        if ((blk.boilerFlightTime ?? 0) <= 0 || blk.body.position.y < boilerTopCeiling) {
          const pos = { x: blk.body.position.x, y: blk.body.position.y };
          this.spawnBlockDebris(blk, pos);
          this.removeBlock(blk.id);
          this.applyRadialExplosion(pos, 128, 54, 0.24, 'cannon', {
            text: 'BOILER BLAST!',
            color: '#38bdf8',
          });
        }
        continue;
      }

      // Fragile glass panes buckling past 28 deg under collapsing roofs shatter instead of propping up floors!
      if (
        this.settleGrace <= 0 &&
        !this.config.ambientPreview &&
        blk.material === 'glass' &&
        blk.propKind === undefined &&
        Math.abs(blk.body.angle) > 0.48
      ) {
        this.damageBlock(blk, blk.hp, { x: blk.body.position.x, y: blk.body.position.y });
        continue;
      }

      // Cantilever Overhang Snap: wide damaged floor/roof slabs hanging from 1 remaining support (`supportIds === 1`) creak then snap mid-span!
      if (
        this.settleGrace <= 0 &&
        !this.config.ambientPreview &&
        blk.propKind === undefined &&
        blk.fractureDepth === 0 &&
        blk.material !== 'steel' &&
        blk.material !== 'glass' &&
        blk.w >= 180 &&
        blk.w >= blk.h * 2.2 &&
        ((blk.overhangTicks ?? 0) > 0 ||
          Math.abs(blk.body.angle) >= 0.34 ||
          (blk.hp < blk.maxHp * 0.48 && Math.abs(blk.body.angle) >= 0.16))
      ) {
        const supportIds = new Set<string>();
        for (const j of this.joints) {
          if (j.blockAId === blk.id) {
            if (j.blockBId === '__ground__') {
              supportIds.add('__ground__');
            } else {
              const sup = this.blocks.get(j.blockBId);
              if (sup && sup.body.position.y > blk.body.position.y + 4) {
                supportIds.add(sup.id);
              }
            }
          } else if (j.blockBId === blk.id) {
            const sup = this.blocks.get(j.blockAId);
            if (sup && sup.body.position.y > blk.body.position.y + 4) {
              supportIds.add(sup.id);
            }
          }
        }
        // Check rotated OBB contact for physical bearing supports beneath the slab (so tilted-but-supported slabs never false-snap!)
        if (supportIds.size <= 1) {
          const halfSpan = blk.w * 0.5 + 16;
          for (const sup of this.blocks.values()) {
            if (sup.id === blk.id || sup.propKind !== undefined || supportIds.has(sup.id)) continue;
            if (sup.body.position.y <= blk.body.position.y + 6) continue;
            if (Math.abs(sup.body.position.x - blk.body.position.x) > halfSpan + sup.w * 0.5) continue;
            const supTopPt = { x: sup.body.position.x, y: sup.body.position.y - sup.h * 0.5 };
            const cp = closestPointOnOBB(supTopPt, blk.body.position, blk.w, blk.h, blk.body.angle);
            if (Math.hypot(cp.x - supTopPt.x, cp.y - supTopPt.y) <= 18) {
              supportIds.add(sup.id);
              if (supportIds.size >= 2) break;
            }
          }
        }
        // Only snap true single-support cantilevers that are critically weakened (<48% HP) or severely drooping (>=20 deg)!
        const trulyOverhanging =
          supportIds.size === 1 &&
          ((blk.hp < blk.maxHp * 0.48 && Math.abs(blk.body.angle) >= 0.16) ||
            Math.abs(blk.body.angle) >= 0.34);
        const ov = evaluateCantileverOverhang(
          {
            w: blk.w,
            h: blk.h,
            angle: trulyOverhanging ? blk.body.angle : 0,
            fractureDepth: blk.fractureDepth,
            isStatic: blk.isStatic,
            material: blk.material,
            activeBelowJoints: supportIds.size,
            overhangTicks: blk.overhangTicks ?? 0,
          },
          FIXED_DT
        );
        blk.overhangTicks = ov.nextTicks;
        blk.overhangCreaking = ov.creaking;
        if (ov.emitCreak) {
          this.pushEvent({
            type: 'structural_creak',
            x: blk.body.position.x,
            y: blk.body.position.y,
            intensity: 0.85,
          });
        }
        if (ov.shouldSnap) {
          const snapPt = { x: blk.body.position.x, y: blk.body.position.y };
          this.pushEvent({
            type: 'structural_creak',
            x: snapPt.x,
            y: snapPt.y,
            intensity: 1.0,
          });
          this.damageBlock(blk, blk.hp, snapPt);
          continue;
        }
      } else if (blk.overhangCreaking) {
        blk.overhangCreaking = false;
      }

      // Progressive cantilever overload snap: unsupported beams tilting under heavy strain (> 10 deg) snap naturally under gravity!
      if (
        this.settleGrace <= 0 &&
        !this.config.ambientPreview &&
        blk.propKind === undefined &&
        blk.fractureDepth < 2 &&
        (blk.w >= 96 || blk.h >= 96) &&
        blk.stress > 0.82 &&
        Math.abs(blk.body.angle) > 0.17
      ) {
        blk.fatigue += FIXED_DT * (blk.stress - 0.76) * 3.2;
        if (blk.fatigue >= 0.36) {
          const snapPt = { x: blk.body.position.x, y: blk.body.position.y };
          this.pushEvent({
            type: 'structural_creak',
            x: snapPt.x,
            y: snapPt.y,
            intensity: 0.9,
          });
          this.damageBlock(blk, blk.hp, snapPt);
          continue;
        }
      } else {
        blk.fatigue = Math.max(0, blk.fatigue - FIXED_DT * 0.65);
      }

      blk.stress *= 0.9;
      if (blk.body.position.x < -220 || blk.body.position.x > WORLD_WIDTH + 220 || blk.body.position.y > GROUND_Y + 200) {
        this.removeBlock(blk.id);
      }
    }
    this.blockIterBuf.length = 0;

    // Evaluate torque-carrying structural mortar/nail seam & ground-foundation anchor joints:
    // active (non-rupturing) during settleGrace so tall stacks settle cohesively without lateral drift,
    // and live (rupture-enabled) after settleGrace while skipping sleeping islands!
    if (this.joints.length > 0) {
      for (let i = this.joints.length - 1; i >= 0; i--) {
        const jnt = this.joints[i];
        const a = this.blocks.get(jnt.blockAId);
        const isGroundAnchor = jnt.blockBId === '__ground__';
        const b = isGroundAnchor ? undefined : this.blocks.get(jnt.blockBId);
        if (!a || (!isGroundAnchor && !b)) {
          this.joints.splice(i, 1);
          continue;
        }
        if (a.body.isSleeping && (isGroundAnchor || b!.body.isSleeping)) {
          continue;
        }
        const wa = this.bodyLocalToWorld(a.body, jnt.localA);
        const wb = isGroundAnchor ? jnt.localB : this.bodyLocalToWorld(b!.body, jnt.localB);
        const dx = wb.x - wa.x;
        const dy = wb.y - wa.y;
        const stretch = Math.hypot(dx, dy);
        const bAngle = isGroundAnchor ? 0 : b!.body.angle;
        const angleErr = this.normalizeAngle(bAngle - a.body.angle - jnt.restAngleDiff);

        // Zero-force deadzone keeps resting masonry/timber stacks 100% jitter-free
        if (stretch <= 0.6 && Math.abs(angleErr) <= 0.018) continue;

        const minHpRatio = isGroundAnchor
          ? a.hp / Math.max(1, a.maxHp)
          : Math.min(a.hp / Math.max(1, a.maxHp), b!.hp / Math.max(1, b!.maxHp));
        const hpScale = 0.42 + 0.58 * minHpRatio;
        const fireWeakScale = a.burning || b?.burning ? FIRE_JOINT_WEAKEN_SCALE : 1;
        const maxStretch = jnt.maxStretch * hpScale * fireWeakScale;
        const maxAngle = jnt.maxAngle * hpScale * fireWeakScale;
        const strain = computeJointStrain(stretch, angleErr, maxStretch, maxAngle);

        if (strain.ruptured && this.settleGrace <= 0 && !this.config.ambientPreview) {
          this.joints.splice(i, 1);
          this.wakeBody(a.body);
          if (b) this.wakeBody(b.body);
          if (this.jointSnapEventsThisStep < 3) {
            this.jointSnapEventsThisStep += 1;
            this.pushEvent({
              type: 'joint_snap',
              x: (wa.x + wb.x) * 0.5,
              y: (wa.y + wb.y) * 0.5,
              intensity: 0.72,
            });
          }
          continue;
        }

        a.stress = Math.max(a.stress, strain.totalStrain);
        if (b) {
          b.stress = Math.max(b.stress, strain.totalStrain);
        }

        // Real masonry/timber floor slabs are pinned/gravity-bearing on columns (resisting horizontal shear & blast lift-off),
        // NOT rigid steel cantilevers or skyhooks suspending an unsupported floor from mid-air when pillars beneath vanish!
        const isSlabColPair =
          !isGroundAnchor &&
          b !== undefined &&
          ((a.w > a.h * 2 && b.h > b.w) || (b.w > b.h * 2 && a.h > a.w));
        const isSkyhookPull =
          isSlabColPair &&
          ((a.w > a.h * 2 && b!.h > b!.w && b!.body.position.y < a.body.position.y && dy < -0.35) ||
            (b!.w > b!.h * 2 && a.h > a.w && a.body.position.y < b!.body.position.y && dy > 0.35));

        // Linear mortar/nail tension restoring force
        if (stretch > 0.6) {
          const nx = dx / stretch;
          const ny = dy / stretch;
          const bVx = isGroundAnchor ? 0 : b!.body.velocity.x;
          const bVy = isGroundAnchor ? 0 : b!.body.velocity.y;
          const relVx = bVx - a.body.velocity.x;
          const relVy = bVy - a.body.velocity.y;
          const relNormalSpeed = relVx * nx + relVy * ny;

          const minMass = isGroundAnchor ? a.body.mass : Math.min(a.body.mass, b!.body.mass);
          const forceCap = isGroundAnchor ? 0.028 * minMass : 0.018 * minMass;
          const rawForce =
            ((stretch - 0.6) * jnt.stiffness * fireWeakScale + Math.max(0, relNormalSpeed) * 0.00022) *
            minMass;
          const clampedF = Math.min(forceCap, Math.max(0, rawForce));
          if (clampedF > 0) {
            const buttVerticalDrop =
              jnt.isButtSlab && (Math.abs(dy) > 5.0 || Math.abs(angleErr) > 0.16);
            const fx = nx * clampedF;
            const fy =
              this.settleGrace > 0
                ? 0
                : ny *
                  clampedF *
                  (isSkyhookPull ? 0.05 : buttVerticalDrop ? BUTT_SLAB_STIFF_SCALE : 1.0);
            this.wakeBody(a.body);
            Matter.Body.applyForce(a.body, wa, { x: fx, y: fy });
            if (b) {
              this.wakeBody(b.body);
              Matter.Body.applyForce(b.body, wb, { x: -fx, y: -fy });
            }
          }
        }

        // Angular bending-moment torque: strong on Story 1 ground anchors & column-column seams,
        // pinned (damped, low static cantilever moment) on slab-to-column joints & dropping butt-slabs so unsupported rooms drop naturally!
        if (Math.abs(angleErr) > 0.018) {
          const bOmega = isGroundAnchor ? 0 : b!.body.angularVelocity;
          const relOmega = bOmega - a.body.angularVelocity;
          const signedErr = angleErr - Math.sign(angleErr) * 0.018;
          const buttCollapsing =
            jnt.isButtSlab && (Math.abs(dy) > 5.0 || Math.abs(angleErr) > 0.16);
          const maxAngImpulse = isGroundAnchor ? 0.018 : isSlabColPair ? 0.004 : 0.012;
          const staticStiffScale = isGroundAnchor
            ? 1.0
            : isSlabColPair
              ? 0.14
              : buttCollapsing
                ? BUTT_SLAB_STIFF_SCALE
                : 0.85;
          const angWeight = isGroundAnchor ? 0.58 : isSlabColPair ? 0.25 : 0.5;
          const angularImpulse = Math.max(
            -maxAngImpulse,
            Math.min(
              maxAngImpulse,
              (signedErr * jnt.angularStiffness * staticStiffScale + relOmega * 0.045) * angWeight
            )
          );
          this.wakeBody(a.body);
          Matter.Body.setAngularVelocity(a.body, a.body.angularVelocity + angularImpulse);
          if (b) {
            this.wakeBody(b.body);
            Matter.Body.setAngularVelocity(b.body, b.body.angularVelocity - angularImpulse);
          }
        }
      }
    }

    // Update colliding rigid-body rubble lifetime & bounds
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const deb = this.debris[i];
      deb.life -= FIXED_DT;
      if (
        deb.life <= 0 ||
        deb.body.position.x < -220 ||
        deb.body.position.x > WORLD_WIDTH + 220 ||
        deb.body.position.y > GROUND_Y + 180
      ) {
        Matter.Composite.remove(this.world, deb.body);
        this.bodyLookup.delete(deb.body.id);
        this.prevPos.delete(deb.id);
        this.debris.splice(i, 1);
      }
    }

    // Apply wind force, gravity scale, aerodynamics, Magnus spin lift, vortex physics & fuse timers
    for (const proj of Array.from(this.projectiles.values())) {
      proj.age += FIXED_DT;
      proj.preStepVx = proj.body.velocity.x;
      proj.preStepVy = proj.body.velocity.y;
      proj.preStepOmega = proj.body.angularVelocity;

      if (proj.smashCooldown && proj.smashCooldown > 0) {
        proj.smashCooldown = Math.max(0, proj.smashCooldown - FIXED_DT);
      }
      if ((proj.graceTicks ?? 0) > 0) {
        proj.graceTicks = Math.max(0, (proj.graceTicks ?? 1) - 1);
      }

      // Re-enable collisions with own house once projectile has cleared its house footprint (using cached map spec!)
      if (!proj.exitedOwnHouse) {
        const px = proj.body.position.x;
        const py = proj.body.position.y;
        const ownSpec = proj.team === 'left' ? this.leftMapSpec : this.rightMapSpec;
        const halfW = ownSpec.footprintWidth * 0.5 + 54;
        const topClearY = GROUND_Y - ownSpec.footprintHeight - 60;
        const movingBackward =
          proj.team === 'left' ? proj.body.velocity.x < -1.0 : proj.body.velocity.x > 1.0;
        const cleared =
          proj.team === 'left'
            ? px > LEFT_HOUSE_X + halfW || py < topClearY || (proj.age > 0.95 && movingBackward) || proj.age > 1.85
            : px < RIGHT_HOUSE_X - halfW || py < topClearY || (proj.age > 0.95 && movingBackward) || proj.age > 1.85;
        if (cleared) {
          proj.exitedOwnHouse = true;
          proj.body.collisionFilter.mask = CAT_ALL & ~CAT_DEBRIS;
        }
      }

      const spec = WEAPONS[proj.weapon];
      const anomalyG =
        this.activeAnomaly?.kind === 'moon_gravity' || this.mutators.has('moon_gravity') ? 0.58 : 1;
      const gScale = (spec.gravityScale ?? 1) * anomalyG;
      const wScale = spec.windScale ?? 1;

      // 0. Tactical Magnet Vortex: material-aware pull (2.8x Steel, 0.22x intact anchored, 1.18x loose) + conductive grid burst!
      if (proj.variant === 'vortex') {
        const gravityCompY = -GRAVITY_Y * 0.001 * proj.body.mass;
        Matter.Body.applyForce(proj.body, proj.body.position, { x: 0, y: gravityCompY });
        Matter.Body.setVelocity(proj.body, {
          x: proj.body.velocity.x * 0.72,
          y: proj.body.velocity.y * 0.72,
        });
        Matter.Body.setAngularVelocity(proj.body, 0.34);

        const jointCounts = new Map<string, number>();
        for (const j of this.joints) {
          jointCounts.set(j.blockAId, (jointCounts.get(j.blockAId) ?? 0) + 1);
          if (j.blockBId !== '__ground__') {
            jointCounts.set(j.blockBId, (jointCounts.get(j.blockBId) ?? 0) + 1);
          }
        }

        const vPos = proj.body.position;
        for (const blk of this.blocks.values()) {
          if (blk.isStatic || blk.isLandscape) continue;
          const f = computeMagnetPullForce(blk.body.position, vPos, blk.body.mass);
          if (f.x !== 0 || f.y !== 0) {
            const matScale = computeMagnetBlockPullScale({
              material: blk.material,
              activeJointCount: jointCounts.get(blk.id) ?? 0,
              hp: blk.hp,
              maxHp: blk.maxHp,
            });
            this.wakeBody(blk.body);
            Matter.Body.applyForce(blk.body, blk.body.position, {
              x: f.x * matScale,
              y: f.y * matScale,
            });
          }
        }
        for (const deb of this.debris) {
          const f = computeMagnetPullForce(deb.body.position, vPos, deb.body.mass);
          if (f.x !== 0 || f.y !== 0) {
            this.wakeBody(deb.body);
            Matter.Body.applyForce(deb.body, deb.body.position, f);
          }
        }
        for (const nbr of this.neighbors.values()) {
          if (!nbr.alive) continue;
          const f = computeMagnetPullForce(nbr.body.position, vPos, nbr.body.mass);
          if (f.x !== 0 || f.y !== 0) {
            this.wakeBody(nbr.body);
            Matter.Body.applyForce(nbr.body, nbr.body.position, { x: f.x * 0.55, y: f.y * 0.55 });
          }
        }

        proj.vortexPulseAccum = (proj.vortexPulseAccum ?? 0) + FIXED_DT;
        if (proj.vortexPulseAccum >= 0.24) {
          proj.vortexPulseAccum = 0;
          // Strain steel girder joints inside magnetic vortex radius!
          for (const blk of this.blocks.values()) {
            if (blk.material !== 'steel' || blk.isStatic) continue;
            if (Math.hypot(blk.body.position.x - vPos.x, blk.body.position.y - vPos.y) <= MAGNET_VORTEX_RADIUS) {
              this.crackBlockJoints(blk.id, vPos, 1.35);
            }
          }
          this.pushEvent({
            type: 'magnet_pull',
            x: vPos.x,
            y: vPos.y,
            radius: MAGNET_VORTEX_RADIUS,
            team: proj.team,
            weapon: 'magnet',
            intensity: 0.9,
            color: '#8b5cf6',
          });
        }

        proj.vortexTimer = (proj.vortexTimer ?? MAGNET_VORTEX_DURATION) - FIXED_DT;
        if (proj.vortexTimer <= 0) {
          this.pushEvent({
            type: 'magnet_burst',
            x: vPos.x,
            y: vPos.y,
            radius: 132,
            team: proj.team,
            weapon: 'magnet',
            intensity: 1.35,
            text: 'MAGNET BURST!',
            color: '#8b5cf6',
          });
          // Conductive Steel Grid surge from magnetic burst!
          this.triggerSteelElectricGrid({ x: vPos.x, y: vPos.y }, 150);
          this.detonateProjectile(proj);
          continue;
        }
      } else if ((proj.weapon === 'firework' || proj.weapon === 'babzooka') && proj.rocketHeading) {
        // 1. Fireworks Turbo Rocket or Babzooka Armor-Buster Afterburner: zero-gravity straight blazing trajectory!
        const lockSpeed = proj.weapon === 'babzooka' ? BABZOOKA_AFTERBURNER_SPEED : 27;
        Matter.Body.setVelocity(proj.body, {
          x: proj.rocketHeading.x * lockSpeed,
          y: proj.rocketHeading.y * lockSpeed,
        });
      } else if (proj.weapon === 'donkey' && proj.variant === 'donkey') {
        // 2. Concrete Donkey: heavy vertical stone plummet centered on drop column!
        const targetX = proj.donkeyTargetX ?? proj.body.position.x;
        const corrVx = (targetX - proj.body.position.x) * 0.04;
        const nextVy = Math.min(26, proj.body.velocity.y + 0.16);
        Matter.Body.setVelocity(proj.body, { x: corrVx, y: nextVy });
        Matter.Body.setAngle(proj.body, 0);
      } else {
        // Per-weapon gravity scale compensation (e.g. near-zero gravity Sniper, low-drop Babzooka)
        if (gScale !== 1) {
          const gravityCompY = -GRAVITY_Y * 0.001 * (1 - gScale) * proj.body.mass;
          Matter.Body.applyForce(proj.body, proj.body.position, { x: 0, y: gravityCompY });
        }

        // Apply horizontal wind acceleration proportional to body mass and weapon windScale
        const windForceX = this.wind * 0.000028 * wScale * proj.body.mass;
        Matter.Body.applyForce(proj.body, proj.body.position, { x: windForceX, y: 0 });

        // Wrecking Boomerang returning curve acceleration back into rear facades!
        if (proj.weapon === 'boomerang' && proj.variant === 'returning') {
          const curveAccel = computeBoomerangCurveAccel(proj.team) * (FIXED_DT * 60);
          const nextVx = Math.max(-23.5, Math.min(23.5, proj.body.velocity.x + curveAccel));
          Matter.Body.setVelocity(proj.body, { x: nextVx, y: proj.body.velocity.y });
        }

        // Keep Steerable Firework's live steering arrow updated while awaiting player tap/trigger
        if (proj.weapon === 'firework' && !proj.abilityUsed && !proj.isMini) {
          proj.steerAngle = computeFireworkSteerHeading(
            proj.body.position,
            proj.body.velocity,
            proj.team
          ).angle;
        }

        // Aerodynamic weathercocking pitch alignment for finned rockets, flares, bullets, drills & winged birds
        if (proj.weapon === 'firework' || (proj.weapon === 'donkey' && proj.variant === 'flare')) {
          Matter.Body.setAngularVelocity(
            proj.body,
            computeAerodynamicAngularVelocity(
              proj.body.velocity.x,
              proj.body.velocity.y,
              proj.body.angle,
              proj.body.angularVelocity,
              Math.PI / 2
            )
          );
        } else if (
          proj.weapon === 'bird' ||
          proj.weapon === 'sniper' ||
          proj.weapon === 'babzooka' ||
          proj.weapon === 'mole'
        ) {
          Matter.Body.setAngularVelocity(
            proj.body,
            computeAerodynamicAngularVelocity(
              proj.body.velocity.x,
              proj.body.velocity.y,
              proj.body.angle,
              proj.body.angularVelocity,
              0
            )
          );
        } else if (proj.bounces >= 1) {
          // Kutta-Joukowski Magnus spin lift on ricocheting cows, boulders, bananas, grenades & shells!
          const magnus = computeMagnusForce(
            proj.body.velocity.x,
            proj.body.velocity.y,
            proj.body.angularVelocity,
            proj.radius,
            proj.body.mass
          );
          if (magnus.x !== 0 || magnus.y !== 0) {
            Matter.Body.applyForce(proj.body, proj.body.position, magnus);
          }
        }
      }

      // 3. Holy Hand Grenade: waits to settle after bouncing (or safety age), then sings Hallelujah!
      const speed = Math.hypot(proj.body.velocity.x, proj.body.velocity.y);
      if (proj.weapon === 'holy' && proj.variant !== 'singing') {
        if ((proj.hasHit && speed < 1.9 && proj.age > 0.7) || proj.age > 2.95) {
          this.triggerHolyChoir(proj);
        }
      }

      // 4. Boom-Cow accelerating fuse tick-tock telegraphing!
      if (proj.weapon === 'cow' && proj.fuseRemaining > 0 && !proj.detonated) {
        proj.fuseTickAccum = (proj.fuseTickAccum ?? 0) + FIXED_DT;
        const tickInterval = computeFuseTickInterval(proj.fuseRemaining);
        if (proj.fuseTickAccum >= tickInterval) {
          proj.fuseTickAccum = 0;
          this.pushEvent({
            type: 'fuse_tick',
            x: proj.body.position.x,
            y: proj.body.position.y,
            team: proj.team,
            weapon: 'cow',
            intensity: proj.fuseRemaining <= 1.0 ? 1.0 : 0.6,
          });
        }
      }

      // Smart AI mid-flight special ability triggers!
      if (
        this.config.aiTeams[proj.team] &&
        proj.abilityChargesLeft > 0 &&
        !proj.isMini &&
        proj.variant !== 'vortex'
      ) {
        const aiTrig = shouldAiTriggerMidFlightAbility(
          {
            id: proj.id,
            weapon: proj.weapon,
            team: proj.team,
            x: proj.body.position.x,
            y: proj.body.position.y,
            vx: proj.body.velocity.x,
            vy: proj.body.velocity.y,
            angle: proj.body.angle,
            radius: proj.radius,
            fuseRemaining: proj.fuseRemaining,
            abilityUsed: proj.abilityUsed,
            abilityChargesLeft: proj.abilityChargesLeft,
            bounces: proj.bounces,
            armedToExplode: proj.armedToExplode,
            variant: proj.variant,
            isMini: proj.isMini,
            boosted: proj.boosted,
            age: proj.age,
            steerAngle: proj.steerAngle,
          },
          this.aiShotPlan,
          this.aiDifficulty,
          this.matchRng
        );
        if (aiTrig.trigger) {
          this.triggerActiveAbility(proj.team, aiTrig.steerTarget);
        }
      }

      if (proj.fuseRemaining > 0 && proj.variant !== 'vortex') {
        proj.fuseRemaining -= FIXED_DT;
        if (proj.fuseRemaining <= 0) {
          if (proj.weapon === 'donkey' && proj.variant === 'flare') {
            const dropX = proj.body.position.x;
            const ownerTeam = proj.team;
            const boosted = proj.boosted;
            this.removeProjectile(proj.id);
            this.summonConcreteDonkey(dropX, ownerTeam, boosted);
          } else {
            this.detonateProjectile(proj);
          }
          continue;
        }
      }

      // Clean up projectiles out of bounds or stopped
      if (
        proj.body.position.x < -300 ||
        proj.body.position.x > WORLD_WIDTH + 300 ||
        proj.body.position.y > GROUND_Y + 200
      ) {
        this.removeProjectile(proj.id);
      } else if (
        proj.age > 1.8 &&
        speed < 0.35 &&
        proj.variant !== 'singing' &&
        proj.variant !== 'donkey' &&
        proj.variant !== 'vortex'
      ) {
        if (proj.weapon === 'holy') {
          this.triggerHolyChoir(proj);
        } else {
          this.detonateProjectile(proj);
        }
      }
    }

    // Run Continuous Collision Detection (CCD) sweep for supersonic projectiles before Matter step
    this.sweepFastProjectiles();

    // Step Matter.js physics at exact 120Hz (8.333ms)
    Matter.Engine.update(this.engine, FIXED_DT * 1000);

    // Track structural motion (throttled to <=20Hz) so renderer wallpaper/ornament caches invalidate without churn
    if (this.settleGrace <= 0) {
      if (this.tick - this.lastMotionVersionTick >= 6) {
        for (const blk of this.blocks.values()) {
          if (blk.isStatic || blk.body.isSleeping) continue;
          const prev = this.prevPos.get(blk.id);
          if (!prev) continue;
          const dx = blk.body.position.x - prev.x;
          const dy = blk.body.position.y - prev.y;
          const da = Math.abs(blk.body.angle - prev.angle);
          if (dx * dx + dy * dy > 1.0 || da > 0.02) {
            this.structureVersion += 1;
            this.lastMotionVersionTick = this.tick;
            break;
          }
        }
      }
      if (
        this.loadBearingCacheVersion !== this.structureVersion &&
        (this.loadBearingCacheVersion === -1 || this.tick - this.lastLoadBearingTick >= 15)
      ) {
        this.refreshLoadBearingClassification();
      }
    }

    // Step Moving Trampoline Shields & check swept deflections, Sky Surprises, Arena Gadgets & Mystery Boxes
    this.checkTrampolineShields();
    this.stepSkySurprises();
    this.checkArenaGadgets();
    this.checkSkySurprisePickups();
    this.checkMysteryBoxPickups();

    // Update neighbor spring-pendulum torso balance & landing squash-and-stretch
    if (this.settleGrace <= 0) {
      for (const nbr of this.neighbors.values()) {
        if (!nbr.alive) continue;
        const dvx = nbr.body.velocity.x - nbr.preStepVx;
        const dvy = nbr.body.velocity.y - nbr.preStepVy;
        // Inertial lean from sudden lateral acceleration / sliding beams
        if (Math.abs(dvx) > 0.15) {
          nbr.tiltVel -= Math.max(-5.5, Math.min(5.5, dvx * 1.15));
        }
        // Vertical landing compression when decelerating downward onto a floor/beam
        if (nbr.preStepVy > 1.6 && dvy < -1.2) {
          nbr.squash = Math.min(0.28, nbr.squash + Math.min(0.22, -dvy * 0.03));
        }

        const tiltAcc = -48 * nbr.tiltAngle - 8.2 * nbr.tiltVel;
        nbr.tiltVel += tiltAcc * FIXED_DT;
        nbr.tiltAngle = Math.max(-0.56, Math.min(0.56, nbr.tiltAngle + nbr.tiltVel * FIXED_DT));

        const squashAcc = -105 * nbr.squash - 13 * nbr.squashVel;
        nbr.squashVel += squashAcc * FIXED_DT;
        nbr.squash = Math.max(-0.22, Math.min(0.32, nbr.squash + nbr.squashVel * FIXED_DT));
      }
    }

    // Skip turn progression in ambient title preview
    if (this.config.ambientPreview || this.phase === 'gameover') {
      return;
    }

    // Turn state machine
    if (this.phase === 'aiming') {
      if (this.turnTimeLimit > 0) {
        this.turnTimer = Math.max(0, this.turnTimer - FIXED_DT);
        if (this.turnTimer <= 0) {
          // Tick pick-mode reload cooldowns on timeout auto-pass
          if (this.turnOrder === 'pick') {
            for (const nbr of this.neighbors.values()) {
              if (nbr.team === this.activeTeam && nbr.alive && nbr.cooldownTurns > 0) {
                nbr.cooldownTurns = Math.max(0, nbr.cooldownTurns - 1);
              }
            }
          }
          // Auto-pass turn if timer runs out
          this.advanceTurn();
        }
      } else {
        this.turnTimer = 0;
      }
    } else if (this.phase === 'ai_thinking') {
      this.aiThinkTimer -= FIXED_DT;
      const shooterOrigin = this.getActiveShooterOrigin();

      // Telegraph AI aiming smoothly so player sees the slingshot stretch!
      if (this.aiPlannedPull) {
        const t = Math.min(1, Math.max(0, 1 - this.aiThinkTimer / 0.85));
        const eased = t * t * (3 - 2 * t);
        this.aimPreview = {
          team: this.activeTeam,
          shooterId: this.activeNeighborId,
          origin: shooterOrigin,
          pull: {
            x: this.aiPlannedPull.x * eased,
            y: this.aiPlannedPull.y * eased,
          },
          weapon: this.aiPlannedWeapon,
          active: true,
        };
      }

      if (this.aiThinkTimer <= 0 && this.aiPlannedPull) {
        this.fireShot(this.activeTeam, this.aiPlannedPull, this.aiPlannedWeapon);
        this.aiPlannedPull = null;
      }
    } else if (this.phase === 'flying') {
      if (
        this.projectiles.size === 0 &&
        this.shockwaves.length === 0 &&
        activeFuses === 0
      ) {
        this.phase = 'settling';
        this.settleTimer = DEFAULT_SETTLE_MIN_SECONDS;
        this.settleElapsed = 0;
      }
    } else if (this.phase === 'settling') {
      this.settleElapsed += FIXED_DT;
      let maxRollingBoulderSpeed = 0;
      let maxStructuralBlockSpeed = 0;
      for (const blk of this.blocks.values()) {
        if (blk.isStatic) continue;
        const spd = Math.hypot(blk.body.velocity.x, blk.body.velocity.y);
        if (blk.propKind === 'rolling_boulder' && blk.boulderActive) {
          if (spd > maxRollingBoulderSpeed) maxRollingBoulderSpeed = spd;
        } else if (spd > maxStructuralBlockSpeed) {
          maxStructuralBlockSpeed = spd;
        }
      }
      let maxAliveNeighborSpeed = 0;
      for (const nbr of this.neighbors.values()) {
        if (!nbr.alive) continue;
        const spd = Math.hypot(nbr.body.velocity.x, nbr.body.velocity.y);
        if (spd > maxAliveNeighborSpeed) maxAliveNeighborSpeed = spd;
      }
      let maxDebrisSpeed = 0;
      for (const deb of this.debris) {
        const spd = Math.hypot(deb.body.velocity.x, deb.body.velocity.y);
        if (spd > maxDebrisSpeed) maxDebrisSpeed = spd;
      }

      const decision = evaluateSettleStep(
        {
          activeProjectiles: this.projectiles.size,
          activeShockwaves: this.shockwaves.length,
          activeFuses,
          maxRollingBoulderSpeed,
          maxAliveNeighborSpeed,
          maxStructuralBlockSpeed,
          maxDebrisSpeed,
        },
        this.settleElapsed,
        this.settleTimer,
        FIXED_DT,
        DEFAULT_SETTLE_HARD_TIMEOUT
      );

      if (decision.action === 'reenter_flying') {
        this.phase = 'flying';
        this.settleTimer = 0;
      } else if (decision.action === 'continue') {
        this.settleTimer = decision.nextSettleTimer;
      } else {
        // Summarize Turn Impact Recap, update comeback Hype & AI Whiff Memory before advancing!
        const rivalTeam: TeamId = this.activeTeam === 'left' ? 'right' : 'left';
        const housePctLost = Math.max(
          0,
          this.turnStartRivalIntegrity - this.computeTeamIntegrityPct(rivalTeam)
        );
        const isMiss =
          this.turnDamageDealt <= 0 &&
          this.turnBlocksBroken <= 0 &&
          this.turnPropsTriggered <= 0 &&
          this.turnKoCount <= 0;
        const headline =
          this.turnKoCount >= 2
            ? 'MULTI-KO!'
            : this.turnKoCount === 1
              ? 'KNOCKOUT!'
              : this.turnBlocksBroken >= 6
                ? 'MEGA COLLAPSE!'
                : this.turnPropsTriggered >= 2
                  ? 'CHAIN REACTION!'
                  : this.turnDamageDealt >= 25
                    ? 'DIRECT HIT!'
                    : isMiss
                      ? 'CLEAN MISS!'
                      : undefined;

        this.turnRecap = {
          team: this.activeTeam,
          turnNumber: this.turnNumber,
          damageDealt: this.turnDamageDealt,
          blocksBroken: this.turnBlocksBroken,
          propsTriggered: this.turnPropsTriggered,
          kos: this.turnKoCount,
          housePctLost,
          headline,
          isMiss,
        };
        this.maxCollapseBlocks[this.activeTeam] = Math.max(
          this.maxCollapseBlocks[this.activeTeam],
          this.turnBlocksBroken
        );
        // Comeback Hype for defender: +1 Hype per 4% house integrity lost
        if (housePctLost >= 4) {
          this.addHype(rivalTeam, Math.floor(housePctLost / 4));
        }
        // Track AI whiff memory so Ruthless/Normal AI adapts target & trajectory after a miss
        if (isMiss) {
          const prevMem = this.aiWhiffMemory[this.activeTeam];
          this.aiWhiffMemory[this.activeTeam] = {
            target: this.aiShotPlan?.targetPos ? { ...this.aiShotPlan.targetPos } : prevMem.target,
            count: prevMem.count + 1,
          };
        } else {
          this.aiWhiffMemory[this.activeTeam] = { target: null, count: 0 };
        }
        this.liveCombo = null;

        const winner = this.checkVictoryNow();
        if (winner) {
          this.finishMatch(winner);
        } else {
          this.advanceTurn();
        }
      }
    }
  }

  private computeNextStormStrikeX(): number {
    const leftPct = this.computeTeamIntegrityPct('left');
    const rightPct = this.computeTeamIntegrityPct('right');
    const strikeTeam: TeamId =
      leftPct === rightPct
        ? this.turnNumber % 2 === 0
          ? 'left'
          : 'right'
        : leftPct > rightPct
          ? 'left'
          : 'right';
    const aliveTargets = Array.from(this.neighbors.values()).filter(
      (n) => n.team === strikeTeam && n.alive
    );
    if (aliveTargets.length > 0) {
      const picked =
        aliveTargets[Math.floor(this.matchRng() * aliveTargets.length) % aliveTargets.length];
      return Math.max(180, Math.min(WORLD_WIDTH - 180, Math.round(picked.body.position.x)));
    }
    return strikeTeam === 'left' ? LEFT_HOUSE_X : RIGHT_HOUSE_X;
  }

  private advanceTurn(): void {
    const earlyWinner = this.checkVictoryNow();
    if (earlyWinner) {
      this.finishMatch(earlyWinner);
      return;
    }

    const earnedExtraTurn = this.extraTurnCount[this.activeTeam] > 0;
    if (earnedExtraTurn) {
      this.extraTurnCount[this.activeTeam] -= 1;
    } else {
      this.activeTeam = this.activeTeam === 'left' ? 'right' : 'left';
    }
    this.turnNumber += 1;
    this.turnTimer = this.turnTimeLimit;
    this.aimPreview = null;
    this.aiShotPlan = null;
    this.liveCombo = null;
    this.wind = computeWindForMode(this.wind, this.windMode, this.turnNumber, this.matchRng());
    if (this.mutators.has('gale_winds') && this.windMode !== 'off' && Math.abs(this.wind) < 6.5) {
      const dir = this.wind === 0 ? (this.matchRng() > 0.5 ? 1 : -1) : Math.sign(this.wind);
      this.wind = Math.round(dir * (6.5 + this.matchRng() * 2.5) * 10) / 10;
    }

    // Decrement Magnet shield-jam stuns & neighbor Brace durations
    for (const [shId, turns] of Array.from(this.shieldStunTurns.entries())) {
      if (turns <= 1) this.shieldStunTurns.delete(shId);
      else this.shieldStunTurns.set(shId, turns - 1);
    }
    for (const nbr of this.neighbors.values()) {
      if (nbr.alive && nbr.bracedTurns > 0) {
        nbr.bracedTurns = Math.max(0, nbr.bracedTurns - 1);
      }
    }

    // Hybrid Fire turn burn tick: deal 22 dmg to burning wood/roof/furniture blocks & spread 1 hop cleanly (never detonating explosive barrels mid-aiming!)
    const burningBlocks = Array.from(this.blocks.values()).filter(
      (b) =>
        b.burning &&
        (b.burnTurnsLeft ?? 0) > 0 &&
        !b.isStatic &&
        b.propKind !== 'tnt' &&
        b.propKind !== 'gas_grill' &&
        b.propKind !== 'firework_stash'
    );
    if (burningBlocks.length > 0) {
      let spreadsThisTurn = 0;
      const spreadCandidates = Array.from(this.blocks.values()).map((c) => ({
        id: c.id,
        x: c.body.position.x,
        y: c.body.position.y,
        w: c.w,
        h: c.h,
        material: c.material,
        propKind: c.propKind,
        isStatic: c.isStatic,
        burning: c.burning,
      }));
      for (const blk of burningBlocks) {
        if (!this.blocks.has(blk.id)) continue;
        const pos = { x: blk.body.position.x, y: blk.body.position.y };
        if (blk.burnCanSpread && spreadsThisTurn < 2) {
          const targets = findFireSpreadTargets(
            [{ id: blk.id, x: pos.x, y: pos.y }],
            spreadCandidates,
            FIRE_SPREAD_RADIUS
          );
          if (targets.length > 0) {
            const nxt = this.blocks.get(targets[0].targetId);
            if (nxt && !nxt.burning) {
              blk.burnCanSpread = false;
              this.igniteBlock(nxt, pos, false);
              spreadsThisTurn += 1;
              const cand = spreadCandidates.find((c) => c.id === nxt.id);
              if (cand) cand.burning = true;
            }
          }
        }
        this.damageBlock(blk, FIRE_TURN_DAMAGE, pos);
        if (this.blocks.has(blk.id)) {
          blk.burnTurnsLeft = Math.max(0, (blk.burnTurnsLeft ?? 1) - 1);
          if (blk.burnTurnsLeft <= 0) {
            blk.burning = false;
            blk.burnLiveTimer = 0;
          }
        }
      }
      const postFireWinner = this.checkVictoryNow();
      if (postFireWinner) {
        this.finishMatch(postFireWinner);
        return;
      }
    }

    // Decrement Moving Trampoline Shield turn durations
    for (let i = this.trampolineShields.length - 1; i >= 0; i--) {
      this.trampolineShields[i].turnsLeft -= 1;
      if (this.trampolineShields[i].turnsLeft <= 0) {
        this.shieldStunTurns.delete(this.trampolineShields[i].id);
        this.trampolineShields.splice(i, 1);
      }
    }

    // Advance dynamic Neighborhood Anomaly timer & trigger rotating mid-match sky events (chaotic mode)!
    let newAnomalyLabel: string | null = null;
    if (this.mutators.has('moon_gravity')) {
      // Keep permanent Moon Gravity active across turns so renderer sightlines, ghost arcs, and HUD stay 100% synced!
      this.activeAnomaly = {
        kind: 'moon_gravity',
        name: 'Moon Gravity',
        tagline: '0.58x low-G arcs!',
        accentColor: '#a855f7',
        turnsLeft: 99,
      };
    } else if (this.activeAnomaly) {
      this.activeAnomaly = {
        ...this.activeAnomaly,
        turnsLeft: this.activeAnomaly.turnsLeft - 1,
      };
      if (this.activeAnomaly.turnsLeft <= 0) {
        this.activeAnomaly = null;
        if (!this.mutators.has('pinball_sky')) {
          this.arenaGadgets = [];
        }
      }
    }
    if (
      !this.mutators.has('moon_gravity') &&
      this.powerUpsMode === 'chaotic' &&
      !this.activeAnomaly &&
      this.turnNumber >= 3 &&
      (this.turnNumber - 3) % 4 === 0
    ) {
      const nextAnomaly = pickNeighborhoodAnomaly(this.matchRng, this.lastAnomalyKind ?? undefined);
      this.lastAnomalyKind = nextAnomaly.kind;
      this.activeAnomaly = nextAnomaly;
      newAnomalyLabel = nextAnomaly.name;
      if (nextAnomaly.kind === 'moon_gravity') {
        if (!this.mutators.has('pinball_sky')) {
          this.arenaGadgets = [];
        }
      } else {
        this.arenaGadgets = generateArenaGadgets(
          this.matchRng,
          this.landscapeClearY,
          Array.from(this.mysteryBoxes.values()),
          nextAnomaly.kind
        );
      }
      this.pushEvent({
        type: 'anomaly_start',
        x: WORLD_WIDTH / 2,
        y: 185,
        intensity: 1.25,
        text: `EVENT: ${nextAnomaly.name.toUpperCase()}!`,
        color: nextAnomaly.accentColor,
      });
    }

    // Contested Turn-5 Center Supply Parachute (works in both Standard & Chaotic powerUpsMode!)
    if (!this.supplyDropSpawned && this.turnNumber === 5 && this.powerUpsMode !== 'off') {
      this.supplyDropSpawned = true;
      const supplyRewards = ['shield_bubble', 'multishot_split', 'meteor_shower', 'quake_rumble'] as const;
      const chosenReward =
        supplyRewards[Math.floor(this.matchRng() * supplyRewards.length) % supplyRewards.length];
      const meta = SURPRISE_REWARD_META[chosenReward];
      const dropY = Math.min(220, GROUND_Y + this.landscapeClearY - 260);
      const supplyCrate: SkySurpriseState = {
        id: `sky_supply_${this.nextEntityUid++}`,
        kind: 'parachute',
        x: WORLD_WIDTH / 2,
        y: dropY,
        vx: (this.matchRng() - 0.5) * 14,
        vy: 26,
        radius: 32,
        reward: chosenReward,
        color: meta.color,
        accentColor: meta.accent,
        label: meta.label,
      };
      this.skySurprises.push(supplyCrate);
      this.skyBaseY.set(supplyCrate.id, supplyCrate.y);
      this.pushEvent({
        type: 'supply_drop',
        x: WORLD_WIDTH / 2,
        y: Math.max(120, dropY),
        intensity: 1.3,
        text: 'TURN-5 SUPPLY DROP!',
        color: '#facc15',
      });
    }

    // Refresh drifting Sky Surprises every 2 turns in chaotic mode (up to 2 active in the valley sky at once)
    if (this.powerUpsMode === 'chaotic' && this.turnNumber % 2 === 1 && this.skySurprises.length < 2) {
      const kind = this.matchRng() < 0.62 ? 'balloon' : 'parachute';
      const freshSky = createSkySurprise(this.matchRng, `sky_${this.nextEntityUid++}`, kind, this.landscapeClearY);
      this.skySurprises.push(freshSky);
      this.skyBaseY.set(freshSky.id, freshSky.y);
    }

    // Sudden Death 2.0: 1-turn advance telegraph column + lethal lightning + conductive steel arc + W.M.D. airdrop!
    if (this.suddenDeathTurn > 0 && this.turnNumber === this.suddenDeathTurn - 1) {
      this.pendingStormX = this.computeNextStormStrikeX();
    } else if (this.suddenDeathTurn > 0 && this.turnNumber >= this.suddenDeathTurn) {
      this.suddenDeathActive = true;
      this.suddenDeathLevel = Math.floor((this.turnNumber - this.suddenDeathTurn) / 2) + 1;

      // Drop a contested Sudden Death W.M.D. Parachute over center street on the first SD turn!
      if (!this.suddenDeathDropSpawned && this.powerUpsMode !== 'off') {
        this.suddenDeathDropSpawned = true;
        const wmdRewards = ['wmd_donkey', 'wmd_holy', 'wmd_banana'] as const;
        const chosenWmd =
          wmdRewards[Math.floor(this.matchRng() * wmdRewards.length) % wmdRewards.length];
        const meta = SURPRISE_REWARD_META[chosenWmd];
        const dropY = Math.min(200, GROUND_Y + this.landscapeClearY - 270);
        const wmdDrop: SkySurpriseState = {
          id: `sky_sd_wmd_${this.nextEntityUid++}`,
          kind: 'parachute',
          x: WORLD_WIDTH / 2,
          y: dropY,
          vx: (this.matchRng() - 0.5) * 12,
          vy: 24,
          radius: 34,
          reward: chosenWmd,
          color: meta.color,
          accentColor: meta.accent,
          label: meta.label,
        };
        this.skySurprises.push(wmdDrop);
        this.skyBaseY.set(wmdDrop.id, wmdDrop.y);
        this.pushEvent({
          type: 'supply_drop',
          x: WORLD_WIDTH / 2,
          y: Math.max(120, dropY),
          intensity: 1.4,
          text: 'SUDDEN DEATH W.M.D. DROP!',
          color: '#ef4444',
        });
      }

      const tremorForce = 0.052 + this.suddenDeathLevel * 0.018;
      this.pushEvent({
        type: 'quake_rumble',
        x: WORLD_WIDTH / 2,
        y: GROUND_Y - 120,
        intensity: 1.2 + this.suddenDeathLevel * 0.12,
        text: `SUDDEN DEATH LV.${this.suddenDeathLevel}!`,
        color: '#ef4444',
      });
      // Fatigue mortar joints during Sudden Death quakes
      this.wakeAllDynamic();
      for (const jnt of this.joints) {
        jnt.maxStretch = Math.max(3.5, jnt.maxStretch * 0.94);
      }
      const strikeCandidates: BlockEntity[] = [];
      for (const blk of Array.from(this.blocks.values())) {
        if (blk.isStatic || blk.isLandscape || blk.isNeutral) continue;
        const joltX = (this.matchRng() - 0.5) * tremorForce * Math.min(2.4, blk.body.mass * 0.15);
        const joltY = -tremorForce * 0.65 * Math.min(2.4, blk.body.mass * 0.15);
        Matter.Body.applyForce(blk.body, blk.body.position, { x: joltX, y: joltY });
        if (blk.propKind === undefined) {
          strikeCandidates.push(blk);
        }
      }

      const targetX = this.pendingStormX ?? this.computeNextStormStrikeX();
      const strikeTeam: TeamId = targetX < WORLD_WIDTH / 2 ? 'left' : 'right';
      const nearColumn = strikeCandidates
        .filter((b) => Math.abs(b.body.position.x - targetX) <= 115)
        .sort((a, b) => a.body.position.y - b.body.position.y);
      const teamTargets = strikeCandidates
        .filter((b) => b.team === strikeTeam)
        .sort((a, b) => a.body.position.y - b.body.position.y);
      const chosenStrike = nearColumn[0] ?? teamTargets[0] ?? strikeCandidates[0] ?? null;
      const strikePos: Vec2 = chosenStrike
        ? { x: chosenStrike.body.position.x, y: chosenStrike.body.position.y }
        : { x: targetX, y: GROUND_Y - 220 };
      this.pushEvent({
        type: 'storm_strike',
        x: strikePos.x,
        y: strikePos.y,
        team: strikeTeam,
        intensity: 1.4,
        text: 'LIGHTNING STRIKE!',
        color: '#facc15',
      });
      if (chosenStrike) {
        this.damageBlock(chosenStrike, 90 + this.suddenDeathLevel * 22, strikePos);
      }
      this.triggerSteelElectricGrid(strikePos, 110);
      for (const nbr of this.neighbors.values()) {
        if (!nbr.alive) continue;
        if (Math.hypot(nbr.body.position.x - strikePos.x, nbr.body.position.y - strikePos.y) <= 64) {
          this.damageNeighbor(nbr.id, 24, 'ZAPPED!');
        }
      }
      // Telegraph NEXT turn's storm column!
      this.pendingStormX = this.computeNextStormStrikeX();

      const postStormWinner = this.checkVictoryNow();
      if (postStormWinner) {
        this.finishMatch(postStormWinner);
        return;
      }
    }

    this.refreshLoadBearingClassification();
    this.selectNextActiveNeighbor(this.activeTeam);

    if (this.config.aiTeams[this.activeTeam]) {
      this.phase = 'ai_thinking';
      this.prepareAiTurn();
    } else {
      this.phase = 'aiming';
    }

    const baseTurnText = earnedExtraTurn
      ? `${TEAM_META[this.activeTeam].name}'s Extra Turn!`
      : `${TEAM_META[this.activeTeam].name}'s Turn`;
    const sdTag = this.suddenDeathActive ? ` • SUDDEN DEATH LV.${this.suddenDeathLevel}` : '';
    this.bannerText = newAnomalyLabel
      ? `${baseTurnText} • ${newAnomalyLabel}`
      : `${baseTurnText}${sdTag}`;
    this.bannerTimer = newAnomalyLabel || this.suddenDeathActive ? 2.1 : 1.45;
    this.pushEvent({
      type: 'turn_change',
      x: WORLD_WIDTH / 2,
      y: 200,
      team: this.activeTeam,
    });
  }

  private finishMatch(winner: TeamId): void {
    this.phase = 'gameover';
    this.aimPreview = null;
    const leftNeighbors = Array.from(this.neighbors.values()).filter((n) => n.team === 'left');
    const rightNeighbors = Array.from(this.neighbors.values()).filter((n) => n.team === 'right');
    const leftDestructionPct = Math.max(0, 100 - this.computeTeamIntegrityPct('left'));
    const rightDestructionPct = Math.max(0, 100 - this.computeTeamIntegrityPct('right'));
    const leftSurvivors = leftNeighbors.filter((n) => n.alive).length;
    const rightSurvivors = rightNeighbors.filter((n) => n.alive).length;

    const awards = computePartyAwards({
      winner,
      leftDestructionPct,
      rightDestructionPct,
      leftSelfDamage: this.selfDamage.left,
      rightSelfDamage: this.selfDamage.right,
      leftCratesBroken: this.cratesBroken.left,
      rightCratesBroken: this.cratesBroken.right,
      leftSniperHits: this.sniperHits.left,
      rightSniperHits: this.sniperHits.right,
      leftDirectHits: this.directHits.left,
      rightDirectHits: this.directHits.right,
      leftSurvivors,
      rightSurvivors,
      leftComeback: winner === 'left' && this.trailedByTwo.left,
      rightComeback: winner === 'right' && this.trailedByTwo.right,
      leftMaxCollapseBlocks: this.maxCollapseBlocks.left,
      rightMaxCollapseBlocks: this.maxCollapseBlocks.right,
      leftCrushKos: this.crushKos.left,
      rightCrushKos: this.crushKos.right,
      leftTrickShots: this.trickShots.left,
      rightTrickShots: this.trickShots.right,
    });

    this.matchStats = {
      winner,
      turnsPlayed: this.turnNumber,
      leftShots: this.shotsFired.left,
      rightShots: this.shotsFired.right,
      leftHits: this.shotsHit.left,
      rightHits: this.shotsHit.right,
      leftDestructionPct,
      rightDestructionPct,
      leftSurvivors,
      rightSurvivors,
      awards,
    };

    this.pushEvent({
      type: 'victory',
      x: WORLD_WIDTH / 2,
      y: 260,
      team: winner,
      text: `${TEAM_META[winner].name} Wins!`,
    });
  }

  private computeTeamBlockHp(team: TeamId): number {
    let total = 0;
    for (const blk of this.blocks.values()) {
      if (
        blk.team === team &&
        !blk.isStatic &&
        !blk.isLandscape &&
        !blk.isNeutral &&
        blk.propKind !== 'rolling_boulder'
      ) {
        total += Math.max(0, blk.hp);
      }
    }
    return total;
  }

  private computeTeamIntegrityPct(team: TeamId): number {
    const base = Math.max(1, this.initialHouseHp[team]);
    return Math.min(100, Math.max(0, Math.round((this.computeTeamBlockHp(team) / base) * 100)));
  }

  private setPrevPos(id: string, x: number, y: number, angle: number): void {
    const existing = this.prevPos.get(id);
    if (existing) {
      existing.x = x;
      existing.y = y;
      existing.angle = angle;
    } else {
      this.prevPos.set(id, { x, y, angle });
    }
  }

  private capturePrevTransforms(): void {
    for (const blk of this.blocks.values()) {
      const existing = this.prevPos.get(blk.id);
      if (existing) {
        if (blk.isStatic || blk.body.isSleeping) {
          if (
            existing.x !== blk.body.position.x ||
            existing.y !== blk.body.position.y ||
            existing.angle !== blk.body.angle
          ) {
            existing.x = blk.body.position.x;
            existing.y = blk.body.position.y;
            existing.angle = blk.body.angle;
          }
          continue;
        }
        existing.x = blk.body.position.x;
        existing.y = blk.body.position.y;
        existing.angle = blk.body.angle;
      } else {
        this.prevPos.set(blk.id, {
          x: blk.body.position.x,
          y: blk.body.position.y,
          angle: blk.body.angle,
        });
      }
    }
    for (let i = 0; i < this.debris.length; i++) {
      const deb = this.debris[i];
      this.setPrevPos(deb.id, deb.body.position.x, deb.body.position.y, deb.body.angle);
    }
    for (const nbr of this.neighbors.values()) {
      this.setPrevPos(
        nbr.id,
        nbr.body.position.x,
        nbr.body.position.y,
        nbr.alive ? nbr.tiltAngle : nbr.body.angle
      );
    }
    for (const proj of this.projectiles.values()) {
      this.setPrevPos(proj.id, proj.body.position.x, proj.body.position.y, proj.body.angle);
    }
  }

  private pushEvent(evt: SimEvent): void {
    this.pendingEvents.push(evt);
  }

  public drainEvents(): SimEvent[] {
    if (this.pendingEvents.length === 0) return [];
    const copy = this.pendingEvents;
    this.pendingEvents = [];
    return copy;
  }

  private lerpTransform(id: string, currX: number, currY: number, currAngle: number, alpha: number) {
    const prev = this.prevPos.get(id);
    if (!prev || alpha >= 0.999) {
      return { x: currX, y: currY, angle: currAngle };
    }
    // O(1) shortest angular interpolation via wrapAngleRad
    const da = wrapAngleRad(currAngle - prev.angle);
    return {
      x: prev.x + (currX - prev.x) * alpha,
      y: prev.y + (currY - prev.y) * alpha,
      angle: prev.angle + da * alpha,
    };
  }

  public getSnapshot(alpha = 1): WorldSnapshot {
    const blocks: BlockState[] = [];
    for (const blk of this.blocks.values()) {
      const t = this.lerpTransform(blk.id, blk.body.position.x, blk.body.position.y, blk.body.angle, alpha);
      blocks.push({
        id: blk.id,
        team: blk.team,
        material: blk.material,
        style: blk.style,
        propKind: blk.propKind,
        isStatic: blk.isStatic,
        isLandscape: blk.isLandscape,
        isNeutral: blk.isNeutral,
        x: t.x,
        y: t.y,
        w: blk.w,
        h: blk.h,
        angle: t.angle,
        hp: blk.hp,
        maxHp: blk.maxHp,
        fractured: blk.fractured,
        fractureDepth: blk.fractureDepth,
        fractureSide: blk.fractureSide,
        stress: blk.stress,
        tntFuse: blk.tntFuse,
        grillFuse: blk.grillFuse,
        boilerFuse: blk.boilerFuse,
        boilerLaunching: blk.boilerLaunching,
        boulderActive: blk.boulderActive,
        hitFlash: blk.hitFlash > 0 ? blk.hitFlash : undefined,
        burning: blk.burning || undefined,
        electrified: (blk.electrifiedTimer ?? 0) > 0 || undefined,
        loadBearing: blk.loadBearing || undefined,
        criticalWeak: blk.criticalWeak || undefined,
        overhangCreaking: blk.overhangCreaking || undefined,
      });
    }

    const debris: DebrisState[] = [];
    for (const deb of this.debris) {
      const t = this.lerpTransform(deb.id, deb.body.position.x, deb.body.position.y, deb.body.angle, alpha);
      debris.push({
        id: deb.id,
        team: deb.team,
        material: deb.material,
        x: t.x,
        y: t.y,
        w: deb.w,
        h: deb.h,
        angle: t.angle,
        alpha: Math.max(0, Math.min(1, deb.life / 0.55)),
        fill: deb.fill,
        stroke: deb.stroke,
      });
    }

    const neighbors: NeighborState[] = [];
    for (const nbr of this.neighbors.values()) {
      const targetAngle = nbr.alive ? nbr.tiltAngle : nbr.body.angle;
      const t = this.lerpTransform(nbr.id, nbr.body.position.x, nbr.body.position.y, targetAngle, alpha);
      neighbors.push({
        id: nbr.id,
        team: nbr.team,
        index: nbr.index,
        name: nbr.name,
        signatureWeapon: nbr.signatureWeapon,
        shirtColor: nbr.shirtColor,
        hairColor: nbr.hairColor,
        skinColor: nbr.skinColor,
        hatStyle: nbr.hatStyle,
        bodyScale: nbr.bodyScale,
        x: t.x,
        y: t.y,
        angle: t.angle,
        hp: nbr.hp,
        maxHp: nbr.maxHp,
        shieldHp: nbr.shieldHp > 0 ? nbr.shieldHp : undefined,
        cooldownTurns: nbr.cooldownTurns > 0 ? nbr.cooldownTurns : undefined,
        passiveId: nbr.passiveId,
        bracedTurns: nbr.bracedTurns > 0 ? nbr.bracedTurns : undefined,
        lastStandActive: nbr.lastStandActive || undefined,
        alive: nbr.alive,
        koTimer: nbr.koTimer,
        hitFlash: nbr.hitFlash,
        squash: nbr.squash,
      });
    }

    const projectiles: ProjectileState[] = [];
    for (const proj of this.projectiles.values()) {
      const t = this.lerpTransform(proj.id, proj.body.position.x, proj.body.position.y, proj.body.angle, alpha);
      projectiles.push({
        id: proj.id,
        weapon: proj.weapon,
        team: proj.team,
        x: t.x,
        y: t.y,
        vx: proj.body.velocity.x,
        vy: proj.body.velocity.y,
        angle: t.angle,
        radius: proj.radius,
        fuseRemaining: proj.fuseRemaining,
        abilityUsed: proj.abilityUsed,
        abilityChargesLeft: proj.abilityChargesLeft,
        bounces: proj.bounces,
        armedToExplode: proj.armedToExplode,
        variant: proj.variant,
        isMini: proj.isMini,
        boosted: proj.boosted,
        age: proj.age,
        steerAngle: proj.steerAngle,
      });
    }

    const activeProj = projectiles.find(
      (p) => p.team === this.activeTeam && (p.abilityChargesLeft ?? 0) > 0 && !p.isMini
    );
    const activeNbr = this.neighbors.get(this.activeNeighborId);

    const hud: HudSnapshot = {
      turnNumber: this.turnNumber,
      activeTeam: this.activeTeam,
      activeNeighborId: this.activeNeighborId,
      activeNeighborName: activeNbr?.name ?? TEAM_META[this.activeTeam].name,
      phase: this.phase,
      wind: this.wind,
      turnTimer: this.turnTimeLimit <= 0 ? 0 : Math.ceil(this.turnTimer),
      selectedWeapon: this.selectedWeapon,
      ammo: {
        left: { ...this.ammo.left },
        right: { ...this.ammo.right },
      },
      leftNeighbors: neighbors
        .filter((n) => n.team === 'left')
        .sort((a, b) => a.index - b.index)
        .map((n) => ({
          id: n.id,
          name: n.name,
          hp: n.hp,
          maxHp: n.maxHp,
          shieldHp: n.shieldHp,
          cooldownTurns: n.cooldownTurns,
          passiveId: n.passiveId,
          bracedTurns: n.bracedTurns,
          lastStandActive: n.lastStandActive,
          alive: n.alive,
          signatureWeapon: n.signatureWeapon,
        })),
      rightNeighbors: neighbors
        .filter((n) => n.team === 'right')
        .sort((a, b) => a.index - b.index)
        .map((n) => ({
          id: n.id,
          name: n.name,
          hp: n.hp,
          maxHp: n.maxHp,
          shieldHp: n.shieldHp,
          cooldownTurns: n.cooldownTurns,
          passiveId: n.passiveId,
          bracedTurns: n.bracedTurns,
          lastStandActive: n.lastStandActive,
          alive: n.alive,
          signatureWeapon: n.signatureWeapon,
        })),
      leftIntegrityPct: this.computeTeamIntegrityPct('left'),
      rightIntegrityPct: this.computeTeamIntegrityPct('right'),
      leftMapId: this.leftMapId,
      rightMapId: this.rightMapId,
      leftMapName: this.leftMapSpec.name,
      rightMapName: this.rightMapSpec.name,
      leftProceduralSeed: this.leftProceduralSeed,
      rightProceduralSeed: this.rightProceduralSeed,
      worldMode: this.worldMode,
      worldSeed: this.activeWorldSeed,
      biomeId: this.biomeId,
      landscapeFeature: this.landscapeFeature,
      mirrorMode: this.mirrorMode,
      canTriggerAbility: Boolean(activeProj && this.phase === 'flying'),
      activeProjectileWeapon: activeProj ? activeProj.weapon : null,
      bannerText: this.bannerText,
      activeAnomaly: this.activeAnomaly ? { ...this.activeAnomaly } : null,
      pendingSuperWeapon: {
        left: this.getPendingSuperWeapon('left'),
        right: this.getPendingSuperWeapon('right'),
      },
      turnOrder: this.turnOrder,
      overchargeTeam: {
        left: this.overchargeTeam.left,
        right: this.overchargeTeam.right,
      },
      suddenDeathActive: this.suddenDeathActive,
      suddenDeathLevel: this.suddenDeathLevel,
      neutralStructureId: this.neutralStructureId,
      tacticalTokens: {
        left: this.tacticalTokens.left,
        right: this.tacticalTokens.right,
      },
      hypeMeter: {
        left: this.hypeMeter.left,
        right: this.hypeMeter.right,
      },
      pendingStormX: this.pendingStormX,
      aiPersonality: this.aiPersonality,
      turnRecap: this.turnRecap ? { ...this.turnRecap } : null,
      liveCombo: this.liveCombo ? { ...this.liveCombo } : null,
      stats: this.matchStats,
    };

    const shockwaves: ShockwaveState[] = this.shockwaves.map((sw) => ({
      id: sw.id,
      x: sw.origin.x,
      y: sw.origin.y,
      radius: sw.prevRadius + (sw.radius - sw.prevRadius) * alpha,
      maxRadius: sw.maxRadius,
      intensity: sw.intensity,
      color: sw.color,
    }));

    const mysteryBoxes: MysteryBoxState[] = Array.from(this.mysteryBoxes.values()).map((mb) => ({
      ...mb,
    }));

    const arenaGadgets: ArenaGadgetState[] = this.arenaGadgets.map((g) => ({ ...g }));
    const skySurprises: SkySurpriseState[] = this.skySurprises.map((s) => ({ ...s }));
    const trampolineShields: TrampolineShieldState[] = this.trampolineShields.map((sh) => ({ ...sh }));

    return {
      tick: this.tick,
      time: this.simTime,
      blocks,
      debris,
      neighbors,
      projectiles,
      shockwaves,
      mysteryBoxes,
      arenaGadgets,
      skySurprises,
      trampolineShields,
      structureVersion: this.structureVersion,
      lastShotPull: {
        left: this.lastShotPull.left
          ? {
              origin: { ...this.lastShotPull.left.origin },
              pull: { ...this.lastShotPull.left.pull },
              weapon: this.lastShotPull.left.weapon,
              wind: this.lastShotPull.left.wind,
            }
          : null,
        right: this.lastShotPull.right
          ? {
              origin: { ...this.lastShotPull.right.origin },
              pull: { ...this.lastShotPull.right.pull },
              weapon: this.lastShotPull.right.weapon,
              wind: this.lastShotPull.right.wind,
            }
          : null,
      },
      aim: this.aimPreview ? { ...this.aimPreview } : null,
      hud,
    };
  }
}
