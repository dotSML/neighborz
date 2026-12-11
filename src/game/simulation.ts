import Matter from 'matter-js';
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
import { getHouseBlueprint, getHouseMapSpec, getNeighborBlueprints, HOUSE_MAP_ORDER } from './houseBlueprints.ts';
import { buildLandscapeFeatureBlocks, createSeededRng } from './proceduralWorld.ts';
import {
  ANOMALY_CATALOG,
  SURPRISE_REWARD_META,
  calculateExplosionEffect,
  calculateImpactDamage,
  calculateNeighborImpactDamage,
  calculateNeighborPinCrushDamage,
  closestPointOnOBB,
  computeAerodynamicAngularVelocity,
  computeAiPull,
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
  nextWindValue,
  pickNeighborhoodAnomaly,
  raycastSegmentAgainstOBB,
  resolveMatchWorldConfig,
  sanitizeEnabledMaps,
  type BlastOccluder,
} from './rules.ts';
import type {
  ActiveAnomalyState,
  AimPreview,
  AnomalyKind,
  ArenaGadgetState,
  BlockMaterial,
  BlockState,
  BlockStyle,
  DebrisState,
  HatStyle,
  HouseMapId,
  HudSnapshot,
  LandscapeFeatureId,
  MatchStats,
  MysteryBoxRewardKind,
  MysteryBoxState,
  NeighborState,
  ProjectileState,
  PropKind,
  ShockwaveState,
  SimEvent,
  SkySurpriseState,
  TeamId,
  TemplateMapId,
  TurnPhase,
  Vec2,
  WeaponId,
  WorldBiomeId,
  WorldMode,
  WorldSnapshot,
} from './types.ts';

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
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  fractured?: boolean;
  fractureDepth: number;
  fractureSide?: 'start' | 'end';
  stress: number;
  fatigue: number;
  restX: number;
  restY: number;
  wasDisturbed?: boolean;
  tntFuse?: number;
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
  shirtColor: string;
  hairColor: string;
  skinColor: string;
  hatStyle: HatStyle;
  bodyScale: number;
  hp: number;
  maxHp: number;
  shieldHp: number;
  alive: boolean;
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
  variant?: 'flare' | 'donkey' | 'singing' | 'mini';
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
  forceRollingBoulders?: boolean;
}

export class NeighborhoodSimulation {
  private engine: Matter.Engine;
  private world: Matter.World;
  private blocks = new Map<string, BlockEntity>();
  private debris: DebrisEntity[] = [];
  private joints: StructuralJoint[] = [];
  private neighbors = new Map<string, NeighborEntity>();
  private projectiles = new Map<string, ProjectileEntity>();
  private shockwaves: ActiveShockwave[] = [];
  private mysteryBoxes = new Map<string, MysteryBoxState>();
  private arenaGadgets: ArenaGadgetState[] = [];
  private skySurprises: SkySurpriseState[] = [];
  private skyBaseY = new Map<string, number>();
  private activeAnomaly: ActiveAnomalyState | null = null;
  private lastAnomalyKind: AnomalyKind | null = null;
  private pendingSuperWeapon: Record<TeamId, WeaponId | null> = { left: null, right: null };
  private matchRng: () => number = Math.random;
  private landscapeClearY = 0;
  private projGadgetCooldown = new Map<string, number>();
  private projJetstreamCooldown = new Map<string, number>();
  private bodyLookup = new Map<
    number,
    { kind: 'block' | 'neighbor' | 'projectile' | 'debris' | 'ground'; id: string }
  >();
  private jointSnapEventsThisStep = 0;
  private impactClackEventsThisStep = 0;

  private tick = 0;
  private simTime = 0;
  private settleGrace = 0.85; // Ignore tiny spawn-settle collisions for first 0.85s
  private turnNumber = 1;
  private activeTeam: TeamId = 'left';
  private teamShooterCursor: Record<TeamId, number> = { left: 0, right: 0 };
  private activeNeighborId = '';
  private phase: TurnPhase = 'aiming';
  private wind = 1.6;
  private turnTimer = TURN_TIME_LIMIT;
  private settleTimer = 0;
  private settleElapsed = 0;
  private aiThinkTimer = 0;
  private aiPlannedPull: Vec2 | null = null;
  private aiPlannedWeapon: WeaponId = 'cow';
  private selectedWeapon: WeaponId = 'cow';
  private bannerText: string | null = null;
  private bannerTimer = 0;
  private aimPreview: AimPreview | null = null;

