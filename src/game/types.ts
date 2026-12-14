export type TeamId = 'left' | 'right';

export type GameMode = 'solo_ai' | 'local_pvp' | 'online';

export type AppScreen = 'title' | 'playing' | 'paused' | 'gameover';

export type WeaponId =
  | 'cow'
  | 'sniper'
  | 'bird'
  | 'cannon'
  | 'boulder'
  | 'babzooka'
  | 'firework'
  | 'mole'
  | 'boomerang'
  | 'magnet'
  | 'banana'
  | 'holy'
  | 'donkey';

export type BlockMaterial = 'wood' | 'brick' | 'glass' | 'roof' | 'steel' | 'prop';

export type BlockStyle =
  | 'standard'
  | 'pagoda_eave'
  | 'hull'
  | 'bark'
  | 'canopy'
  | 'steel'
  | 'stained_glass'
  | 'stone_arch'
  | 'awning'
  | 'half_timber'
  | 'terracotta'
  | 'alpine_log'
  | 'brick_deco'
  | 'lighthouse_stripe'
  | 'gingerbread'
  | 'steampunk_brass'
  | 'neon_arcade'
  | 'wizard_stone'
  | 'circus_tent'
  | 'crystal_iron'
  | 'sandstone_hieroglyph'
  | 'rocket_truss'
  | 'haunted_manor'
  | 'bamboo_tiki'
  | 'glacial_ice'
  | 'obsidian_lava'
  | 'riveted_sub'
  | 'toy_brick'
  | 'sky_island'
  | 'cloud_deck'
  | 'fairy_moss'
  | 'pirate_plank'
  | 'hazard_steel'
  | 'jade_temple'
  | 'cliff_rock'
  | 'moss_cliff'
  | 'sandstone_mesa'
  | 'redwood_bark'
  | 'volcanic_basalt'
  | 'marble_colonnade'
  | 'gothic_rib'
  | 'art_deco_gold'
  | 'copper_mansard';

export type PropKind =
  | 'plant'
  | 'tv'
  | 'bookshelf'
  | 'lamp'
  | 'chimney'
  | 'tnt'
  | 'clock'
  | 'lantern'
  | 'telescope'
  | 'helm'
  | 'couch'
  | 'arcade'
  | 'crystal'
  | 'bell'
  | 'rolling_boulder'
  | 'firework_stash'
  | 'steam_boiler'
  | 'chandelier'
  | 'gas_grill'
  | 'bonus_crate';

export type HatStyle =
  | 'bun'
  | 'cap'
  | 'beanie'
  | 'chef'
  | 'visor'
  | 'headband'
  | 'pacifier'
  | 'hard_hat'
  | 'beret';

export type TemplateMapId =
  | 'suburban_classic'
  | 'brownstone_towers'
  | 'bunker_attic'
  | 'mansion_courtyard'
  | 'grand_cathedral'
  | 'hanging_gardens'
  | 'clockwork_opera'
  | 'treehouse'
  | 'sky_platforms'
  | 'sky_tower'
  | 'titan_skyscraper'
  | 'mega_skyscraper'
  | 'grand_palace'
  | 'colossal_citadel'
  | 'cliffside_village'
  | 'galleon'
  | 'pagoda'
  | 'observatory'
  | 'citadel'
  | 'mansion';

export type HouseMapId = TemplateMapId | 'procedural';

export type WorldMode = 'templates' | 'procedural' | 'mixed';

export type WorldBiomeId =
  | 'suburban'
  | 'alpine'
  | 'coastal'
  | 'autumn'
  | 'mesa'
  | 'sunset'
  | 'snowy'
  | 'twilight'
  | 'sakura'
  | 'cloudscape'
  | 'redwood_fjord'
  | 'canyon_oasis';

export type LandscapeFeatureId =
  | 'open_meadow'
  | 'mountain_peak'
  | 'canyon_bridge'
  | 'volcano_vent'
  | 'waterfall_cliff'
  | 'giant_redwood'
  | 'frozen_glacier'
  | 'standing_stones'
  | 'floating_isles';

export type WallpaperPattern =
  | 'solid'
  | 'stripes'
  | 'polka'
  | 'grid_tile'
  | 'brick_interior'
  | 'starry'
  | 'wood_paneling'
  | 'chevron';

export type TurnPhase = 'aiming' | 'flying' | 'settling' | 'ai_thinking' | 'gameover';

export type AiDifficulty = 'casual' | 'normal' | 'ruthless';

export type WindMode = 'off' | 'gentle' | 'chaotic';

export type TurnOrderMode = 'fixed' | 'pick';

export type PowerUpsMode = 'standard' | 'chaotic' | 'off';

export type NeutralStructureId = 'shed' | 'gazebo' | 'billboard' | 'treehouse_outpost';

export type PowerUpKind =
  | 'trampoline_shield'
  | 'sky_bomb_rain'
  | 'duct_tape_repair'
  | 'double_overcharge'
  | 'gust_shifter';

export type SquadArchetypePreset =
  | 'balanced'
  | 'classic_core'
  | 'trickshot'
  | 'demolition'
  | 'random_draft';

export type NeighborPassiveId = 'hard_hat' | 'glass_cannon' | 'shield_tech' | 'medic_chef';

export type AiPersonalityId = 'demolitionist' | 'trickshot' | 'pyromaniac' | 'sharpshooter';

export type StreetMutatorId =
  | 'moon_gravity'
  | 'glass_facades'
  | 'pinball_sky'
  | 'gale_winds'
  | 'double_crates'
  | 'explosive_rooms'
  | 'fast_sudden_death';

export interface TurnImpactRecap {
  team: TeamId;
  turnNumber: number;
  damageDealt: number;
  blocksBroken: number;
  propsTriggered: number;
  kos: number;
  housePctLost: number;
  headline?: string;
  isMiss: boolean;
}

export interface LiveComboState {
  blocks: number;
  props: number;
  damage: number;
  kos: number;
}

export interface LastShotMemory {
  origin: Vec2;
  pull: Vec2;
  weapon: WeaponId;
  wind?: number;
}

export interface GauntletStageSpec {
  id: string;
  stageNumber: number;
  title: string;
  subtitle: string;
  badge: string;
  leftMapId: TemplateMapId;
  rightMapId: TemplateMapId;
  worldSeed: string;
  landscapeFeature?: LandscapeFeatureId;
  aiPersonality: AiPersonalityId;
  rules: MatchRulesConfig;
  bossTag?: string;
}

export interface GauntletStageRecord {
  completed: boolean;
  stars: number;
  bestTurns?: number;
}

export interface DailyBestRecord {
  dateKey: string;
  wins: number;
  bestTurns: number | null;
  bestAccuracy: number;
  bestSurvivors: number;
  streak: number;
}

export interface StreetMutatorSpec {
  id: StreetMutatorId;
  name: string;
  tagline: string;
  badgeColor: string;
  icon: string;
}

export interface MatchSeriesState {
  active: boolean;
  bestOf: 3;
  round: number;
  leftWins: number;
  rightWins: number;
  activeMutators: StreetMutatorId[];
  pendingDraftTeam: TeamId | null;
  draftChoices: StreetMutatorId[];
}

export interface MatchRulesConfig {
  teamSizeLeft: number; // 1..6
  teamSizeRight: number; // 1..6
  turnTimeLimit: number; // 0 = off, or seconds (e.g. 15, 26, 30)
  windMode: WindMode;
  turnOrder: TurnOrderMode;
  powerUpsMode: PowerUpsMode;
  suddenDeathTurn: number; // 0 = off, or turn threshold (e.g. 12, 16)
  aiDifficulty: AiDifficulty;
  bonusWeapons: boolean;
  magnetBombEnabled: boolean;
  squadPreset?: SquadArchetypePreset;
  seriesBestOf?: 1 | 3;
  mutators?: StreetMutatorId[];
  aiPersonality?: AiPersonalityId;
}