  private leftMapId: HouseMapId = 'treehouse';
  private rightMapId: HouseMapId = 'galleon';
  private leftProceduralSeed: string | null = null;
  private rightProceduralSeed: string | null = null;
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
  private currentTurnScoredHit = false;
  private extraTurnTeam: TeamId | null = null;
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
    });
    this.world = this.engine.world;
    this.ammo = this.createInitialAmmo();
    this.setupCollisionHandler();
    this.resetWorld(config);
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
    if (config) {
      this.config = {
        ...this.config,
        ...config,
        aiTeams: config.aiTeams ? { ...config.aiTeams } : { ...this.config.aiTeams },
        leftMapOverride: config.leftMapOverride,
        rightMapOverride: config.rightMapOverride,
      };
    }

    this.mirrorMode = Boolean(this.config.mirrorMode);
    this.enabledMaps = sanitizeEnabledMaps(this.config.enabledMaps);
    const resolved = resolveMatchWorldConfig({
      worldMode: this.config.worldMode ?? 'templates',
      worldSeed: this.config.worldSeed,
      mirrorMode: this.mirrorMode,
      enabledMaps: this.enabledMaps,
      leftMapOverride: this.config.leftMapOverride,
      rightMapOverride: this.config.rightMapOverride,
      landscapeFeatureOverride: this.config.landscapeFeatureOverride,
    });
    this.worldMode = resolved.worldMode;
    this.activeWorldSeed = resolved.worldSeed;
    this.biomeId = resolved.biomeId;
    this.landscapeFeature = resolved.landscapeFeature;
    this.leftMapId = resolved.leftMapId;
    this.rightMapId = resolved.rightMapId;
    this.leftProceduralSeed = resolved.leftProceduralSeed;
    this.rightProceduralSeed = resolved.rightProceduralSeed;

    const matchRng = this.activeWorldSeed
      ? createSeededRng(`match::${this.activeWorldSeed}`)
      : Math.random;

    Matter.World.clear(this.world, false);
    Matter.Engine.clear(this.engine);
    this.blocks.clear();
    this.debris = [];
    this.joints = [];
    this.neighbors.clear();
    this.projectiles.clear();
    this.shockwaves = [];
    this.mysteryBoxes.clear();
    this.arenaGadgets = [];
    this.skySurprises = [];
    this.skyBaseY.clear();
    this.activeAnomaly = null;
    this.lastAnomalyKind = null;
    this.pendingSuperWeapon = { left: null, right: null };
    this.matchRng = matchRng;
    this.landscapeClearY = 0;
    this.projGadgetCooldown.clear();
    this.projJetstreamCooldown.clear();
    this.bodyLookup.clear();
    this.prevPos.clear();
    this.pendingEvents = [];

    this.tick = 0;
    this.simTime = 0;
    this.settleGrace = 0.95;
    this.turnNumber = 1;
    this.activeTeam = 'left';
    this.teamShooterCursor = { left: 0, right: 0 };
    this.wind = Math.round(((matchRng() * 2 - 1) * 3.5) * 10) / 10;
    this.turnTimer = TURN_TIME_LIMIT;
    this.settleTimer = 0;
    this.aiThinkTimer = 0;
    this.aiPlannedPull = null;
    this.aimPreview = null;
    this.matchStats = null;
    this.shotsFired = { left: 0, right: 0 };
    this.shotsHit = { left: 0, right: 0 };
    this.currentTurnScoredHit = false;
    this.extraTurnTeam = null;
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

    // Spawn both colossal 6-story houses & 6-member families (sometimes with perched Giant Rolling Boulders!)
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

    // Spawn natural center-valley landscape features (mountains, canyon bridges, volcanoes, glaciers, giant redwoods, floating rock isles!)
    const landscapeClearY = this.spawnLandscapeFeature();
    this.landscapeClearY = landscapeClearY;

    // Spawn stationary Mystery Boxes ONCE at match start in a fresh varied street formation
    // (fixed once spawned: zero movement/bobbing, automatically cleared above natural valley terrain)
    if (!this.config.ambientPreview) {
      const { boxes } = generateMysteryBoxLayout(matchRng, undefined, landscapeClearY);
      for (const box of boxes) {
        this.mysteryBoxes.set(box.id, box);
      }

      // Interactive mid-valley Arena Gadgets (linked warp portals, ricochet bumpers, jetstream wind tunnels!)
      this.arenaGadgets = generateArenaGadgets(matchRng, landscapeClearY, boxes);

      // Initial drifting Hot-Air Mystery Balloon carrying wild W.M.D. & team surprise rewards!
      const initBalloon = createSkySurprise(matchRng, `sky_${this.nextEntityUid++}`, 'balloon', landscapeClearY);
      this.skySurprises.push(initBalloon);
      this.skyBaseY.set(initBalloon.id, initBalloon.y);
    }

    // Record baseline house integrity HP
    this.initialHouseHp = {
      left: this.computeTeamBlockHp('left'),
      right: this.computeTeamBlockHp('right'),
    };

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
            density: mat.density,
            friction: isStaticTerrain ? 1.0 : mat.friction,
            frictionStatic: 1.0,
            restitution: isStaticTerrain ? 0.1 : mat.restitution,
            frictionAir: 0.01,
            angle: bp.angle ?? 0,
            chamfer: { radius: isStaticTerrain ? 6 : 2 },
            collisionFilter: { category: CAT_GROUND, mask: CAT_ALL },
            label: id,
          });
      Matter.Composite.add(this.world, body);
      const blockHp = isStaticTerrain ? 99999 : bp.propKind === 'tnt' ? 28 : isRollingBoulder ? 460 : mat.hp;
      const entity: BlockEntity = {
        id,
        team: 'left',
        material: bp.material,
        style: bp.style,
        propKind: bp.propKind,
        isStatic: isStaticTerrain ? true : undefined,
        isLandscape: true,
        w: bp.w,
        h: bp.h,
        hp: blockHp,
        maxHp: blockHp,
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

    // Anchor dynamic natural terrain pieces (e.g. glacier spires, canyon bridge, redwood upper trunk) cleanly onto static rock bases!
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
            maxStretch: 34,
            maxAngle: 0.42,
            stiffness: 0.36,
            angularStiffness: 0.3,
          });
          break;
        }
      }
    }
    return minClearY;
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
      const mat = MATERIAL_PROPS[bp.material];
      const id = `blk_${team}_${this.nextEntityUid++}`;
      const isRollingBoulder = bp.propKind === 'rolling_boulder';
      const isStaticPlatform = bp.isStatic === true;
      const isGroundAnchor =
        !isStaticPlatform &&
        bp.y + bp.h * 0.5 >= -14 &&
        bp.propKind === undefined &&
        (bp.material === 'brick' || bp.material === 'wood' || bp.material === 'roof');
      const body = isRollingBoulder
        ? Matter.Bodies.circle(houseX + bp.x, GROUND_Y + bp.y, bp.w * 0.5, {
            // Starts at calm roof-like rest density so supporting wooden/stone slabs stay 100% motionless;
            // dynamically shifts to colossal juggernaut density (0.0145) the instant its support breaks!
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
            density: mat.density,
            friction: isGroundAnchor || isStaticPlatform ? 1.0 : mat.friction,
            frictionStatic: 1.0,
            restitution: isStaticPlatform ? 0.08 : mat.restitution,
            frictionAir: 0.01,
            angle: bp.angle ?? 0,
            chamfer: { radius: isStaticPlatform ? 6 : 2 },
            collisionFilter: { category: houseCategory, mask: CAT_ALL },
            label: id,
          });
      Matter.Composite.add(this.world, body);
      const blockHp = isStaticPlatform ? 99999 : bp.propKind === 'tnt' ? 28 : isRollingBoulder ? 460 : mat.hp;
      const entity: BlockEntity = {
        id,
        team,
        material: bp.material,
        style: bp.style,
        propKind: bp.propKind,
        isStatic: isStaticPlatform ? true : undefined,
        w: bp.w,
        h: bp.h,
        hp: blockHp,
        maxHp: blockHp,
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
        body,
      };
      this.blocks.set(id, entity);
      this.bodyLookup.set(body.id, { kind: 'block', id });
      if (isStaticPlatform) {
        spawnedStaticPlatforms.push(entity);
      } else if (bp.material === 'wood' || bp.material === 'brick' || bp.material === 'roof') {
        spawnedStructural.push(entity);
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
        const isMasonry = blk.material === 'brick';
        const anchorWorldX = blk.body.position.x;
        const anchorWorldY = anchorSurfaceY;
        this.joints.push({
          id: `jnt_${this.nextEntityUid++}`,
          blockAId: blk.id,
          blockBId: '__ground__',
          localA: this.worldToBodyLocal(blk.body, anchorWorldX, anchorWorldY),
          localB: { x: anchorWorldX, y: anchorWorldY },
          restAngleDiff: this.normalizeAngle(-blk.body.angle),
          maxStretch: isMasonry ? 13.0 : 10.5,
          maxAngle: isMasonry ? 0.36 : 0.42,
          stiffness: isMasonry ? 0.0011 : 0.00088,
          angularStiffness: isMasonry ? 0.068 : 0.054,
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
          const isMasonry = a.material === 'brick' || b.material === 'brick';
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

    const neighborBps = getNeighborBlueprints(team, mapId, proceduralSeed);
    const neighborMaxHp = NEIGHBOR_MAX_HP;
    neighborBps.forEach((nbp, idx) => {
      const id = `nbr_${team}_${idx}`;
      const bodyScale = nbp.bodyScale ?? 1;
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
        shirtColor: nbp.shirtColor,
        hairColor: nbp.hairColor,
        skinColor: nbp.skinColor,
        hatStyle: nbp.hatStyle,
        bodyScale,
        hp: neighborMaxHp,
        maxHp: neighborMaxHp,
        shieldHp: 0,
        alive: true,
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
    let r = a;
    while (r > Math.PI) r -= Math.PI * 2;
    while (r < -Math.PI) r += Math.PI * 2;
    return r;
  }

  private setupCollisionHandler(): void {
    Matter.Events.on(this.engine, 'collisionStart', (event) => {
      if (this.settleGrace > 0 || this.config.ambientPreview) return;

      for (const pair of event.pairs) {
        const a = this.bodyLookup.get(pair.bodyA.id);
        const b = this.bodyLookup.get(pair.bodyB.id);
        if (!a || !b) continue;

        const rvx = pair.bodyA.velocity.x - pair.bodyB.velocity.x;
        const rvy = pair.bodyA.velocity.y - pair.bodyB.velocity.y;
        const relSpeed = Math.hypot(rvx, rvy);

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

        // Projectile hitting something (may cleave straight through fragile glass!)
        let cleaved = false;
        if (a.kind === 'projectile') {
          cleaved = this.handleProjectileImpact(a.id, b, relSpeed, contactPt);
        }
        if (b.kind === 'projectile') {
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

        // Block-to-block & heavy ground-slam structural impact damage + tactile clack/dust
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
            this.pushEvent({
              type: isGroundHit ? 'debris_dust' : 'impact_clack',
              x: contactPt.x,
              y: isGroundHit ? GROUND_Y - 2 : contactPt.y,
              intensity: heavyIntensity,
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
    });

    // Continuous crushing / pinning under collapsed beams, walls & roofs (OG rapid-crush feel!)
    Matter.Events.on(this.engine, 'collisionActive', (event) => {
      if (this.settleGrace > 0 || this.config.ambientPreview) return;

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

          // Only collapsed/shifted structural blocks or rolling boulders crush from above — never undisturbed resting ceilings!
          const isHeavyStruct =
            blk.material === 'wood' ||
            blk.material === 'brick' ||
            blk.material === 'roof' ||
            blk.propKind === 'rolling_boulder';
          if (!isHeavyStruct) continue;

          const distFromRest = Math.hypot(
            blk.body.position.x - blk.restX,
            blk.body.position.y - blk.restY
          );
          const blkSpeed = Math.hypot(blk.body.velocity.x, blk.body.velocity.y);
          // Only crush when a heavy beam has genuinely fallen/tilted onto them — never on minor blast tremors!
          const isCollapsedOrShifted =
            distFromRest > 20 ||
            Math.abs(blk.body.angle) > 0.2 ||
            blk.body.velocity.y > 0.75;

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
        if (dmg >= 8) {
          nbr.pinCrushCooldown = 0.14;
          nbr.squash = 0.34;
          this.damageNeighbor(neighborId, dmg, rec.pinnedBelow ? 'SQUISHED!' : 'CRUSHED!');
        }
      }
    });
  }

  private awakenRollingBoulder(blk: BlockEntity): void {
    if (blk.boulderActive) return;
    blk.boulderActive = true;
    Matter.Body.setDensity(blk.body, 0.0145);
    blk.body.friction = 0.22;
    blk.body.frictionStatic = 0.25;
    blk.body.frictionAir = 0.0018;
    blk.body.restitution = 0.26;

    const houseCenterX = blk.team === 'left' ? LEFT_HOUSE_X : RIGHT_HOUSE_X;
    const vx = blk.body.velocity.x;
    const rollDir =
      Math.abs(vx) > 0.45
        ? Math.sign(vx)
        : Math.abs(houseCenterX - blk.body.position.x) > 40
          ? Math.sign(houseCenterX - blk.body.position.x)
          : blk.team === 'left'
            ? 1
            : -1;
    Matter.Body.setVelocity(blk.body, {
      x: vx + rollDir * 1.45,
      y: Math.max(blk.body.velocity.y, 0.35),
    });
    Matter.Body.setAngularVelocity(blk.body, blk.body.angularVelocity + rollDir * 0.065);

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

    const preVx = blk.boulderPreVx ?? blk.body.velocity.x;
    const preVy = blk.boulderPreVy ?? blk.body.velocity.y;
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
        prevBlockExists && (!this.blocks.has(target.id) || (target.tntFuse ?? 0) > 0);
      if (shatteredOrIgnited) {
        // Momentum-conserving crush-through with realistic kinetic energy bleed on each smashed wall/slab
        Matter.Body.setVelocity(blk.body, {
          x: preVx * 0.74,
          y: preVy * 0.74,
        });
        Matter.Body.setAngularVelocity(blk.body, (blk.boulderPreOmega ?? blk.body.angularVelocity) * 0.82);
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

    const isOpponentTarget =
      (other.kind === 'block' && this.blocks.get(other.id)?.team !== proj.team) ||
      (other.kind === 'neighbor' && this.neighbors.get(other.id)?.team !== proj.team);

    if (isOpponentTarget && !this.currentTurnScoredHit) {
      this.currentTurnScoredHit = true;
      this.shotsHit[proj.team] += 1;
    }

    // GLASS WINDOW CLEAVING ("Smash-Through" Momentum Conservation!):
    // Fast projectiles smash straight through fragile glass panes into interior rooms instead of stopping outside!
    if (other.kind === 'block' && proj.variant !== 'flare' && proj.variant !== 'donkey') {
      const blk = this.blocks.get(other.id);
      const preSpeed = Math.hypot(proj.preStepVx, proj.preStepVy);
      if (blk && blk.material === 'glass' && preSpeed >= 4.2) {
        const keepRatio =
          proj.weapon === 'sniper'
            ? 0.95
            : proj.weapon === 'boulder'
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

        this.spawnBlockDebris(blk, contactPt, { x: proj.preStepVx * 0.45, y: proj.preStepVy * 0.45 });
        this.pushEvent({
          type: 'glass_cleave',
          x: contactPt.x,
          y: contactPt.y,
          vx: proj.preStepVx,
          vy: proj.preStepVy,
          intensity: 1.0,
        });
        this.removeBlock(blk.id);
        return true;
      }
    }

    // Direct projectile hit on an opponent neighbor delivers immediate punchy damage!
    if (other.kind === 'neighbor' && isOpponentTarget && relSpeed > 2.0 && proj.variant !== 'flare') {
      const baseDmg = proj.isMini
        ? 22
        : proj.weapon === 'sniper'
          ? 58
          : proj.weapon === 'boulder'
            ? 44
            : proj.weapon === 'babzooka'
              ? 38
              : 30;
      const dmg = Math.round(baseDmg * (proj.boosted ? 1.35 : 1));
      const callout =
        proj.weapon === 'sniper'
          ? 'SNIPED!'
          : proj.weapon === 'boulder'
            ? 'BOULDERED!'
            : 'DIRECT HIT!';
      this.damageNeighbor(other.id, dmg, callout);
    }

    // 1. CATACOW (The Neighborhood): Mini-booms on Bounces 1 & 2, then MEGA MOO-BOOM on 3rd impact!
    if (proj.weapon === 'cow' && other.kind !== 'projectile') {
      if (proj.armedToExplode || proj.bounces >= 2) {
        this.detonateProjectile(proj);
        return false;
      }
      if (relSpeed > 1.8 && (proj.smashCooldown ?? 0) <= 0) {
        proj.smashCooldown = 0.12;
        proj.bounces += 1;
        proj.hasHit = true;
        proj.fuseRemaining = Math.max(proj.fuseRemaining, 2.5);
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

    // 2. TODDLER SNIPER (The Neighborhood): Flat armor-piercing round that cleaves wood/prop walls!
    if (proj.weapon === 'sniper' && other.kind !== 'projectile') {
      if (other.kind === 'block' && (proj.sniperPiercesLeft ?? 0) > 0) {
        const blk = this.blocks.get(other.id);
        if (blk && (blk.material === 'wood' || blk.material === 'prop')) {
          proj.sniperPiercesLeft = (proj.sniperPiercesLeft ?? 1) - 1;
          proj.preStepVx *= 0.82;
          proj.preStepVy *= 0.82;
          Matter.Body.setVelocity(proj.body, { x: proj.preStepVx, y: proj.preStepVy });
          Matter.Body.setAngularVelocity(proj.body, 0);
          this.damageBlock(blk, Math.round(165 * (proj.boosted ? 1.4 : 1)), contactPt);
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

    // 3. DEATH BIRD (The Neighborhood): Flappy bomber — explodes immediately on solid impact!
    if (proj.weapon === 'bird' && other.kind !== 'projectile' && relSpeed > 2.4) {
      this.detonateProjectile(proj);
      return false;
    }

    // 4. TRIPLE CANNON (The Neighborhood): Heavy explosive shells (both main & split shells)
    if (proj.weapon === 'cannon' && other.kind !== 'projectile' && relSpeed > 2.4) {
      this.detonateProjectile(proj);
      return false;
    }

    // 5. STONE THROWER (The Neighborhood): Crushing granite boulder smashing through up to 3 walls/floors!
    if (proj.weapon === 'boulder' && other.kind !== 'projectile') {
      if (
        !proj.armedToExplode &&
        other.kind === 'block' &&
        (proj.boulderSmashesLeft ?? 0) > 0 &&
        (proj.smashCooldown ?? 0) <= 0
      ) {
        const blk = this.blocks.get(other.id);
        if (blk) {
          proj.boulderSmashesLeft = (proj.boulderSmashesLeft ?? 1) - 1;
          proj.smashCooldown = 0.06;
          proj.hasHit = true;
          proj.preStepVx *= 0.78;
          proj.preStepVy *= 0.78;
          this.damageBlock(blk, Math.round(170 * (proj.boosted ? 1.4 : 1)), contactPt);
          this.applyRadialExplosion(
            contactPt,
            88 * (proj.boosted ? 1.18 : 1),
            34 * (proj.boosted ? 1.38 : 1),
            0.18 * (proj.boosted ? 1.18 : 1),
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
          Matter.Body.setVelocity(proj.body, { x: proj.preStepVx, y: proj.preStepVy });
          return true;
        }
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

    // 6. BABZOOKA (The Neighborhood): Heavy high-explosive RPG warhead!
    if (proj.weapon === 'babzooka' && other.kind !== 'projectile' && (proj.abilityUsed || relSpeed > 2.0)) {
      this.detonateProjectile(proj);
      return false;
    }

    // 7. FIREWORKS (The Neighborhood): Explodes in a starburst blast on solid impact (+24% if turbo-boosted!)
    if (proj.weapon === 'firework' && other.kind !== 'projectile' && (proj.abilityUsed || relSpeed > 2.8)) {
      this.detonateProjectile(proj);
      return false;
    }

    // 8. BANANA BOMB (Worms W.M.D): Super-bouncy banana that bursts into 5 hyper-bouncy mini-bananas!
    if (proj.weapon === 'banana' && other.kind !== 'projectile') {
      if (proj.isMini) {
        if (other.kind === 'neighbor') {
          this.detonateProjectile(proj);
          return false;
        }
        proj.bounces += 1;
        proj.hasHit = true;
        Matter.Body.setAngularVelocity(
          proj.body,
          Math.max(-0.5, Math.min(0.5, proj.body.velocity.x * 0.036))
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
        const nextVx = proj.body.velocity.x * 0.85 + bouncePush;
        Matter.Body.setVelocity(proj.body, {
          x: nextVx,
          y: Math.min(-11.0, -Math.abs(proj.body.velocity.y) * 0.85 - 4.5),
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

    // 9. HOLY HAND GRENADE (Worms W.M.D): Bounces heavily & waits to settle before singing Hallelujah!
    if (proj.weapon === 'holy' && other.kind !== 'projectile') {
      proj.bounces += 1;
      proj.hasHit = true;
      Matter.Body.setAngularVelocity(
        proj.body,
        Math.max(-0.35, Math.min(0.35, proj.body.velocity.x * 0.025))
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

    // 10. CONCRETE DONKEY (Worms W.M.D): Target Flare summons giant stone donkey from the sky!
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

  private damageBlockFromCollision(
    blockId: string,
    relSpeed: number,
    otherMass: number,
    isProjectile: boolean,
    contactPt: Vec2
  ): void {
    const blk = this.blocks.get(blockId);
    if (!blk) return;
    const mat = MATERIAL_PROPS[blk.material];
    // Sturdy wood/brick/roof beams stay resilient (0.24x self-impact) so minor shifts don't chain-shatter walls,
    // while brittle glass panes shatter cleanly if a heavy floor/roof collapses onto them!
    const collisionMult = isProjectile ? 1.05 : blk.material === 'glass' ? 0.95 : 0.24;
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

    const isOverhead = debrisBody.position.y < nbr.body.position.y - 4 && debrisBody.velocity.y > 1.2;
    const raw = Math.round((relSpeed - 2.8) * (isOverhead ? 7.2 : 4.5));
    const dmg = Math.min(34, raw);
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

    // Falling onto ground OR plummeting onto a lower floor/rubble slab both count as lethal fall-slams!
    const isFloorFallSlam =
      otherKind === 'block' &&
      otherBody.position.y > nbr.body.position.y + 8 &&
      nbr.preStepVy > 3.4;
    const isGroundSlam = otherKind === 'ground' || isFloorFallSlam;

    // Tactile landing squash & jostle wobble even on non-lethal landings/bumps!
    if (isGroundSlam && nbr.preStepVy > 2.0) {
      nbr.squash = Math.min(0.32, nbr.squash + Math.min(0.26, nbr.preStepVy * 0.036));
    } else if (otherKind === 'block' && relSpeed > 1.75) {
      const pushDir = nbr.body.position.x >= otherBody.position.x ? 1 : -1;
      nbr.tiltVel += pushDir * Math.min(5.0, relSpeed * 0.5);
      nbr.squash = Math.min(0.28, nbr.squash + 0.12);
    }

    if (nbr.impactDmgCooldown > 0) return;

    // Overhead crush: a falling or tipping structural block slamming down onto the neighbor from above!
    const isOverheadCrush =
      otherKind === 'block' &&
      otherBody.position.y < nbr.body.position.y - 4 &&
      (otherBody.velocity.y > 0.75 || Math.abs(otherBody.angularVelocity) > 0.04);

    const effectiveSpeed = isGroundSlam ? Math.max(relSpeed, nbr.preStepVy) : relSpeed;
    const dmg = Math.round(calculateNeighborImpactDamage(effectiveSpeed, otherBody.mass, isOverheadCrush, isGroundSlam));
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
            : blk.propKind === 'tnt'
              ? '#dc2626'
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
          ? 8 + Math.random() * 8
          : Math.max(9, Math.min(26, (Math.max(blk.w, blk.h) * 0.24) * (0.75 + Math.random() * 0.5)));
      const ch =
        blk.material === 'glass'
          ? 5 + Math.random() * 6
          : Math.max(7, Math.min(14, Math.min(blk.w, blk.h) * (0.55 + Math.random() * 0.35)));

      const spreadX = (Math.random() - 0.5) * Math.min(blk.w * 0.7, 46);
      const spreadY = (Math.random() - 0.5) * Math.min(blk.h * 0.7, 46);
      const sx = blk.body.position.x + spreadX;
      const sy = Math.min(GROUND_Y - ch, blk.body.position.y + spreadY);

      const body = Matter.Bodies.rectangle(sx, sy, cw, ch, {
        density: mat.density * 0.65,
        friction: mat.friction,
        restitution: Math.min(0.45, mat.restitution + 0.14),
        frictionAir: 0.01,
        angle: blk.body.angle + (Math.random() - 0.5) * 0.7,
        chamfer: { radius: 1.5 },
        collisionFilter: {
          category: CAT_DEBRIS,
          mask: CAT_GROUND | CAT_LEFT_HOUSE | CAT_RIGHT_HOUSE | CAT_DEBRIS,
        },
        label: id,
      });

      const outDx = sx - originPt.x;
      const outDy = sy - originPt.y;
      const outDist = Math.max(1, Math.hypot(outDx, outDy));
      const kick = 3.2 + Math.random() * 4.8;
      const vx =
        blk.body.velocity.x +
        (biasVel ? biasVel.x : (outDx / outDist) * kick) +
        (Math.random() - 0.5) * 3.2;
      const vy =
        blk.body.velocity.y +
        (biasVel ? biasVel.y : (outDy / outDist) * kick - 2.6) -
        Math.random() * 2.4;

      Matter.Body.setVelocity(body, { x: vx, y: vy });
      Matter.Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.42);
      Matter.Composite.add(this.world, body);

      const maxLife = 2.6 + Math.random() * 1.1;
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

  private damageBlock(blk: BlockEntity, amount: number, impactPoint?: Vec2): void {
    if (blk.isStatic || amount <= 0 || !this.blocks.has(blk.id)) return;
    if (blk.tntFuse !== undefined && blk.tntFuse > 0) return; // Already sizzling toward detonation!
    if ((blk.boilerFuse !== undefined && blk.boilerFuse > 0) || blk.boilerLaunching) return; // Already pressurizing/launching!
    blk.hp -= amount;
    if (blk.hp > 0) return;

    const overkill = -blk.hp;
    const pos = { x: blk.body.position.x, y: blk.body.position.y };
    const hitPt = impactPoint ?? pos;
    const isTnt = blk.propKind === 'tnt';
    const isBoiler = blk.propKind === 'steam_boiler';

    // STAGGERED TNT CHAIN-REACTION IGNITION:
    // Instead of popping on the exact same millisecond, ignite a sizzling 0.09-0.14s fuse for dramatic chain cascades!
    if (isTnt && this.settleGrace <= 0 && !this.config.ambientPreview) {
      blk.hp = 1;
      blk.tntFuse = 0.085 + Math.random() * 0.055;
      Matter.Body.setVelocity(blk.body, {
        x: blk.body.velocity.x + (Math.random() - 0.5) * 1.4,
        y: Math.min(blk.body.velocity.y, -2.4),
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

    // PRESSURIZED STEAM BOILER LAUNCH:
    // Hisses & shudders for 0.18s, then rockets straight up through upper floors before popping!
    if (isBoiler && this.settleGrace <= 0 && !this.config.ambientPreview) {
      blk.hp = 1;
      blk.boilerFuse = 0.18;
      Matter.Body.setVelocity(blk.body, {
        x: blk.body.velocity.x * 0.3,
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
    // Massive 6-story beams snap into 2 buckling sub-beams, which can snap again under subsequent blasts/collapses!
    if (
      !isTnt &&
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
          vx: blk.body.velocity.x,
          vy: blk.body.velocity.y,
          angularVelocity: blk.body.angularVelocity,
        },
        hitPt,
        blk.fractureDepth
      );

      if (pieces) {
        const houseCategory = blk.team === 'left' ? CAT_LEFT_HOUSE : CAT_RIGHT_HOUSE;
        const mat = MATERIAL_PROPS[blk.material];
        const nextDepth = blk.fractureDepth + 1;
        const subHp = Math.max(22, Math.round(blk.maxHp * (nextDepth === 1 ? 0.42 : 0.36)));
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
            collisionFilter: { category: houseCategory, mask: CAT_ALL },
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
            w: spec.w,
            h: spec.h,
            hp: subHp,
            maxHp: subHp,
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
    this.spawnBlockDebris(blk, hitPt);
    this.removeBlock(blk.id);

    const evtType =
      blk.material === 'glass'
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

    // Reactive Architectural House Surprises!
    if (this.settleGrace <= 0 && !this.config.ambientPreview && destroyedPropKind) {
      if (destroyedPropKind === 'firework_stash') {
        this.pushEvent({
          type: 'firework_stash_burst',
          x: pos.x,
          y: pos.y,
          intensity: 1.25,
          text: 'FIREWORK STASH!',
          color: '#f472b6',
        });
        const angles = [-2.2, -1.57, -0.94];
        angles.forEach((a, idx) => {
          const spd = 15.5 + (idx === 1 ? 2.5 : 0);
          const rocket = this.spawnProjectile(
            'firework',
            this.activeTeam,
            { x: pos.x + Math.cos(a) * 18, y: pos.y + Math.sin(a) * 18 - 10 },
            { x: Math.cos(a) * spd, y: Math.sin(a) * spd },
            true,
            true
          );
          rocket.fuseRemaining = 0.68 + idx * 0.14;
          rocket.variant = 'mini';
        });
      } else if (destroyedPropKind === 'bell') {
        this.triggerBellGong(pos);
      } else if (destroyedPropKind === 'crystal') {
        this.triggerCrystalChainLightning(pos, destroyedTeam);
      } else if (destroyedPropKind === 'chandelier') {
        this.pushEvent({
          type: 'shatter',
          x: pos.x,
          y: pos.y,
          intensity: 1.25,
          text: 'CHANDELIER CRASH!',
          color: '#fef08a',
        });
        for (const nbr of this.neighbors.values()) {
          if (!nbr.alive) continue;
          const dx = Math.abs(nbr.body.position.x - pos.x);
          const dy = nbr.body.position.y - pos.y;
          if (dx < 92 && dy >= -22 && dy < 180) {
            this.damageNeighbor(nbr.id, 24, 'SHATTER!');
          }
        }
      }
    }
  }

  private triggerBellGong(origin: Vec2): void {
    const gongRadius = 205;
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
      } else if (blk.propKind === 'tnt' || blk.propKind === 'firework_stash') {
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
        .filter((b) => !b.isStatic && (b.material === 'glass' || b.propKind === 'tnt' || b.propKind === 'firework_stash'))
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
      // Seamlessly hand off spring-pendulum tilt into full tumbling rigid-body ragdoll!
      Matter.Body.setInertia(nbr.body, 900);
      Matter.Body.setAngle(nbr.body, nbr.tiltAngle);
      const spinDir = nbr.team === 'left' ? -1 : 1;
      Matter.Body.setAngularVelocity(nbr.body, nbr.tiltVel * 0.04 + spinDir * 0.28);
      Matter.Body.setVelocity(nbr.body, {
        x: nbr.body.velocity.x * 0.55 + spinDir * 4.8,
        y: Math.min(-7.5, nbr.body.velocity.y - 6.8),
      });
      this.pushEvent({
        type: 'ko',
        x: nbr.body.position.x,
        y: nbr.body.position.y,
        team: nbr.team,
        text: `${nbr.name} KO!`,
        color: '#f59e0b',
      });
    }
  }

  private triggerHolyChoir(proj: ProjectileEntity): void {
    if (proj.variant === 'singing' || proj.detonated) return;
    proj.variant = 'singing';
    proj.abilityUsed = true;
    proj.abilityChargesLeft = 0;
    proj.armedToExplode = true;
    proj.fuseRemaining = 1.05;
    Matter.Body.setVelocity(proj.body, { x: proj.body.velocity.x * 0.25, y: proj.body.velocity.y * 0.25 });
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
    const id = `proj_${this.nextEntityUid++}`;
    const radius = 38;
    const body = Matter.Bodies.circle(clampedX, -70, radius, {
      density: 0.032,
      restitution: 0.25,
      friction: 0.15,
      frictionAir: 0.001,
      inertia: Infinity,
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
      fuseRemaining: 4.8,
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
    this.prevPos.set(id, { x: clampedX, y: -70, angle: 0 });

    this.pushEvent({
      type: 'donkey_call',
      x: clampedX,
      y: 160,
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
    const boostMult = proj.weapon === 'firework' && proj.abilityUsed ? 1.24 : 1.0;
    const miniMult = proj.isMini ? (proj.weapon === 'banana' ? 0.8 : 0.76) : 1.0;
    const powerRadiusMult = proj.boosted ? 1.22 : 1.0;
    const powerDmgMult = proj.boosted ? 1.45 : 1.0;
    const powerForceMult = proj.boosted ? 1.2 : 1.0;
    const radius = spec.explosionRadius * miniMult * boostMult * powerRadiusMult;
    const maxDamage = spec.explosionDamage * miniMult * boostMult * powerDmgMult;
    const maxForce = spec.explosionForce * miniMult * boostMult * powerForceMult;

    const calloutMap: Partial<Record<WeaponId, { text: string; color: string }>> = {
      cow: { text: 'MEGA MOO-BOOM!', color: '#fef08a' },
      sniper: { text: 'AP CRACK!', color: '#f87171' },
      bird: { text: 'SQUAWK-BOOM!', color: '#7dd3fc' },
      cannon: { text: 'KABOOM!', color: '#f97316' },
      boulder: { text: 'ROCKSLIDE!', color: '#cbd5e1' },
      babzooka: { text: 'BABZOOKA BOOM!', color: '#fb923c' },
      firework: { text: proj.abilityUsed ? 'MEGA STARBURST!' : 'STARBURST!', color: '#f472b6' },
      banana: { text: 'BANANA SPLIT!', color: '#fde047' },
      holy: { text: 'HALLELUJAH BOOM!', color: '#fef08a' },
      donkey: { text: 'DONKEY QUAKE!', color: '#e2e8f0' },
    };
    const callout = !proj.isMini ? calloutMap[proj.weapon] : undefined;

    this.applyRadialExplosion(
      origin,
      radius,
      maxDamage,
      maxForce,
      proj.weapon,
      callout
    );

    // Worms W.M.D Banana Bomb spawns 5 hyper-bouncy explosive mini-bananas!
    if (proj.weapon === 'banana' && !proj.isMini) {
      this.pushEvent({
        type: 'banana_split',
        x: origin.x,
        y: origin.y,
        intensity: 1.1,
        weapon: 'banana',
      });
      const fanAngles = [-2.45, -2.02, -1.57, -1.12, -0.69];
      fanAngles.forEach((a, idx) => {
        const sp = 11.5 + (idx % 2) * 3.2;
        const mini = this.spawnProjectile(
          'banana',
          proj.team,
          { x: origin.x + Math.cos(a) * 18, y: origin.y + Math.sin(a) * 18 - 8 },
          { x: Math.cos(a) * sp, y: Math.sin(a) * sp - 2.5 },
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
    callout?: { text: string; color: string }
  ): void {
    const intensity = Math.min(1.65, radius / 118);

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

    // Snapshot solid structural walls prior to blast for realistic directional blast shielding
    const occluders: BlastOccluder[] = Array.from(this.blocks.values()).map((b) => ({
      id: b.id,
      x: b.body.position.x,
      y: b.body.position.y,
      w: b.w,
      h: b.h,
      angle: b.body.angle,
      material: b.material,
    }));

    // Create a real finite-speed propagating pressure wavefront:
    // - Inner core fireball (<= 44% radius) detonates immediately for zero-latency impact punch.
    // - Outer supersonic pressure front sweeps across the house at 1850 px/s, snapping rooms sequentially!
    const coreRadius = radius * 0.44;
    const waveColor =
      weapon === 'holy'
        ? '#fef08a'
        : weapon === 'firework'
          ? '#f472b6'
          : weapon === 'sniper'
            ? '#f87171'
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
      const effectiveRadius = blk.propKind === 'tnt' ? radius * 1.0 : radius;
      if (dist > outerR) continue;

      wave.hitBlocks.add(blk.id);
      if (dist >= effectiveRadius) {
        // Outer air-overpressure nudge rattles distant windows & furniture slightly!
        if (dist < wave.maxRadius && (blk.material === 'glass' || blk.material === 'prop')) {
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
      const occ = blk.propKind === 'tnt' ? Math.max(0.62, rawOcc) : rawOcc;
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

        // Heavy masonry/timber walls resist blast shove so explosions crack & breach locally rather than sliding entire stories sideways
        const isDonkey = wave.weapon === 'donkey';
        const isHeavyStructural = blk.material === 'brick' || blk.material === 'roof' || blk.material === 'wood';
        const blockForceScale = isDonkey
          ? 0.92
          : blk.material === 'brick'
            ? 0.2
            : blk.material === 'roof'
              ? 0.25
              : blk.material === 'wood'
                ? 0.28
                : 0.66;
        const scaledForce = forceMagnitude * blockForceScale;
        const leverWeight = isHeavyStructural && !isDonkey ? 0.3 : 0.65;
        const liftBias = isHeavyStructural && !isDonkey ? 0.07 : 0.24;
        const leverPt = {
          x: blk.body.position.x * (1 - leverWeight) + contactPt.x * leverWeight,
          y: blk.body.position.y * (1 - leverWeight) + contactPt.y * leverWeight,
        };
        Matter.Body.applyForce(blk.body, leverPt, {
          x: nx * scaledForce,
          y: (ny - liftBias) * scaledForce,
        });

        const blastMult =
          blk.propKind === 'tnt'
            ? 1.38
            : blk.material === 'glass' || blk.material === 'prop'
              ? 0.94
              : isDonkey
                ? 2.35
                : wave.weapon === 'holy'
                  ? 1.04
                  : 0.67;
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
        const falloff = 1 - dist / (radius * 1.45);
        const f = wave.maxForce * 0.26 * falloff;
        Matter.Body.applyForce(deb.body, deb.body.position, {
          x: (dx / dist) * f,
          y: (dy / dist - 0.38) * f,
        });
      }
    }

    // 3. Ripple neighbors with pressure stagger & blast damage when the wavefront hits!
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

      const occ = Math.max(0.82, computeBlastOcclusionFactor(origin, nbr.body.position, wave.occluders));
      const { damage, forceMagnitude } = calculateExplosionEffect(
        dist,
        radius * 1.28,
        wave.maxDamage * 1.36 * occ,
        wave.maxForce * 0.85 * occ
      );
      if (damage > 0) {
        const nx = dist > 0.01 ? dx / dist : 0;
        const ny = dist > 0.01 ? dy / dist : -1;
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
    if (this.settleGrace > 0 || this.config.ambientPreview || this.projectiles.size === 0) return;

    const ownHouseMask = (team: TeamId) => (team === 'left' ? CAT_LEFT_HOUSE : CAT_RIGHT_HOUSE);

    for (const proj of Array.from(this.projectiles.values())) {
      if (proj.detonated || !this.projectiles.has(proj.id)) continue;
      // Matter.js 0.20 velocity is in px per 16.667ms; at 120Hz (8.333ms) per-step displacement is velocity * 0.5
      const stepDx = proj.body.velocity.x * 0.5;
      const stepDy = proj.body.velocity.y * 0.5;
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

      // Test against blocks
      for (const blk of this.blocks.values()) {
        const blkCat = ownHouseMask(blk.team);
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
        const nbrCat = ownHouseMask(nbr.team);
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
        const relSpeed = Math.hypot(
          proj.body.velocity.x - bestHit.otherBody.velocity.x,
          proj.body.velocity.y - bestHit.otherBody.velocity.y
        );
        // Move projectile right to exact surface contact point so explosions/pierces originate cleanly on the wall!
        Matter.Body.setPosition(proj.body, bestHit.point);
        this.handleProjectileImpact(proj.id, bestHit.other, relSpeed, bestHit.point);
      }
    }
  }

  private removeBlock(id: string): void {
    const blk = this.blocks.get(id);
    if (!blk) return;
    Matter.Composite.remove(this.world, blk.body);
    this.bodyLookup.delete(blk.body.id);
    this.blocks.delete(id);
    this.prevPos.delete(id);
  }

  private removeProjectile(id: string): void {
    const proj = this.projectiles.get(id);
    if (!proj) return;
    Matter.Composite.remove(this.world, proj.body);
    this.bodyLookup.delete(proj.body.id);
    this.projectiles.delete(id);
    this.prevPos.delete(id);
  }

  private selectNextActiveNeighbor(team: TeamId): void {
    const alive = Array.from(this.neighbors.values())
      .filter((n) => n.team === team && n.alive)
      .sort((a, b) => a.index - b.index);
    if (alive.length === 0) return;

    const cursor = this.teamShooterCursor[team] % alive.length;
    const chosen = alive[cursor];
    this.teamShooterCursor[team] = (cursor + 1) % alive.length;
    this.activeNeighborId = chosen.id;

    // Strictly lock weapon to this neighbor's unique signature weapon,
    // UNLESS this team unlocked a 1-shot W.M.D. Super-Weapon from a Sky Surprise crate!
    const superWep = this.pendingSuperWeapon[team];
    if (superWep && this.hasAmmo(team, superWep)) {
      this.selectedWeapon = superWep;
    } else {
      this.selectedWeapon = chosen.signatureWeapon;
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
    const allowedSuper = this.pendingSuperWeapon[team];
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
    if (this.phase !== 'aiming' && this.phase !== 'ai_thinking') return false;
    if (team !== this.activeTeam) return false;

    const chosenWeapon = weapon && this.hasAmmo(team, weapon) ? weapon : this.selectedWeapon;
    if (!this.hasAmmo(team, chosenWeapon)) return false;

    const { velocity, valid } = computeSlingshotVelocity(pull, chosenWeapon);
    if (!valid) return false;

    const origin = this.getActiveShooterOrigin();
    this.spawnProjectile(chosenWeapon, team, origin, velocity, false);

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

    if (this.ammo[team][chosenWeapon] > 0) {
      this.ammo[team][chosenWeapon] -= 1;
    }
    if (this.pendingSuperWeapon[team] && chosenWeapon === this.pendingSuperWeapon[team]) {
      this.pendingSuperWeapon[team] = null;
    }
    this.shotsFired[team] += 1;
    this.currentTurnScoredHit = false;
    this.aimPreview = null;
    this.phase = 'flying';
    this.settleTimer = 0;

    this.pushEvent({
      type: 'shot_fired',
      x: origin.x,
      y: origin.y,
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
    const isForwardAligned = weapon === 'bird' || weapon === 'sniper' || weapon === 'babzooka';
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
      collisionFilter: { category: CAT_PROJECTILE, mask: initialMask },
      label: id,
    });
    Matter.Body.setVelocity(body, velocity);
    const initSpin =
      isNoseAligned || isForwardAligned ? 0 : (velocity.x >= 0 ? 1 : -1) * (isMini ? 0.16 : 0.045);
    Matter.Body.setAngularVelocity(body, initSpin);
    Matter.Composite.add(this.world, body);

    const hasClickAbility = !isMini && weapon !== 'cow' && weapon !== 'sniper' && weapon !== 'babzooka';
    const entity: ProjectileEntity = {
      id,
      weapon,
      team,
      radius,
      fuseRemaining: spec.fuseSeconds,
      abilityUsed: !hasClickAbility,
      abilityChargesLeft: !hasClickAbility ? 0 : weapon === 'bird' ? 4 : 1,
      bounces: 0,
      armedToExplode: false,
      sniperPiercesLeft: weapon === 'sniper' ? 2 : 0,
      boulderSmashesLeft: weapon === 'boulder' ? 3 : 0,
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

    if (box.reward === 'extra_turn') {
      this.extraTurnTeam = proj.team;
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
      this.pendingSuperWeapon[proj.team] = wmd;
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
      const offsets = [-200, 0, 200];
      offsets.forEach((dx, idx) => {
        const mx = Math.max(180, Math.min(WORLD_WIDTH - 180, enemyHouseX + dx + (this.matchRng() - 0.5) * 60));
        const my = -75 - idx * 55;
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
      for (const blk of Array.from(this.blocks.values())) {
        if (blk.team !== enemyTeam || blk.isStatic || blk.isLandscape) continue;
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
      if (proj.detonated || proj.variant === 'donkey') continue;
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

  public triggerActiveAbility(team: TeamId): boolean {
    if (this.phase !== 'flying' || team !== this.activeTeam) return false;

    const active = Array.from(this.projectiles.values()).find(
      (p) => p.team === team && p.abilityChargesLeft > 0 && !p.detonated && !p.isMini
    );
    if (!active) return false;

    const pos = active.body.position;
    const vel = active.body.velocity;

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

    // 3. STONE THROWER (The Neighborhood): The one true Meteor Crush Slam straight down through roofs!
    if (active.weapon === 'boulder') {
      active.armedToExplode = true;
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

    // 7. FIREWORKS (The Neighborhood): Steered zero-gravity turbo rocket ignite!
    if (active.weapon === 'firework') {
      const boostVx = Math.abs(vel.x) < 2.5 ? (active.team === 'left' ? 16 : -16) : vel.x;
      const highAltitude = pos.y < GROUND_Y - 500;
      const boostVy = vel.y < 1.2 ? (highAltitude ? 3.2 : 0.6) : vel.y;
      const angle = Math.atan2(boostVy, boostVx);
      const boostSpeed = 27;
      active.armedToExplode = true;
      active.rocketHeading = { x: Math.cos(angle), y: Math.sin(angle) };
      Matter.Body.setVelocity(active.body, {
        x: Math.cos(angle) * boostSpeed,
        y: Math.sin(angle) * boostSpeed,
      });
      Matter.Body.setAngle(active.body, angle + Math.PI / 2);
      Matter.Body.setAngularVelocity(active.body, 0);
      this.pushEvent({
        type: 'rocket',
        x: pos.x,
        y: pos.y,
        intensity: 1.25,
        weapon: 'firework',
        text: 'FIREWORK BOOST!',
        color: '#ec4899',
      });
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
    this.aiThinkTimer = 1.05;

    const shooterOrigin = this.getActiveShooterOrigin();
    const enemyTeam: TeamId = this.activeTeam === 'left' ? 'right' : 'left';
    const aliveEnemies = Array.from(this.neighbors.values()).filter(
      (n) => n.team === enemyTeam && n.alive
    );
    const target =
      aliveEnemies.length > 0
        ? aliveEnemies[Math.floor(Math.random() * aliveEnemies.length)]
        : null;
    const targetPos: Vec2 = target
      ? { x: target.body.position.x, y: target.body.position.y - 18 }
      : { x: enemyTeam === 'left' ? LEFT_HOUSE_X : RIGHT_HOUSE_X, y: GROUND_Y - 180 };

    // Strictly fire the active neighbor's locked signature weapon (or an unlocked W.M.D. Sky Surprise!)
    const activeNeighbor = this.neighbors.get(this.activeNeighborId);
    const superWep = this.pendingSuperWeapon[this.activeTeam];
    this.aiPlannedWeapon =
      superWep && this.hasAmmo(this.activeTeam, superWep)
        ? superWep
        : (activeNeighbor?.signatureWeapon ?? this.selectedWeapon);
    this.selectedWeapon = this.aiPlannedWeapon;

    const anomalyG = this.activeAnomaly?.kind === 'moon_gravity' ? 0.58 : 1;
    this.aiPlannedPull = computeAiPull(
      shooterOrigin,
      targetPos,
      this.wind,
      this.aiPlannedWeapon,
      Math.random(),
      anomalyG
    );
  }

  /**
   * Advances simulation by exactly one fixed 1/120s step.
   */
  public stepFixed(): void {
    this.capturePrevTransforms();
    this.tick += 1;
    this.simTime += FIXED_DT;
    this.jointSnapEventsThisStep = 0;
    this.impactClackEventsThisStep = 0;

    if (this.settleGrace > 0) {
      this.settleGrace = Math.max(0, this.settleGrace - FIXED_DT);
      // Re-calibrate mortar/nail seam anchors, rest angles, and dormant boulder rest positions right after equilibrium
      if (this.tick === 36) {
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
          if (blk.propKind === 'rolling_boulder' && !blk.boulderActive) {
            blk.boulderRestX = blk.body.position.x;
            blk.boulderRestY = blk.body.position.y;
            Matter.Body.setVelocity(blk.body, { x: 0, y: 0 });
            Matter.Body.setAngularVelocity(blk.body, 0);
          }
        }
      }
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - FIXED_DT);
      if (this.bannerTimer === 0) {
        this.bannerText = null;
      }
    }

    // Advance propagating finite-speed blast shockwaves across the houses
    this.stepShockwaves();

    // Update neighbor hit flashes, impact cooldowns, pre-step velocities & KO timers
    for (const nbr of this.neighbors.values()) {
      nbr.preStepVx = nbr.body.velocity.x;
      nbr.preStepVy = nbr.body.velocity.y;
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
      // Out-of-bounds KO (e.g. blasted off map)
      if (nbr.alive && (nbr.body.position.x < -120 || nbr.body.position.x > WORLD_WIDTH + 120 || nbr.body.position.y > GROUND_Y + 180)) {
        this.damageNeighbor(nbr.id, nbr.hp, 'RING OUT!');
      }
    }

    // Decay block stress, tick sizzling TNT chain fuses, monitor perched rolling boulders, & cull out-of-bounds blocks
    let hasSizzlingTnt = false;
    for (const blk of Array.from(this.blocks.values())) {
      if (blk.propKind === 'rolling_boulder') {
        blk.boulderPreVx = blk.body.velocity.x;
        blk.boulderPreVy = blk.body.velocity.y;
        blk.boulderPreOmega = blk.body.angularVelocity;
        if ((blk.boulderCrushCooldown ?? 0) > 0) {
          blk.boulderCrushCooldown = Math.max(0, (blk.boulderCrushCooldown ?? 0) - FIXED_DT);
        }
        if (!blk.boulderActive) {
          if (this.settleGrace <= 0 && !this.config.ambientPreview) {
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
          if (!blk.boulderActive) {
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
      if (blk.tntFuse !== undefined && blk.tntFuse > 0) {
        hasSizzlingTnt = true;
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

      // Pressurized Steam Boiler: hisses briefly, then rockets straight up through ceilings before bursting!
      if (blk.boilerFuse !== undefined && blk.boilerFuse > 0) {
        hasSizzlingTnt = true;
        blk.boilerFuse -= FIXED_DT;
        Matter.Body.setVelocity(blk.body, {
          x: (Math.random() - 0.5) * 2.2,
          y: -1.4,
        });
        if (blk.boilerFuse <= 0) {
          blk.boilerFuse = 0;
          blk.boilerLaunching = true;
          blk.boilerFlightTime = 0.44;
          Matter.Body.setVelocity(blk.body, {
            x: (Math.random() - 0.5) * 2.0,
            y: -21.5,
          });
        }
        continue;
      }

      if (blk.boilerLaunching) {
        hasSizzlingTnt = true;
        blk.boilerFlightTime = (blk.boilerFlightTime ?? 0) - FIXED_DT;
        Matter.Body.setVelocity(blk.body, {
          x: blk.body.velocity.x * 0.94,
          y: Math.min(blk.body.velocity.y - 1.5, -19.5),
        });
        // Smash upward through ceilings & props directly in its flight path!
        for (const other of Array.from(this.blocks.values())) {
          if (other.id === blk.id || other.isStatic || !this.blocks.has(other.id)) continue;
          const dx = Math.abs(other.body.position.x - blk.body.position.x);
          const dy = blk.body.position.y - other.body.position.y;
          if (dx < (other.w + blk.w) * 0.52 && dy > 0 && dy < (other.h + blk.h) * 0.55 + 12) {
            this.damageBlock(other, 46, { x: blk.body.position.x, y: blk.body.position.y - blk.h * 0.5 });
          }
        }
        if ((blk.boilerFlightTime ?? 0) <= 0 || blk.body.position.y < -120) {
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

    // Evaluate torque-carrying structural mortar/nail seam & ground-foundation anchor joints (active in both live & title preview!)
    if (this.settleGrace <= 0 && this.joints.length > 0) {
      for (let i = this.joints.length - 1; i >= 0; i--) {
        const jnt = this.joints[i];
        const a = this.blocks.get(jnt.blockAId);
        const isGroundAnchor = jnt.blockBId === '__ground__';
        const b = isGroundAnchor ? undefined : this.blocks.get(jnt.blockBId);
        if (!a || (!isGroundAnchor && !b)) {
          this.joints.splice(i, 1);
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
        const maxStretch = jnt.maxStretch * hpScale;
        const maxAngle = jnt.maxAngle * hpScale;
        const strain = computeJointStrain(stretch, angleErr, maxStretch, maxAngle);

        if (strain.ruptured && !this.config.ambientPreview) {
          this.joints.splice(i, 1);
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
          const rawForce = ((stretch - 0.6) * jnt.stiffness + Math.max(0, relNormalSpeed) * 0.00022) * minMass;
          const clampedF = Math.min(forceCap, Math.max(0, rawForce));
          if (clampedF > 0) {
            const fx = nx * clampedF;
            const fy = ny * clampedF * (isSkyhookPull ? 0.05 : 1.0);
            Matter.Body.applyForce(a.body, wa, { x: fx, y: fy });
            if (b) {
              Matter.Body.applyForce(b.body, wb, { x: -fx, y: -fy });
            }
          }
        }

        // Angular bending-moment torque: strong on Story 1 ground anchors & column-column seams,
        // pinned (damped, low static cantilever moment) on slab-to-column joints so unsupported rooms drop naturally!
        if (Math.abs(angleErr) > 0.018) {
          const bOmega = isGroundAnchor ? 0 : b!.body.angularVelocity;
          const relOmega = bOmega - a.body.angularVelocity;
          const signedErr = angleErr - Math.sign(angleErr) * 0.018;
          const maxAngImpulse = isGroundAnchor ? 0.018 : isSlabColPair ? 0.004 : 0.012;
          const staticStiffScale = isGroundAnchor ? 1.0 : isSlabColPair ? 0.14 : 0.85;
          const angWeight = isGroundAnchor ? 0.58 : isSlabColPair ? 0.25 : 0.5;
          const angularImpulse = Math.max(
            -maxAngImpulse,
            Math.min(
              maxAngImpulse,
              (signedErr * jnt.angularStiffness * staticStiffScale + relOmega * 0.045) * angWeight
            )
          );
          Matter.Body.setAngularVelocity(a.body, a.body.angularVelocity + angularImpulse);
          if (b) {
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

    // Apply wind force, gravity scale, aerodynamics, Magnus spin lift & fuse timers
    for (const proj of Array.from(this.projectiles.values())) {
      proj.age += FIXED_DT;
      proj.preStepVx = proj.body.velocity.x;
      proj.preStepVy = proj.body.velocity.y;
      proj.preStepOmega = proj.body.angularVelocity;

      if (proj.smashCooldown && proj.smashCooldown > 0) {
        proj.smashCooldown = Math.max(0, proj.smashCooldown - FIXED_DT);
      }

      // Re-enable collisions with own house once projectile has cleared its house footprint
      if (!proj.exitedOwnHouse) {
        const px = proj.body.position.x;
        const py = proj.body.position.y;
        const ownSpec = getHouseMapSpec(
          proj.team === 'left' ? this.leftMapId : this.rightMapId,
          proj.team === 'left' ? this.leftProceduralSeed : this.rightProceduralSeed
        );
        const halfW = ownSpec.footprintWidth * 0.5 + 54;
        const topClearY = GROUND_Y - ownSpec.footprintHeight - 60;
        const cleared =
          proj.team === 'left'
            ? px > LEFT_HOUSE_X + halfW || py < topClearY || proj.age > 0.95
            : px < RIGHT_HOUSE_X - halfW || py < topClearY || proj.age > 0.95;
        if (cleared) {
          proj.exitedOwnHouse = true;
          proj.body.collisionFilter.mask = CAT_ALL & ~CAT_DEBRIS;
        }
      }

      const spec = WEAPONS[proj.weapon];
      const anomalyG = this.activeAnomaly?.kind === 'moon_gravity' ? 0.58 : 1;
      const gScale = (spec.gravityScale ?? 1) * anomalyG;
      const wScale = spec.windScale ?? 1;

      // 1. Fireworks Turbo Rocket or Babzooka Lock-On: zero-gravity straight blazing trajectory!
      if ((proj.weapon === 'firework' || proj.weapon === 'babzooka') && proj.rocketHeading) {
        const lockSpeed = proj.weapon === 'babzooka' ? 29 : 27;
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

        // Aerodynamic weathercocking pitch alignment for finned rockets, flares, bullets & winged birds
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
        } else if (proj.weapon === 'bird' || proj.weapon === 'sniper' || proj.weapon === 'babzooka') {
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

      // AI mid-air special ability triggers for weapons that have active specials!
      if (
        this.config.aiTeams[proj.team] &&
        proj.abilityChargesLeft > 0 &&
        !proj.isMini &&
        ((proj.weapon === 'cannon' && proj.age > 0.85) ||
          (proj.weapon === 'firework' && proj.age > 0.82) ||
          (proj.weapon === 'banana' && proj.age > 0.92) ||
          (proj.weapon === 'bird' && proj.age > 0.75 && proj.body.velocity.y > 2.5 && proj.abilityChargesLeft > 2))
      ) {
        this.triggerActiveAbility(proj.team);
      }

      if (proj.fuseRemaining > 0) {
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
      } else if (proj.age > 1.8 && speed < 0.35 && proj.variant !== 'singing' && proj.variant !== 'donkey') {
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

    // Move drifting Sky Surprises (Hot-Air Balloons & Parachute Airdrops) and check pickups + Arena Gadgets
    this.stepSkySurprises();
    this.checkArenaGadgets();
    this.checkSkySurprisePickups();

    // Check stationary Mystery Box pass-through pickups (zero movement, instant collect, no respawn)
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
      this.turnTimer = Math.max(0, this.turnTimer - FIXED_DT);
      if (this.turnTimer <= 0) {
        // Auto-pass turn if timer runs out
        this.advanceTurn();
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
        !hasSizzlingTnt
      ) {
        this.phase = 'settling';
        this.settleTimer = 0.78;
        this.settleElapsed = 0;
      }
    } else if (this.phase === 'settling') {
      this.settleElapsed += FIXED_DT;
      // Keep watching while rolling boulders, falling beams, or tumbling neighbors finish colliding!
      let activeRollingBoulder = false;
      for (const blk of this.blocks.values()) {
        if (
          blk.propKind === 'rolling_boulder' &&
          blk.boulderActive &&
          Math.hypot(blk.body.velocity.x, blk.body.velocity.y) > 1.25
        ) {
          activeRollingBoulder = true;
          break;
        }
      }
      if (activeRollingBoulder && this.settleElapsed < 3.8 && this.settleTimer < 0.45) {
        this.settleTimer = 0.45;
      } else if (this.settleElapsed < 1.85) {
        let activeMotion = false;
        for (const nbr of this.neighbors.values()) {
          if (nbr.alive && Math.hypot(nbr.body.velocity.x, nbr.body.velocity.y) > 1.8) {
            activeMotion = true;
            break;
          }
        }
        if (!activeMotion) {
          for (const blk of this.blocks.values()) {
            if (Math.hypot(blk.body.velocity.x, blk.body.velocity.y) > 2.8) {
              activeMotion = true;
              break;
            }
          }
        }
        if (activeMotion && this.settleTimer < 0.32) {
          this.settleTimer = 0.32;
        }
      }
      this.settleTimer -= FIXED_DT;
      if (this.settleTimer <= 0) {
        const winner = evaluateVictory(Array.from(this.neighbors.values()));
        if (winner) {
          this.finishMatch(winner);
        } else {
          this.advanceTurn();
        }
      }
    }
  }

  private advanceTurn(): void {
    const earnedExtraTurn = this.extraTurnTeam === this.activeTeam;
    this.extraTurnTeam = null;
    if (!earnedExtraTurn) {
      this.activeTeam = this.activeTeam === 'left' ? 'right' : 'left';
    }
    this.turnNumber += 1;
    this.turnTimer = TURN_TIME_LIMIT;
    this.aimPreview = null;
    this.wind = nextWindValue(this.wind, Math.random());

    // Advance dynamic Neighborhood Anomaly timer & trigger rotating mid-match sky events!
    let newAnomalyLabel: string | null = null;
    if (this.activeAnomaly) {
      this.activeAnomaly = {
        ...this.activeAnomaly,
        turnsLeft: this.activeAnomaly.turnsLeft - 1,
      };
      if (this.activeAnomaly.turnsLeft <= 0) {
        this.activeAnomaly = null;
      }
    }
    if (!this.activeAnomaly && this.turnNumber >= 3 && (this.turnNumber - 3) % 4 === 0) {
      const nextAnomaly = pickNeighborhoodAnomaly(this.matchRng, this.lastAnomalyKind ?? undefined);
      this.lastAnomalyKind = nextAnomaly.kind;
      this.activeAnomaly = nextAnomaly;
      newAnomalyLabel = nextAnomaly.name;
      if (nextAnomaly.kind !== 'moon_gravity') {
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

    // Refresh drifting Sky Surprises every 2 turns (up to 2 active in the valley sky at once)
    if (this.turnNumber % 2 === 1 && this.skySurprises.length < 2) {
      const kind = this.matchRng() < 0.62 ? 'balloon' : 'parachute';
      const freshSky = createSkySurprise(this.matchRng, `sky_${this.nextEntityUid++}`, kind, this.landscapeClearY);
      this.skySurprises.push(freshSky);
      this.skyBaseY.set(freshSky.id, freshSky.y);
    }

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
    this.bannerText = newAnomalyLabel ? `${baseTurnText} • ${newAnomalyLabel}` : baseTurnText;
    this.bannerTimer = newAnomalyLabel ? 2.1 : 1.45;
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

    this.matchStats = {
      winner,
      turnsPlayed: this.turnNumber,
      leftShots: this.shotsFired.left,
      rightShots: this.shotsFired.right,
      leftHits: this.shotsHit.left,
      rightHits: this.shotsHit.right,
      leftDestructionPct: Math.max(0, 100 - this.computeTeamIntegrityPct('left')),
      rightDestructionPct: Math.max(0, 100 - this.computeTeamIntegrityPct('right')),
      leftSurvivors: leftNeighbors.filter((n) => n.alive).length,
      rightSurvivors: rightNeighbors.filter((n) => n.alive).length,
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
      if (blk.team === team && !blk.isStatic && !blk.isLandscape && blk.propKind !== 'rolling_boulder') {
        total += Math.max(0, blk.hp);
      }
    }
    return total;
  }

  private computeTeamIntegrityPct(team: TeamId): number {
    const base = Math.max(1, this.initialHouseHp[team]);
    return Math.round((this.computeTeamBlockHp(team) / base) * 100);
  }

  private capturePrevTransforms(): void {
    for (const blk of this.blocks.values()) {
      this.prevPos.set(blk.id, {
        x: blk.body.position.x,
        y: blk.body.position.y,
        angle: blk.body.angle,
      });
    }
    for (const deb of this.debris) {
      this.prevPos.set(deb.id, {
        x: deb.body.position.x,
        y: deb.body.position.y,
        angle: deb.body.angle,
      });
    }
    for (const nbr of this.neighbors.values()) {
      this.prevPos.set(nbr.id, {
        x: nbr.body.position.x,
        y: nbr.body.position.y,
        angle: nbr.alive ? nbr.tiltAngle : nbr.body.angle,
      });
    }
    for (const proj of this.projectiles.values()) {
      this.prevPos.set(proj.id, {
        x: proj.body.position.x,
        y: proj.body.position.y,
        angle: proj.body.angle,
      });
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
    // Shortest angular interpolation
    let da = currAngle - prev.angle;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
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
        boilerFuse: blk.boilerFuse,
        boilerLaunching: blk.boilerLaunching,
        boulderActive: blk.boulderActive,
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
      turnTimer: Math.ceil(this.turnTimer),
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
          alive: n.alive,
          signatureWeapon: n.signatureWeapon,
        })),
      leftIntegrityPct: this.computeTeamIntegrityPct('left'),
      rightIntegrityPct: this.computeTeamIntegrityPct('right'),
      leftMapId: this.leftMapId,
      rightMapId: this.rightMapId,
      leftMapName: getHouseMapSpec(this.leftMapId, this.leftProceduralSeed).name,
      rightMapName: getHouseMapSpec(this.rightMapId, this.rightProceduralSeed).name,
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
        left: this.pendingSuperWeapon.left,
        right: this.pendingSuperWeapon.right,
      },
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
      aim: this.aimPreview ? { ...this.aimPreview } : null,
      hud,
    };
  }
}