export interface TrampolineShieldState {
  id: string;
  team: TeamId;
  x: number;
  y: number;
  baseY: number;
  amplitude: number;
  width: number;
  height: number;
  turnsLeft: number;
  phase: number;
  flashTimer: number;
}

export interface PartyAward {
  id: string;
  title: string;
  recipient: string;
  team: TeamId;
  detail: string;
  accentColor: string;
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortName: string;
  originTag: 'neighborhood' | 'worms' | 'bonus';
  keyBind: string;
  role: string;
  abilityHint: string;
  radius: number;
  density: number;
  restitution: number;
  friction: number;
  speedScale: number;
  gravityScale?: number; // 1.0 default; <1 for flat Sniper/Babzooka trajectories
  windScale?: number; // 1.0 default; <1 for heavy/high-velocity rounds
  explosionRadius: number;
  explosionDamage: number;
  explosionForce: number;
  fuseSeconds: number; // 0 = impact/timeout only
  startingAmmo: number; // -1 = unlimited
  accentColor: string;
}

export interface BlockBlueprint {
  x: number; // relative to house anchor X
  y: number; // relative to ground Y (negative = above ground)
  w: number;
  h: number;
  material: BlockMaterial;
  style?: BlockStyle;
  angle?: number;
  propKind?: PropKind;
  isStatic?: boolean; // Indestructible floating sky platform / cloud island anchor
}

export interface NeighborBlueprint {
  name: string;
  role: string;
  signatureWeapon: WeaponId;
  x: number; // relative to house anchor X
  y: number; // relative to ground Y
  shirtColor: string;
  hairColor: string;
  skinColor: string;
  hatStyle: HatStyle;
  bodyScale?: number;
}

export interface WallpaperRect {
  x: number; // center X relative to house anchor (auto-mirrored by team dir)
  y: number; // top Y relative to GROUND_Y (negative = above ground)
  w: number;
  h: number;
}

export interface ProceduralOrnament {
  kind:
    | 'pennant'
    | 'spire'
    | 'radar'
    | 'foliage'
    | 'chimney_smoke'
    | 'dome_glass'
    | 'gable_roof'
    | 'water_tower'
    | 'lighthouse_lantern'
    | 'windmill_blades'
    | 'wizard_cone'
    | 'giant_clock'
    | 'circus_top'
    | 'onion_dome'
    | 'neon_beacon'
    | 'radio_spire'
    | 'pyramid_cap'
    | 'rocket_nose'
    | 'haunted_belfry'
    | 'tiki_thatch'
    | 'ice_crown'
    | 'lava_vent'
    | 'periscope_tower'
    | 'pinwheel_roof'
    | 'mushroom_cap'
    | 'pirate_mast'
    | 'mech_crest'
    | 'sun_altar'
    | 'flying_buttress'
    | 'rose_window'
    | 'balcony_railing'
    | 'deco_fin'
    | 'arch_portico'
    | 'hanging_waterfall'
    | 'mansard_dormer'
    | 'lantern_garland'
    | 'bell_belfry';
  x: number; // relative to house anchor (auto-mirrored by team dir)
  y: number; // top/base Y relative to GROUND_Y
  supportX: number;
  supportY: number;
  supportHalfW: number;
  supportHalfH: number;
  radius?: number;
  width?: number;
  height?: number;
  accent?: string;
  secondaryAccent?: string;
}

export interface HouseMapSpec {
  id: HouseMapId;
  name: string;
  tagline: string;
  stories: string;
  foundationWidth: number;
  footprintWidth: number;
  footprintHeight: number;
  wallpaperRects: WallpaperRect[];
  blocks: BlockBlueprint[];
  neighborSpots: [Vec2, Vec2, Vec2, Vec2, Vec2, Vec2];
  wallpaperTint?: string;
  wallpaperPattern?: WallpaperPattern;
  ornaments?: ProceduralOrnament[];
  proceduralSeed?: string;
  isSkyMap?: boolean;
}

export interface MatchMapSettings {
  worldMode: WorldMode;
  worldSeed: string;
  mirrorMode: boolean;
  enabledMaps: TemplateMapId[];
}

export interface BlockState {
  id: string;
  team: TeamId;
  material: BlockMaterial;
  style?: BlockStyle;
  propKind?: PropKind;
  isStatic?: boolean;
  isLandscape?: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number;
  hp: number;
  maxHp: number;
  fractured?: boolean;
  fractureDepth?: number;
  fractureSide?: 'start' | 'end';
  stress?: number;
  tntFuse?: number;
  grillFuse?: number;
  boilerFuse?: number;
  boilerLaunching?: boolean;
  boulderActive?: boolean;
  isNeutral?: boolean;
  hitFlash?: number;
  burning?: boolean;
  electrified?: boolean;
  loadBearing?: boolean;
  criticalWeak?: boolean;
  overhangCreaking?: boolean;
}

export interface DebrisState {
  id: string;
  team: TeamId;
  material: BlockMaterial;
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number;
  alpha: number;
  fill: string;
  stroke: string;
}

export interface NeighborState {
  id: string;
  team: TeamId;
  index: number;
  name: string;
  signatureWeapon: WeaponId;
  shirtColor: string;
  hairColor: string;
  skinColor: string;
  hatStyle: HatStyle;
  bodyScale?: number;
  x: number;
  y: number;
  angle: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  koTimer: number; // > 0 during KO topple animation
  hitFlash: number; // 0..1
  squash?: number; // -0.3..+0.3 dynamic landing/shockwave squash-and-stretch
  shieldHp?: number; // > 0 energy forcefield bubble absorbing next hit
  cooldownTurns?: number;
  passiveId?: NeighborPassiveId;
  bracedTurns?: number;
  lastStandActive?: boolean;
}

export interface ProjectileState {
  id: string;
  weapon: WeaponId;
  team: TeamId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  fuseRemaining: number;
  abilityUsed: boolean;
  abilityChargesLeft?: number;
  bounces: number;
  armedToExplode: boolean;
  variant?: 'flare' | 'donkey' | 'singing' | 'mini' | 'returning' | 'vortex';
  steerAngle?: number;
  isMini?: boolean;
  boosted?: boolean;
  age: number;
}

export type MysteryBoxRewardKind = 'extra_turn' | 'heal' | 'blast_boost';

export type MysteryBoxLayoutId =
  | 'vertical_column'
  | 'high_arch'
  | 'v_valley'
  | 'diamond_cache'
  | 'twin_flanks'
  | 'stepped_ridge';

export interface MysteryBoxState {
  id: string;
  x: number;
  y: number;
  radius: number;
  reward: MysteryBoxRewardKind;
}

export type ArenaGadgetKind = 'portal' | 'bumper' | 'jetstream';

export interface ArenaGadgetState {
  id: string;
  kind: ArenaGadgetKind;
  x: number;
  y: number;
  radius: number;
  width?: number;
  height?: number;
  angle?: number;
  pairId?: string;
  color: string;
  secondaryColor?: string;
  pulseTimer?: number;
}

export type SurpriseRewardKind =
  | 'wmd_holy'
  | 'wmd_donkey'
  | 'wmd_banana'
  | 'wmd_firework'
  | 'multishot_split'
  | 'meteor_shower'
  | 'shield_bubble'
  | 'quake_rumble';

export interface SkySurpriseState {
  id: string;
  kind: 'balloon' | 'parachute';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  reward: SurpriseRewardKind;
  color: string;
  accentColor: string;
  label: string;
}

export type AnomalyKind = 'moon_gravity' | 'portal_surge' | 'bumper_frenzy' | 'jetstream_gust';

export interface ActiveAnomalyState {
  kind: AnomalyKind;
  name: string;
  tagline: string;
  turnsLeft: number;
  accentColor: string;
}

export interface ShockwaveState {
  id: string;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  intensity: number;
  color: string;
}

export interface AimPreview {
  team: TeamId;
  shooterId: string;
  origin: Vec2;
  pull: Vec2; // pull vector from origin
  weapon: WeaponId;
  active: boolean;
}

export type SimEventType =
  | 'shot_fired'
  | 'sniper_fire'
  | 'sniper_pierce'
  | 'explosion'
  | 'shatter'
  | 'glass_cleave'
  | 'beam_snap'
  | 'joint_snap'
  | 'structural_creak'
  | 'tnt_ignite'
  | 'grill_ignite'
  | 'tv_zap'
  | 'couch_bounce'
  | 'steel_ricochet'
  | 'fuse_tick'
  | 'mole_dig'
  | 'boomerang_whip'
  | 'magnet_pull'
  | 'magnet_burst'
  | 'crate_break'
  | 'trampoline_deflect'
  | 'duct_tape_repair'
  | 'storm_strike'
  | 'impact_clack'
  | 'debris_dust'
  | 'wood_break'
  | 'brick_break'
  | 'boulder_crush'
  | 'bounce'
  | 'moo'
  | 'squawk'
  | 'rocket'
  | 'hallelujah'
  | 'donkey_call'
  | 'donkey_smash'
  | 'banana_split'
  | 'mystery_box_pickup'
  | 'portal_warp'
  | 'bumper_bounce'
  | 'jetstream_boost'
  | 'balloon_pop'
  | 'wmd_unlock'
  | 'shield_grant'
  | 'shield_block'
  | 'bell_gong'
  | 'crystal_zap'
  | 'boiler_launch'
  | 'firework_stash_burst'
  | 'meteor_call'
  | 'quake_rumble'
  | 'anomaly_start'
  | 'clone_split'
  | 'damage_text'
  | 'ko'
  | 'turn_change'
  | 'victory'
  | 'fire_ignite'
  | 'fire_spread'
  | 'steel_conduct'
  | 'volcano_erupt'
  | 'neighbor_glass_crash'
  | 'room_hop'
  | 'neighbor_brace'
  | 'hype_ready'
  | 'last_stand'
  | 'trick_shot'
  | 'speech_bark'
  | 'supply_drop';

export interface SimEvent {
  type: SimEventType;
  x: number;
  y: number;
  targetX?: number;
  targetY?: number;
  fromX?: number;
  fromY?: number;
  vx?: number;
  vy?: number;
  radius?: number;
  intensity?: number;
  team?: TeamId;
  neighborId?: string;
  count?: number;
  text?: string;
  color?: string;
  weapon?: WeaponId;
}

export interface MatchStats {
  winner: TeamId;
  turnsPlayed: number;
  leftShots: number;
  rightShots: number;
  leftHits: number;
  rightHits: number;
  leftDestructionPct: number;
  rightDestructionPct: number;
  leftSurvivors: number;
  rightSurvivors: number;
  awards?: PartyAward[];
}

export interface HudSnapshot {
  turnNumber: number;
  activeTeam: TeamId;
  activeNeighborId: string;
  activeNeighborName: string;
  phase: TurnPhase;
  wind: number; // -10 .. +10
  turnTimer: number;
  selectedWeapon: WeaponId;
  ammo: Record<TeamId, Record<WeaponId, number>>;
  leftNeighbors: Array<{
    id: string;
    name: string;
    hp: number;
    maxHp: number;
    alive: boolean;
    signatureWeapon: WeaponId;
    shieldHp?: number;
    cooldownTurns?: number;
    passiveId?: NeighborPassiveId;
    bracedTurns?: number;
    lastStandActive?: boolean;
  }>;
  rightNeighbors: Array<{
    id: string;
    name: string;
    hp: number;
    maxHp: number;
    alive: boolean;
    signatureWeapon: WeaponId;
    shieldHp?: number;
    cooldownTurns?: number;
    passiveId?: NeighborPassiveId;
    bracedTurns?: number;
    lastStandActive?: boolean;
  }>;
  leftIntegrityPct: number;
  rightIntegrityPct: number;
  leftMapId: HouseMapId;
  rightMapId: HouseMapId;
  leftMapName: string;
  rightMapName: string;
  leftProceduralSeed?: string | null;
  rightProceduralSeed?: string | null;
  worldMode: WorldMode;
  worldSeed: string | null;
  biomeId: WorldBiomeId;
  landscapeFeature: LandscapeFeatureId;
  mirrorMode: boolean;
  canTriggerAbility: boolean;
  activeProjectileWeapon: WeaponId | null;
  turnOrder?: TurnOrderMode;
  overchargeTeam?: Record<TeamId, boolean>;
  suddenDeathActive?: boolean;
  suddenDeathLevel?: number;
  neutralStructureId?: NeutralStructureId | null;
  activeAnomaly?: ActiveAnomalyState | null;
  pendingSuperWeapon?: Record<TeamId, WeaponId | null>;
  tacticalTokens?: Record<TeamId, number>;
  hypeMeter?: Record<TeamId, number>;
  pendingStormX?: number | null;
  aiPersonality?: AiPersonalityId | null;
  turnRecap?: TurnImpactRecap | null;
  liveCombo?: LiveComboState | null;
  bannerText: string | null;
  stats: MatchStats | null;
}

export interface WorldSnapshot {
  tick: number;
  time: number;
  blocks: BlockState[];
  debris: DebrisState[];
  neighbors: NeighborState[];
  projectiles: ProjectileState[];
  shockwaves: ShockwaveState[];
  mysteryBoxes: MysteryBoxState[];
  arenaGadgets?: ArenaGadgetState[];
  skySurprises?: SkySurpriseState[];
  trampolineShields?: TrampolineShieldState[];
  structureVersion?: number;
  lastShotPull?: Partial<Record<TeamId, LastShotMemory | null>>;
  aim: AimPreview | null;
  hud: HudSnapshot;
}

// Online Multiplayer Room Types
export interface RoomPlayer {
  id: string;
  name: string;
  team: TeamId;
  isHost: boolean;
  connected: boolean;
}

export interface RoomState {
  code: string;
  status: 'lobby' | 'playing' | 'gameover';
  players: RoomPlayer[];
  fillWithBots: boolean;
  worldMode: WorldMode;
  worldSeed: string;
  mirrorMode: boolean;
  enabledMaps: TemplateMapId[];
  rules?: Partial<MatchRulesConfig>;
  hostId: string;
}

export type ClientToServerMessage =
  | {
      type: 'create_room';
      name: string;
      worldMode?: WorldMode;
      worldSeed?: string;
      mirrorMode?: boolean;
      enabledMaps?: TemplateMapId[];
      rules?: Partial<MatchRulesConfig>;
    }
  | { type: 'join_room'; code: string; name: string }
  | { type: 'switch_team'; team: TeamId }
  | { type: 'toggle_bots'; fillWithBots: boolean }
  | {
      type: 'update_map_settings';
      worldMode?: WorldMode;
      worldSeed?: string;
      mirrorMode: boolean;
      enabledMaps: TemplateMapId[];
      rules?: Partial<MatchRulesConfig>;
    }
  | { type: 'start_match' }
  | { type: 'rematch' }
  | { type: 'leave_room' }
  | { type: 'select_weapon'; weapon: WeaponId }
  | { type: 'select_neighbor'; neighborId: string }
  | { type: 'aim_update'; aim: AimPreview | null }
  | { type: 'fire_shot'; pull: Vec2; weapon: WeaponId }
  | { type: 'trigger_ability'; targetWorld?: Vec2 }
  | { type: 'room_hop'; spotIndex?: number }
  | { type: 'brace' };

export type ServerToClientMessage =
  | { type: 'welcome'; playerId: string }
  | { type: 'room_state'; room: RoomState }
  | { type: 'room_error'; message: string }
  | { type: 'match_started'; snapshot: WorldSnapshot }
  | { type: 'world_snapshot'; snapshot: WorldSnapshot; events: SimEvent[] }
  | { type: 'aim_broadcast'; aim: AimPreview | null }
  | { type: 'room_closed'; reason: string };
