import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud, type HudCameraPreset } from './components/GameHud';
import { GauntletModal } from './components/GauntletModal';
import { MapRosterModal } from './components/MapRosterModal';
import { DEFAULT_QUICK_MATCH_RULES, MatchSetupModal } from './components/MatchSetupModal';
import { MutatorDraftModal } from './components/MutatorDraftModal';
import { OnlineLobbyModal } from './components/OnlineLobbyModal';
import { PhoneControllerOverlay } from './components/PhoneControllerOverlay';
import {
  GameOverModal,
  PauseModal,
  type DailyResultSummary,
  type GauntletResultSummary,
  type SeriesResultSummary,
} from './components/StatusModals';
import { TitleOverlay } from './components/TitleOverlay';
import { SoundEngine } from './game/audio';
import { FIXED_DT } from './game/constants';
import { CLASSIC_PARTY_MAP_IDS, HOUSE_MAP_ORDER } from './game/houseBlueprints';
import {
  getDailyChallengeSpec,
  getDailyDateKey,
  loadDailyBest,
  recordDailyAttempt,
  type DailyChallengeSpec,
} from './game/modes/dailySeed';
import {
  GAUNTLET_STAGES,
  getTotalGauntletStars,
  loadGauntletProgress,
  saveGauntletStageResult,
} from './game/modes/gauntlet';
import { rollMutatorDraftChoices, STREET_MUTATOR_ORDER, STREET_MUTATORS } from './game/modes/mutators';
import { MultiplayerClient } from './game/network';
import { ParticlePool } from './game/particles';
import { generateRandomSeed, normalizeWorldSeed } from './game/proceduralWorld';
import { GameRenderer } from './game/renderer';
import { sanitizeEnabledMaps, sanitizeWorldMode } from './game/rules';
import { NeighborhoodSimulation } from './game/simulation';
import type {
  AiPersonalityId,
  AimPreview,
  AppScreen,
  DailyBestRecord,
  GameMode,
  GauntletStageRecord,
  GauntletStageSpec,
  HouseMapId,
  HudSnapshot,
  LandscapeFeatureId,
  MatchRulesConfig,
  MatchSeriesState,
  MatchStats,
  RoomState,
  SimEvent,
  SquadArchetypePreset,
  StreetMutatorId,
  TeamId,
  TemplateMapId,
  Vec2,
  WeaponId,
  WorldMode,
  WorldSnapshot,
} from './game/types';
import { getNeighborSlingshotOrigin, useGameInput } from './hooks/useGameInput';

type SessionMode = 'standard' | 'gauntlet' | 'daily';

interface TacticalSimActions {
  performRoomHop?: (team: TeamId, spotIndex?: number) => boolean;
  performBrace?: (team: TeamId) => boolean;
}

const VALID_SQUAD_PRESETS = new Set<SquadArchetypePreset>([
  'balanced',
  'classic_core',
  'trickshot',
  'demolition',
  'random_draft',
]);

const VALID_AI_PERSONALITIES = new Set<AiPersonalityId>([
  'demolitionist',
  'trickshot',
  'pyromaniac',
  'sharpshooter',
]);

const VALID_STREET_MUTATORS = new Set<StreetMutatorId>(STREET_MUTATOR_ORDER);

const STORAGE_KEY_MAP_SETTINGS = 'neighbourhood_map_settings_v5';
const STORAGE_KEY_MATCH_RULES = 'neighbourhood_match_rules_v1';
const STORAGE_KEY_PREFS = 'neighbourhood_prefs_v1';

interface SavedPrefs {
  volume: number;
  autoCamEnabled: boolean;
  reducedShake: boolean;
  onboardingDismissed: boolean;
}

function loadSavedMapSettings(): {
  worldMode: WorldMode;
  worldSeed: string;
  mirrorMode: boolean;
  enabledMaps: TemplateMapId[];
} {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_MAP_SETTINGS);
    if (raw) {
      const parsed = JSON.parse(raw) as {
        worldMode?: unknown;
        worldSeed?: unknown;
        mirrorMode?: unknown;
        enabledMaps?: TemplateMapId[];
      };
      return {
        worldMode: sanitizeWorldMode(parsed.worldMode),
        worldSeed: typeof parsed.worldSeed === 'string' ? normalizeWorldSeed(parsed.worldSeed) : '',
        mirrorMode: Boolean(parsed.mirrorMode),
        enabledMaps: sanitizeEnabledMaps(parsed.enabledMaps),
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {
    worldMode: 'mixed',
    worldSeed: '',
    mirrorMode: false,
    enabledMaps: [...HOUSE_MAP_ORDER],
  };
}

function saveMapSettings(
  worldMode: WorldMode,
  worldSeed: string,
  mirrorMode: boolean,
  enabledMaps: TemplateMapId[]
): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEY_MAP_SETTINGS,
      JSON.stringify({ worldMode, worldSeed, mirrorMode, enabledMaps })
    );
  } catch {
    // Ignore storage errors
  }
}

function loadSavedMatchRules(): MatchRulesConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_MATCH_RULES);
    if (raw) {
      const p = JSON.parse(raw) as Partial<MatchRulesConfig>;
      return {
        teamSizeLeft:
          typeof p.teamSizeLeft === 'number' && Number.isFinite(p.teamSizeLeft)
            ? Math.max(1, Math.min(6, Math.round(p.teamSizeLeft)))
            : DEFAULT_QUICK_MATCH_RULES.teamSizeLeft,
        teamSizeRight:
          typeof p.teamSizeRight === 'number' && Number.isFinite(p.teamSizeRight)
            ? Math.max(1, Math.min(6, Math.round(p.teamSizeRight)))
            : DEFAULT_QUICK_MATCH_RULES.teamSizeRight,
        turnTimeLimit:
          typeof p.turnTimeLimit === 'number' && Number.isFinite(p.turnTimeLimit)
            ? p.turnTimeLimit <= 0
              ? 0
              : Math.max(5, Math.min(120, Math.round(p.turnTimeLimit)))
            : DEFAULT_QUICK_MATCH_RULES.turnTimeLimit,
        windMode:
          p.windMode === 'off' || p.windMode === 'gentle' || p.windMode === 'chaotic'
            ? p.windMode
            : DEFAULT_QUICK_MATCH_RULES.windMode,
        turnOrder:
          p.turnOrder === 'fixed' || p.turnOrder === 'pick'
            ? p.turnOrder
            : DEFAULT_QUICK_MATCH_RULES.turnOrder,
        powerUpsMode:
          p.powerUpsMode === 'standard' || p.powerUpsMode === 'chaotic' || p.powerUpsMode === 'off'
            ? p.powerUpsMode
            : DEFAULT_QUICK_MATCH_RULES.powerUpsMode,
        suddenDeathTurn:
          typeof p.suddenDeathTurn === 'number' && Number.isFinite(p.suddenDeathTurn)
            ? p.suddenDeathTurn <= 0
              ? 0
              : Math.max(3, Math.min(60, Math.round(p.suddenDeathTurn)))
            : DEFAULT_QUICK_MATCH_RULES.suddenDeathTurn,
        aiDifficulty:
          p.aiDifficulty === 'casual' || p.aiDifficulty === 'normal' || p.aiDifficulty === 'ruthless'
            ? p.aiDifficulty
            : DEFAULT_QUICK_MATCH_RULES.aiDifficulty,
        bonusWeapons:
          typeof p.bonusWeapons === 'boolean' ? p.bonusWeapons : DEFAULT_QUICK_MATCH_RULES.bonusWeapons,
        magnetBombEnabled:
          typeof p.magnetBombEnabled === 'boolean'
            ? p.magnetBombEnabled
            : DEFAULT_QUICK_MATCH_RULES.magnetBombEnabled,
        squadPreset:
          typeof p.squadPreset === 'string' && VALID_SQUAD_PRESETS.has(p.squadPreset as SquadArchetypePreset)
            ? (p.squadPreset as SquadArchetypePreset)
            : (DEFAULT_QUICK_MATCH_RULES.squadPreset ?? 'balanced'),
        seriesBestOf: p.seriesBestOf === 3 ? 3 : 1,
        aiPersonality:
          typeof p.aiPersonality === 'string' && VALID_AI_PERSONALITIES.has(p.aiPersonality as AiPersonalityId)
            ? (p.aiPersonality as AiPersonalityId)
            : undefined,
        mutators: Array.isArray(p.mutators)
          ? p.mutators.filter(
              (m): m is StreetMutatorId =>
                typeof m === 'string' && VALID_STREET_MUTATORS.has(m as StreetMutatorId)
            )
          : undefined,
      };
    }
  } catch {
    // Ignore storage errors
  }
  return { ...DEFAULT_QUICK_MATCH_RULES };
}

function saveMatchRules(rules: MatchRulesConfig): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_MATCH_RULES, JSON.stringify(rules));
  } catch {
    // Ignore storage errors
  }
}

function loadSavedPrefs(): SavedPrefs {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_PREFS);
    if (raw) {
      const p = JSON.parse(raw) as Partial<SavedPrefs>;
      return {
        volume:
          typeof p.volume === 'number' && Number.isFinite(p.volume)
            ? Math.max(0, Math.min(1, p.volume))
            : 0.85,
        autoCamEnabled: typeof p.autoCamEnabled === 'boolean' ? p.autoCamEnabled : true,
        reducedShake: typeof p.reducedShake === 'boolean' ? p.reducedShake : false,
        onboardingDismissed: Boolean(p.onboardingDismissed),
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {
    volume: 0.85,
    autoCamEnabled: true,
    reducedShake: false,
    onboardingDismissed: false,
  };
}

function savePrefs(prefs: SavedPrefs): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_PREFS, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

function formatRulesSummary(r: MatchRulesConfig): string {
  const squad = `${r.teamSizeLeft}v${r.teamSizeRight}`;
  const order = r.turnOrder === 'pick' ? 'Pick' : 'Fixed';
  const wind = r.windMode === 'off' ? 'No Wind' : r.windMode === 'gentle' ? 'Gentle' : 'Chaotic';
  const tail = r.seriesBestOf === 3 ? 'Bo3' : r.turnTimeLimit <= 0 ? '∞' : `${r.turnTimeLimit}s`;
  return `${squad} · ${order} · ${wind} · ${tail}`;
}

function hudSignature(h: HudSnapshot): string {
  return [
    h.turnNumber,
    h.activeTeam,
    h.activeNeighborId,
    h.phase,
    h.wind,
    h.turnTimer,
    h.selectedWeapon,
    h.leftIntegrityPct,
    h.rightIntegrityPct,
    h.leftMapId,
    h.rightMapId,
    h.leftProceduralSeed ?? '',
    h.rightProceduralSeed ?? '',
    h.worldMode,
    h.worldSeed ?? '',
    h.biomeId,
    h.landscapeFeature,
    h.mirrorMode ? 1 : 0,
    h.canTriggerAbility ? 1 : 0,
    h.activeProjectileWeapon ?? '',
    h.turnOrder ?? 'fixed',
    h.overchargeTeam ? `${h.overchargeTeam.left ? 1 : 0}:${h.overchargeTeam.right ? 1 : 0}` : '',
    h.suddenDeathActive ? 1 : 0,
    h.suddenDeathLevel ?? 0,
    h.neutralStructureId ?? '',
    h.bannerText ?? '',
    h.activeAnomaly ? `${h.activeAnomaly.kind}:${h.activeAnomaly.turnsLeft}` : '',
    h.pendingSuperWeapon?.left ?? '',
    h.pendingSuperWeapon?.right ?? '',
    h.tacticalTokens ? `${h.tacticalTokens.left}:${h.tacticalTokens.right}` : '',
    h.hypeMeter ? `${Math.round(h.hypeMeter.left)}:${Math.round(h.hypeMeter.right)}` : '',
    h.pendingStormX !== undefined && h.pendingStormX !== null ? Math.round(h.pendingStormX) : '',
    h.aiPersonality ?? '',
    h.turnRecap
      ? `${h.turnRecap.team}:${h.turnRecap.turnNumber}:${h.turnRecap.damageDealt}:${h.turnRecap.blocksBroken}:${h.turnRecap.propsTriggered}:${h.turnRecap.kos}:${h.turnRecap.housePctLost}:${h.turnRecap.headline ?? ''}:${h.turnRecap.isMiss ? 1 : 0}`
      : '',
    h.liveCombo
      ? `${h.liveCombo.blocks}:${h.liveCombo.props}:${h.liveCombo.damage}:${h.liveCombo.kos}`
      : '',
    h.leftNeighbors
      .map(
        (n) =>
          `${n.id}:${n.hp}:${n.shieldHp ?? 0}:${n.alive ? 1 : 0}:${n.signatureWeapon}:${n.cooldownTurns ?? 0}:${n.bracedTurns ?? 0}:${n.lastStandActive ? 1 : 0}:${n.passiveId ?? ''}`
      )
      .join(','),
    h.rightNeighbors
      .map(
        (n) =>
          `${n.id}:${n.hp}:${n.shieldHp ?? 0}:${n.alive ? 1 : 0}:${n.signatureWeapon}:${n.cooldownTurns ?? 0}:${n.bracedTurns ?? 0}:${n.lastStandActive ? 1 : 0}:${n.passiveId ?? ''}`
      )
      .join(','),
    Object.values(h.ammo.left).join(','),
    Object.values(h.ammo.right).join(','),
    h.stats ? `${h.stats.winner}:${h.stats.awards?.length ?? 0}` : '',
  ].join('|');
}

function extractAbilityCharges(snap: WorldSnapshot): number | null {
  if (!snap.hud.canTriggerAbility || snap.projectiles.length === 0) return null;
  let maxCharges = 0;
  for (const pr of snap.projectiles) {
    if (pr.team !== snap.hud.activeTeam || pr.isMini) continue;
    const left = pr.abilityChargesLeft ?? (pr.abilityUsed ? 0 : 1);
    if (left > maxCharges) maxCharges = left;
  }
  return maxCharges > 0 ? maxCharges : null;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);

  // Core simulation / rendering instances stored in refs (mounted once, zero teardown on HUD re-render)
  const simRef = useRef<NeighborhoodSimulation | null>(null);
  const rendererRef = useRef<GameRenderer | null>(null);
  const particlesRef = useRef<ParticlePool | null>(null);
  const audioRef = useRef<SoundEngine | null>(null);
  const netRef = useRef<MultiplayerClient | null>(null);

  // Mutable live game shell refs read inside 120fps rAF loop
  const screenRef = useRef<AppScreen>('title');
  const modeRef = useRef<GameMode>('solo_ai');
  const localTeamRef = useRef<TeamId | null>('left');
  const hitstopRef = useRef(0);
  const slowMoTimerRef = useRef(0);
  const worldAnimSecRef = useRef(0);
  const lastHudSigRef = useRef('');
  const lastAbilityChargesRef = useRef<number | null>(null);
  const pendingGameoverStatsRef = useRef<MatchStats | null>(null);
  const lastTimerTickSecRef = useRef<number | null>(null);
  const lastWindAmbienceRef = useRef<number>(Number.NaN);
  const lastWindSyncMsRef = useRef<number>(0);
  const lastPhoneAimEmitRef = useRef<number>(0);

  // Stable bridges so main engine effect never tears down when input hook or meta-mode callbacks refresh
  const stepFrameInputRef = useRef<(snap: WorldSnapshot, rawDt: number) => AimPreview | null>(() => null);
  const cancelAllInputRef = useRef<(clearRemoteAim?: boolean) => void>(() => {});
  const returnToTitleRef = useRef<() => void>(() => {});
  const finalizeMatchOverRef = useRef<(stats: MatchStats) => void>(() => {});
  const matchFinalizedRef = useRef(false);
  const aiDraftTimerRef = useRef<number | null>(null);

  // React UI state (updated strictly on discrete events)
  const [screen, setScreen] = useState<AppScreen>('title');
  const [mode, setMode] = useState<GameMode>('solo_ai');
  const [localTeam, setLocalTeam] = useState<TeamId | null>('left');
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [abilityChargesLeft, setAbilityChargesLeft] = useState<number | null>(null);
  const [frozenStats, setFrozenStats] = useState<MatchStats | null>(null);
  const [muted, setMuted] = useState(false);
  const [zoomMult, setZoomMult] = useState(1);
  const [panMode, setPanMode] = useState(false);
  const panModeRef = useRef(false);
  const lastZoomDisplayRef = useRef(1);
  const lastZoomSyncMsRef = useRef(0);
  const latestSnapRef = useRef<WorldSnapshot | null>(null);
  const canvasRectRef = useRef<DOMRect | null>(null);

  // Persisted audio/camera/onboarding preferences
  const [initialPrefs] = useState(() => loadSavedPrefs());
  const [volume, setVolume] = useState<number>(initialPrefs.volume);
  const [autoCamEnabled, setAutoCamEnabled] = useState<boolean>(initialPrefs.autoCamEnabled);
  const [reducedShake, setReducedShake] = useState<boolean>(initialPrefs.reducedShake);
  const [showOnboardingHint, setShowOnboardingHint] = useState<boolean>(!initialPrefs.onboardingDismissed);
  const volumeRef = useRef<number>(initialPrefs.volume);
  const autoCamRef = useRef<boolean>(initialPrefs.autoCamEnabled);
  const reducedShakeRef = useRef<boolean>(initialPrefs.reducedShake);
  const onboardingDismissedRef = useRef<boolean>(initialPrefs.onboardingDismissed);

  // Persisted Match Rules (Quick Match defaults: 4v4, Pick, Gentle Wind, 26s, Standard Power-ups, T12 Sudden Death)
  const [initialMatchRules] = useState(() => loadSavedMatchRules());
  const [matchRules, setMatchRules] = useState<MatchRulesConfig>(initialMatchRules);
  const matchRulesRef = useRef<MatchRulesConfig>(initialMatchRules);
  const [showMatchSetup, setShowMatchSetup] = useState(false);

  // Touch Controller Overlay toggle
  const [phoneControllerOpen, setPhoneControllerOpen] = useState(false);

  // Worlds, Templates & Seed settings (persisted cleanly)
  const [initialMapSettings] = useState(() => loadSavedMapSettings());
  const [worldMode, setWorldMode] = useState<WorldMode>(initialMapSettings.worldMode);
  const [worldSeed, setWorldSeed] = useState<string>(initialMapSettings.worldSeed);
  const [previewSeed, setPreviewSeed] = useState<string>(
    () => initialMapSettings.worldSeed || generateRandomSeed()
  );
  const [mirrorMode, setMirrorMode] = useState<boolean>(initialMapSettings.mirrorMode);
  const [enabledMaps, setEnabledMaps] = useState<TemplateMapId[]>(initialMapSettings.enabledMaps);
  const [showMapModal, setShowMapModal] = useState(false);
  const worldModeRef = useRef<WorldMode>(initialMapSettings.worldMode);
  const worldSeedRef = useRef<string>(initialMapSettings.worldSeed);
  const mirrorModeRef = useRef<boolean>(initialMapSettings.mirrorMode);
  const enabledMapsRef = useRef<TemplateMapId[]>(initialMapSettings.enabledMaps);

  // Meta-Modes state: Street Gauntlet, Daily Block, Best-of-3 Mutator Draft Series
  const [activeSessionMode, setActiveSessionMode] = useState<SessionMode>('standard');
  const activeSessionModeRef = useRef<SessionMode>('standard');
  const [activeGauntletStage, setActiveGauntletStage] = useState<GauntletStageSpec | null>(null);
  const activeGauntletStageRef = useRef<GauntletStageSpec | null>(null);
  const [gauntletProgress, setGauntletProgress] = useState<Record<string, GauntletStageRecord>>(() =>
    loadGauntletProgress()
  );
  const [lastGauntletStars, setLastGauntletStars] = useState<number>(0);
  const [showGauntletModal, setShowGauntletModal] = useState(false);

  const [activeDailySpec, setActiveDailySpec] = useState<DailyChallengeSpec>(() => getDailyChallengeSpec());
  const activeDailySpecRef = useRef<DailyChallengeSpec>(activeDailySpec);
  const [dailyBest, setDailyBest] = useState<DailyBestRecord>(() => loadDailyBest(activeDailySpec.dateKey));

  const [seriesState, setSeriesState] = useState<MatchSeriesState | null>(null);
  const seriesStateRef = useRef<MatchSeriesState | null>(null);
  const seriesModeRef = useRef<'solo_ai' | 'local_pvp'>('solo_ai');

  // Online Room UI state
  const [showOnlineModal, setShowOnlineModal] = useState(false);
  const modalOverlayOpenRef = useRef(false);
  const previewDirtyRef = useRef(false);
  const [onlineConnected, setOnlineConnected] = useState(false);
  const [onlinePlayerId, setOnlinePlayerId] = useState<string | null>(null);
  const [onlineRoom, setOnlineRoom] = useState<RoomState | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [initialJoinCode, setInitialJoinCode] = useState('');

  // Keep modalOverlayOpenRef synced inside an effect (never mutate refs during React render)
  useEffect(() => {
    modalOverlayOpenRef.current =
      showMapModal ||
      showOnlineModal ||
      showMatchSetup ||
      showGauntletModal ||
      Boolean(seriesState?.pendingDraftTeam);
  }, [showMapModal, showOnlineModal, showMatchSetup, showGauntletModal, seriesState?.pendingDraftTeam]);

  const syncBodyState = useCallback((next: AppScreen) => {
    screenRef.current = next;
    document.body.dataset.state = next;
    setScreen(next);
    if (next !== 'playing') {
      audioRef.current?.setWindAmbience(0);
      lastWindAmbienceRef.current = Number.NaN;
      lastTimerTickSecRef.current = null;
    } else {
      lastWindAmbienceRef.current = Number.NaN;
    }
  }, []);

  const syncZoomDisplay = useCallback((rawMult: number, immediate = false) => {
    const rounded = rawMult <= 1.03 ? 1 : Math.round(rawMult * 10) / 10;
    if (rounded <= 1 && panModeRef.current) {
      panModeRef.current = false;
      setPanMode(false);
    }
    if (rounded !== lastZoomDisplayRef.current) {
      const now = performance.now();
      if (immediate || rounded === 1 || now - lastZoomSyncMsRef.current >= 250) {
        lastZoomDisplayRef.current = rounded;
        lastZoomSyncMsRef.current = now;
        setZoomMult(rounded);
      }
    }
  }, []);

  const persistPrefs = useCallback(() => {
    savePrefs({
      volume: volumeRef.current,
      autoCamEnabled: autoCamRef.current,
      reducedShake: reducedShakeRef.current,
      onboardingDismissed: onboardingDismissedRef.current,
    });
  }, []);

  const handleDismissOnboarding = useCallback(() => {
    if (onboardingDismissedRef.current) return;
    onboardingDismissedRef.current = true;
    setShowOnboardingHint(false);
    persistPrefs();
  }, [persistPrefs]);

  const getCurrentSnapshot = useCallback((): WorldSnapshot | null => {
    if (latestSnapRef.current) return latestSnapRef.current;
    if (modeRef.current === 'online') {
      return netRef.current?.getInterpolatedSnapshot(performance.now(), null) ?? null;
    }
    return simRef.current?.getSnapshot(1) ?? null;
  }, []);

  const getCanvasRect = useCallback((refresh = false): DOMRect | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    if (refresh || !canvasRectRef.current) {
      canvasRectRef.current = canvas.getBoundingClientRect();
    }
    return canvasRectRef.current;
  }, []);

  const handleZoomIn = useCallback(() => {
    const renderer = rendererRef.current;
    if (!renderer || screenRef.current !== 'playing') return;
    audioRef.current?.playUiClick();
    const next = renderer.zoomByStep(1, getCurrentSnapshot());
    syncZoomDisplay(next, true);
  }, [getCurrentSnapshot, syncZoomDisplay]);

  const handleZoomOut = useCallback(() => {
    const renderer = rendererRef.current;
    if (!renderer || screenRef.current !== 'playing') return;
    audioRef.current?.playUiClick();
    const next = renderer.zoomByStep(-1, getCurrentSnapshot());
    syncZoomDisplay(next, true);
  }, [getCurrentSnapshot, syncZoomDisplay]);

  const handleFocusPreset = useCallback(
    (preset: HudCameraPreset) => {
      const renderer = rendererRef.current;
      if (!renderer || screenRef.current !== 'playing') return;
      audioRef.current?.playUiClick();
      const next = renderer.focusPreset(preset, getCurrentSnapshot());
      syncZoomDisplay(next, true);
    },
    [getCurrentSnapshot, syncZoomDisplay]
  );

  const handleToggleZoom = useCallback(() => {
    const renderer = rendererRef.current;
    if (!renderer || screenRef.current !== 'playing') return;
    audioRef.current?.playUiClick();
    const status = renderer.getCameraStatus();
    if (status.effectiveZoomMult > 1.08 || status.zoomMult > 1.03) {
      const next = renderer.focusPreset('overview', getCurrentSnapshot());
      syncZoomDisplay(next, true);
    } else {
      const next = renderer.focusPreset('shooter', getCurrentSnapshot(), 2.1);
      syncZoomDisplay(next, true);
    }
  }, [getCurrentSnapshot, syncZoomDisplay]);

  const handleTogglePanMode = useCallback(() => {
    const renderer = rendererRef.current;
    if (!renderer || screenRef.current !== 'playing') return;
    audioRef.current?.playUiClick();
    const status = renderer.getCameraStatus();
    if (!panModeRef.current && status.effectiveZoomMult <= 1.03 && status.zoomMult <= 1.03) {
      const next = renderer.focusPreset('shooter', getCurrentSnapshot(), 1.85);
      syncZoomDisplay(next, true);
    }
    const nextPan = !panModeRef.current;
    panModeRef.current = nextPan;
    setPanMode(nextPan);
  }, [getCurrentSnapshot, syncZoomDisplay]);

  const handleVolumeChange = useCallback(
    (nextVolume: number) => {
      const clamped = Math.max(0, Math.min(1, nextVolume));
      volumeRef.current = clamped;
      setVolume(clamped);
      audioRef.current?.unlock();
      audioRef.current?.setVolume(clamped);
      if (clamped > 0 && audioRef.current?.isMuted()) {
        audioRef.current.setMuted(false);
        setMuted(false);
      }
      if (clamped > 0) {
        lastWindAmbienceRef.current = Number.NaN;
      }
      persistPrefs();
    },
    [persistPrefs]
  );

  const handleToggleAutoCam = useCallback(() => {
    const next = !autoCamRef.current;
    autoCamRef.current = next;
    setAutoCamEnabled(next);
    rendererRef.current?.setAutoCam(next);
    audioRef.current?.playUiClick();
    persistPrefs();
  }, [persistPrefs]);

  const handleToggleReducedShake = useCallback(() => {
    const next = !reducedShakeRef.current;
    reducedShakeRef.current = next;
    setReducedShake(next);
    rendererRef.current?.setReducedShake(next);
    audioRef.current?.playUiClick();
    persistPrefs();
  }, [persistPrefs]);

  const canLocalControl = useCallback((snap: WorldSnapshot): boolean => {
    if (screenRef.current !== 'playing') return false;
    if (snap.hud.phase !== 'aiming') return false;
    if (modeRef.current === 'local_pvp') return true;
    if (modeRef.current === 'solo_ai') return snap.hud.activeTeam === 'left';
    if (modeRef.current === 'online') return localTeamRef.current === snap.hud.activeTeam;
    return false;
  }, []);

  const canLocalTriggerAbility = useCallback((snap: WorldSnapshot): boolean => {
    if (screenRef.current !== 'playing') return false;
    if (!snap.hud.canTriggerAbility) return false;
    if (modeRef.current === 'local_pvp') return true;
    if (modeRef.current === 'solo_ai') return snap.hud.activeTeam === 'left';
    if (modeRef.current === 'online') return localTeamRef.current === snap.hud.activeTeam;
    return false;
  }, []);

  const processEvents = useCallback((events: SimEvent[], snap: WorldSnapshot | null) => {
    const particles = particlesRef.current;
    const renderer = rendererRef.current;
    const audio = audioRef.current;
    if (!particles || !renderer || !audio) return;

    const allowLocalTimeFx = modeRef.current !== 'online';

    for (const evt of events) {
      renderer.notifyCameraEvent(evt, snap);
      particles.emitFromEvent(evt);
      audio.playEvent(evt);

      if (evt.type === 'explosion' || evt.type === 'donkey_smash' || evt.type === 'magnet_burst') {
        const power = evt.intensity ?? 1;
        renderer.addTrauma(Math.min(0.92, 0.45 * power));
        renderer.addScorchMark(evt.x, evt.y, evt.radius ?? 120);
        if (allowLocalTimeFx) {
          hitstopRef.current = Math.max(
            hitstopRef.current,
            evt.type === 'donkey_smash' ? 0.042 : 0.036
          );
          if (
            power >= 1.15 ||
            evt.weapon === 'holy' ||
            evt.weapon === 'donkey' ||
            evt.weapon === 'babzooka'
          ) {
            slowMoTimerRef.current = Math.max(slowMoTimerRef.current, 0.24);
          }
        }
      } else if (evt.type === 'ko') {
        renderer.addTrauma(0.45);
        if (allowLocalTimeFx) {
          hitstopRef.current = Math.max(hitstopRef.current, 0.045);
          slowMoTimerRef.current = Math.max(slowMoTimerRef.current, 0.28);
        }
      } else if (evt.type === 'storm_strike') {
        renderer.addTrauma(0.48);
        renderer.addScorchMark(evt.x, evt.y, evt.radius ?? 110);
        if (allowLocalTimeFx) {
          hitstopRef.current = Math.max(hitstopRef.current, 0.03);
        }
      } else if (evt.type === 'beam_snap' || evt.type === 'structural_creak') {
        renderer.addTrauma(0.22);
        if (allowLocalTimeFx) {
          hitstopRef.current = Math.max(hitstopRef.current, 0.014);
        }
      } else if (
        evt.type === 'glass_cleave' ||
        evt.type === 'shatter' ||
        evt.type === 'brick_break' ||
        evt.type === 'steel_ricochet'
      ) {
        renderer.addTrauma(0.18);
      } else if (evt.type === 'donkey_call' || evt.type === 'boulder_crush' || evt.type === 'sniper_pierce') {
        renderer.addTrauma(0.22);
      } else if (
        evt.type === 'mystery_box_pickup' ||
        evt.type === 'balloon_pop' ||
        evt.type === 'wmd_unlock' ||
        evt.type === 'crate_break'
      ) {
        renderer.addTrauma(0.2);
      } else if (
        evt.type === 'portal_warp' ||
        evt.type === 'bumper_bounce' ||
        evt.type === 'crystal_zap' ||
        evt.type === 'tv_zap' ||
        evt.type === 'trampoline_deflect'
      ) {
        renderer.addTrauma(0.22);
        if (allowLocalTimeFx) {
          hitstopRef.current = Math.max(hitstopRef.current, 0.016);
        }
      } else if (evt.type === 'bell_gong' || evt.type === 'quake_rumble') {
        renderer.addTrauma(0.42);
        if (allowLocalTimeFx) {
          hitstopRef.current = Math.max(hitstopRef.current, 0.025);
        }
      } else if (
        evt.type === 'boiler_launch' ||
        evt.type === 'firework_stash_burst' ||
        evt.type === 'meteor_call'
      ) {
        renderer.addTrauma(0.28);
      } else if (evt.type === 'volcano_erupt') {
        renderer.addTrauma(0.42);
        if (allowLocalTimeFx) {
          hitstopRef.current = Math.max(hitstopRef.current, 0.028);
        }
      } else if (evt.type === 'steel_conduct' || evt.type === 'hype_ready' || evt.type === 'last_stand') {
        renderer.addTrauma(0.22);
      } else if (evt.type === 'neighbor_glass_crash') {
        renderer.addTrauma(0.2);
        if (allowLocalTimeFx) {
          hitstopRef.current = Math.max(hitstopRef.current, 0.016);
        }
      } else if (evt.type === 'trick_shot') {
        renderer.addTrauma(0.18);
      } else if (evt.type === 'debris_dust' || evt.type === 'impact_clack') {
        renderer.addTrauma(Math.min(0.14, 0.05 + (evt.intensity ?? 0.5) * 0.07));
      }
    }
  }, []);

  const applyMapSettings = useCallback(
    (
      nextWorldMode: WorldMode,
      nextWorldSeed: string,
      nextMirror: boolean,
      nextEnabled: TemplateMapId[],
      previewOverride?: TemplateMapId
    ) => {
      const cleanMode = sanitizeWorldMode(nextWorldMode);
      const cleanSeed = normalizeWorldSeed(nextWorldSeed);
      const cleanMaps = sanitizeEnabledMaps(nextEnabled);
      worldModeRef.current = cleanMode;
      worldSeedRef.current = cleanSeed;
      mirrorModeRef.current = nextMirror;
      enabledMapsRef.current = cleanMaps;
      setWorldMode(cleanMode);
      setWorldSeed(cleanSeed);
      if (cleanSeed) setPreviewSeed(cleanSeed);
      setMirrorMode(nextMirror);
      setEnabledMaps(cleanMaps);
      saveMapSettings(cleanMode, cleanSeed, nextMirror, cleanMaps);

      if (screenRef.current === 'title' && simRef.current) {
        simRef.current.resetWorld({
          ambientPreview: true,
          aiTeams: { left: false, right: true },
          worldMode: previewOverride ? 'templates' : cleanMode,
          worldSeed: cleanSeed,
          mirrorMode: nextMirror,
          enabledMaps: cleanMaps,
          leftMapOverride: previewOverride,
          rightMapOverride: previewOverride ? (nextMirror ? previewOverride : undefined) : undefined,
        });
        latestSnapRef.current = simRef.current.getSnapshot(1);
        previewDirtyRef.current = true;
      }
    },
    []
  );

  const handleChangeMatchRules = useCallback((nextRules: MatchRulesConfig) => {
    matchRulesRef.current = nextRules;
    setMatchRules(nextRules);
    saveMatchRules(nextRules);
    audioRef.current?.playUiClick();
  }, []);

  const handleApplyMapPreset = useCallback(
    (preset: 'classic' | 'symmetrical' | 'all_templates' | 'procedural') => {
      audioRef.current?.playUiClick();
      if (preset === 'classic') {
        applyMapSettings('templates', '', false, [...CLASSIC_PARTY_MAP_IDS]);
      } else if (preset === 'symmetrical') {
        applyMapSettings('procedural', worldSeedRef.current, true, enabledMapsRef.current);
      } else if (preset === 'all_templates') {
        applyMapSettings('templates', '', mirrorModeRef.current, [...HOUSE_MAP_ORDER]);
      } else {
        applyMapSettings('mixed', worldSeedRef.current, false, enabledMapsRef.current);
      }
    },
    [applyMapSettings]
  );

  const handleChangeWorldMode = useCallback(
    (nextMode: WorldMode) => {
      audioRef.current?.playUiClick();
      applyMapSettings(nextMode, worldSeedRef.current, mirrorModeRef.current, enabledMapsRef.current);
    },
    [applyMapSettings]
  );

  const handleChangeWorldSeed = useCallback(
    (nextRaw: string) => {
      const clean = normalizeWorldSeed(nextRaw);
      applyMapSettings(worldModeRef.current, clean, mirrorModeRef.current, enabledMapsRef.current);
    },
    [applyMapSettings]
  );

  const handleRandomizeSeed = useCallback(() => {
    audioRef.current?.playUiClick();
    const fresh = generateRandomSeed();
    setPreviewSeed(fresh);
    const nextMode: WorldMode = worldModeRef.current === 'templates' ? 'procedural' : worldModeRef.current;
    applyMapSettings(nextMode, fresh, mirrorModeRef.current, enabledMapsRef.current);
  }, [applyMapSettings]);

  const handleToggleMirrorMode = useCallback(
    (next?: boolean) => {
      audioRef.current?.playUiClick();
      const target = typeof next === 'boolean' ? next : !mirrorModeRef.current;
      applyMapSettings(worldModeRef.current, worldSeedRef.current, target, enabledMapsRef.current);
    },
    [applyMapSettings]
  );

  const handleToggleMapInRoster = useCallback(
    (mapId: TemplateMapId) => {
      const current = enabledMapsRef.current;
      const exists = current.includes(mapId);
      if (exists && current.length <= 1) return; // Always keep at least 1 template active
      audioRef.current?.playUiClick();
      const next = exists ? current.filter((id) => id !== mapId) : [...current, mapId];
      applyMapSettings(worldModeRef.current, worldSeedRef.current, mirrorModeRef.current, next);
    },
    [applyMapSettings]
  );

  const handleEnableAllMaps = useCallback(() => {
    audioRef.current?.playUiClick();
    applyMapSettings(worldModeRef.current, worldSeedRef.current, mirrorModeRef.current, [...HOUSE_MAP_ORDER]);
  }, [applyMapSettings]);

  const handlePreviewMap = useCallback((mapId: TemplateMapId) => {
    audioRef.current?.playUiClick();
    if (screenRef.current === 'title' && simRef.current) {
      simRef.current.resetWorld({
        ambientPreview: true,
        aiTeams: { left: false, right: true },
        worldMode: 'templates',
        mirrorMode: mirrorModeRef.current,
        enabledMaps: enabledMapsRef.current,
        leftMapOverride: mapId,
        rightMapOverride: mirrorModeRef.current ? mapId : undefined,
      });
      latestSnapRef.current = simRef.current.getSnapshot(1);
      previewDirtyRef.current = true;
    }
  }, []);

  const handlePreviewProcedural = useCallback((seed: string) => {
    audioRef.current?.playUiClick();
    const clean = normalizeWorldSeed(seed) || generateRandomSeed();
    setPreviewSeed(clean);
    if (screenRef.current === 'title' && simRef.current) {
      simRef.current.resetWorld({
        ambientPreview: true,
        aiTeams: { left: false, right: true },
        worldMode: 'procedural',
        worldSeed: clean,
        mirrorMode: mirrorModeRef.current,
        enabledMaps: enabledMapsRef.current,
      });
      latestSnapRef.current = simRef.current.getSnapshot(1);
      previewDirtyRef.current = true;
    }
  }, []);

  const clearAiDraftTimer = useCallback(() => {
    if (aiDraftTimerRef.current !== null) {
      window.clearTimeout(aiDraftTimerRef.current);
      aiDraftTimerRef.current = null;
    }
  }, []);

  const startLocalMatch = useCallback(
    (
      nextMode: 'solo_ai' | 'local_pvp',
      overrideOpts?: {
        worldMode?: WorldMode;
        worldSeed?: string;
        mirrorMode?: boolean;
        enabledMaps?: TemplateMapId[];
        leftMapOverride?: HouseMapId;
        rightMapOverride?: HouseMapId;
        landscapeFeatureOverride?: LandscapeFeatureId;
        rulesOverride?: MatchRulesConfig;
        aiPersonalityOverride?: AiPersonalityId;
        mutatorsOverride?: StreetMutatorId[];
        sessionMode?: SessionMode;
        gauntletStage?: GauntletStageSpec | null;
        dailySpec?: DailyChallengeSpec | null;
        keepSeries?: boolean;
      }
    ) => {
      audioRef.current?.unlock();
      audioRef.current?.playUiClick();
      clearAiDraftTimer();

      // Disconnect any leftover online room/socket cleanly when starting a local match
      if (modeRef.current === 'online' || netRef.current?.isConnected()) {
        netRef.current?.leaveRoom();
        netRef.current?.disconnect();
        setOnlineRoom(null);
      }

      const nextSession: SessionMode = overrideOpts?.sessionMode ?? 'standard';
      activeSessionModeRef.current = nextSession;
      setActiveSessionMode(nextSession);

      const nextStage = nextSession === 'gauntlet' ? (overrideOpts?.gauntletStage ?? null) : null;
      activeGauntletStageRef.current = nextStage;
      setActiveGauntletStage(nextStage);
      if (nextSession !== 'gauntlet') {
        setLastGauntletStars(0);
      }

      if (nextSession === 'daily' && overrideOpts?.dailySpec) {
        activeDailySpecRef.current = overrideOpts.dailySpec;
        setActiveDailySpec(overrideOpts.dailySpec);
        setDailyBest(loadDailyBest(overrideOpts.dailySpec.dateKey));
      }

      const effectiveRules = overrideOpts?.rulesOverride ?? matchRulesRef.current;
      const effectiveMutators = overrideOpts?.mutatorsOverride ?? effectiveRules.mutators ?? [];

      if (nextSession === 'standard' && !overrideOpts?.keepSeries) {
        if (effectiveRules.seriesBestOf === 3) {
          seriesModeRef.current = nextMode;
          const freshSeries: MatchSeriesState = {
            active: true,
            bestOf: 3,
            round: 1,
            leftWins: 0,
            rightWins: 0,
            activeMutators: [...effectiveMutators],
            pendingDraftTeam: null,
            draftChoices: [],
          };
          seriesStateRef.current = freshSeries;
          setSeriesState(freshSeries);
        } else {
          seriesStateRef.current = null;
          setSeriesState(null);
        }
      } else if (nextSession !== 'standard') {
        seriesStateRef.current = null;
        setSeriesState(null);
      }

      modeRef.current = nextMode;
      const nextLocalTeam: TeamId | null = nextMode === 'solo_ai' ? 'left' : null;
      localTeamRef.current = nextLocalTeam;
      setLocalTeam(nextLocalTeam);
      setMode(nextMode);
      setShowOnlineModal(false);
      setShowMapModal(false);
      setShowMatchSetup(false);
      setShowGauntletModal(false);
      setFrozenStats(null);
      pendingGameoverStatsRef.current = null;
      matchFinalizedRef.current = false;
      hitstopRef.current = 0;
      slowMoTimerRef.current = 0;
      lastTimerTickSecRef.current = null;
      cancelAllInputRef.current(false);

      particlesRef.current?.clear();
      rendererRef.current?.clearScorchMarks();

      simRef.current?.resetWorld({
        ambientPreview: false,
        aiTeams: nextMode === 'solo_ai' ? { left: false, right: true } : { left: false, right: false },
        worldMode: overrideOpts?.worldMode ?? worldModeRef.current,
        worldSeed: overrideOpts?.worldSeed ?? worldSeedRef.current,
        mirrorMode: overrideOpts?.mirrorMode ?? mirrorModeRef.current,
        enabledMaps: overrideOpts?.enabledMaps ?? enabledMapsRef.current,
        leftMapOverride: overrideOpts?.leftMapOverride,
        rightMapOverride: overrideOpts?.rightMapOverride,
        landscapeFeatureOverride: overrideOpts?.landscapeFeatureOverride,
        strictWeaponLock: true,
        ...effectiveRules,
        squadPreset: effectiveRules.squadPreset,
        mutators: effectiveMutators,
        aiPersonality: overrideOpts?.aiPersonalityOverride ?? effectiveRules.aiPersonality,
      });

      const snap = simRef.current?.getSnapshot(1) ?? null;
      latestSnapRef.current = snap;
      rendererRef.current?.resetCameraImmediate(snap);
      syncZoomDisplay(rendererRef.current?.getCameraStatus().zoomMult ?? 1, true);

      if (snap) {
        lastHudSigRef.current = hudSignature(snap.hud);
        setHud(snap.hud);
        const charges = extractAbilityCharges(snap);
        lastAbilityChargesRef.current = charges;
        setAbilityChargesLeft(charges);
      }
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      syncBodyState('playing');
    },
    [clearAiDraftTimer, syncBodyState, syncZoomDisplay]
  );

  const handleSelectGauntletStage = useCallback(
    (stage: GauntletStageSpec) => {
      startLocalMatch('solo_ai', {
        sessionMode: 'gauntlet',
        gauntletStage: stage,
        worldMode: 'templates',
        worldSeed: stage.worldSeed,
        mirrorMode: false,
        leftMapOverride: stage.leftMapId,
        rightMapOverride: stage.rightMapId,
        landscapeFeatureOverride: stage.landscapeFeature,
        rulesOverride: stage.rules,
        aiPersonalityOverride: stage.aiPersonality,
        mutatorsOverride: stage.rules.mutators ?? [],
      });
    },
    [startLocalMatch]
  );

  const handleStartDaily = useCallback(
    (customDateKey?: string) => {
      const spec = getDailyChallengeSpec(customDateKey ?? getDailyDateKey());
      startLocalMatch('solo_ai', {
        sessionMode: 'daily',
        dailySpec: spec,
        worldMode: 'templates',
        worldSeed: spec.worldSeed,
        mirrorMode: false,
        leftMapOverride: spec.leftMapId,
        rightMapOverride: spec.rightMapId,
        landscapeFeatureOverride: spec.landscapeFeature,
        rulesOverride: spec.rules,
        aiPersonalityOverride: spec.aiPersonality,
        mutatorsOverride: spec.rules.mutators ?? [spec.mutator],
      });
    },
    [startLocalMatch]
  );

  const finalizeMatchOver = useCallback(
    (finalStats: MatchStats) => {
      if (matchFinalizedRef.current) return;
      matchFinalizedRef.current = true;
      cancelAllInputRef.current(false);

      if (activeSessionModeRef.current === 'gauntlet' && activeGauntletStageRef.current) {
        const result = saveGauntletStageResult(activeGauntletStageRef.current.id, finalStats, 'left');
        setGauntletProgress(result.progress);
        setLastGauntletStars(result.starsEarned);
      } else if (activeSessionModeRef.current === 'daily' && activeDailySpecRef.current) {
        const rec = recordDailyAttempt(finalStats, activeDailySpecRef.current.dateKey, 'left');
        setDailyBest(rec);
      } else if (seriesStateRef.current?.active && modeRef.current !== 'online') {
        const cur = seriesStateRef.current;
        const nextSeries: MatchSeriesState = {
          ...cur,
          leftWins: cur.leftWins + (finalStats.winner === 'left' ? 1 : 0),
          rightWins: cur.rightWins + (finalStats.winner === 'right' ? 1 : 0),
          pendingDraftTeam: null,
          draftChoices: [],
        };
        seriesStateRef.current = nextSeries;
        setSeriesState(nextSeries);
      }

      setFrozenStats(finalStats);
      syncBodyState('gameover');
    },
    [syncBodyState]
  );

  useEffect(() => {
    finalizeMatchOverRef.current = finalizeMatchOver;
  }, [finalizeMatchOver]);

  const handlePickMutator = useCallback(
    (mutatorId: StreetMutatorId) => {
      clearAiDraftTimer();
      const cur = seriesStateRef.current;
      if (!cur || !cur.active) return;
      const nextMutators = cur.activeMutators.includes(mutatorId)
        ? [...cur.activeMutators]
        : [...cur.activeMutators, mutatorId];
      const nextSeries: MatchSeriesState = {
        ...cur,
        round: cur.round + 1,
        activeMutators: nextMutators,
        pendingDraftTeam: null,
        draftChoices: [],
      };
      seriesStateRef.current = nextSeries;
      setSeriesState(nextSeries);

      startLocalMatch(seriesModeRef.current, {
        keepSeries: true,
        mutatorsOverride: nextMutators,
        rulesOverride: {
          ...matchRulesRef.current,
          mutators: nextMutators,
        },
      });
    },
    [clearAiDraftTimer, startLocalMatch]
  );

  const handleOpenMutatorDraft = useCallback(() => {
    const cur = seriesStateRef.current;
    if (!cur || !cur.active) return;
    audioRef.current?.playUiClick();
    clearAiDraftTimer();

    // Trailing team (loser of the just-finished round) gets the comeback Mutator Draft pick!
    const trailingTeam: TeamId =
      frozenStats?.winner === 'left'
        ? 'right'
        : frozenStats?.winner === 'right'
          ? 'left'
          : cur.leftWins <= cur.rightWins
            ? 'left'
            : 'right';

    const seedKey = `${worldSeedRef.current || 'STREET'}-R${cur.round + 1}-${cur.leftWins}-${cur.rightWins}`;
    const choices = rollMutatorDraftChoices(seedKey, cur.activeMutators, 3);
    const nextSeries: MatchSeriesState = {
      ...cur,
      pendingDraftTeam: trailingTeam,
      draftChoices: choices,
    };
    seriesStateRef.current = nextSeries;
    setSeriesState(nextSeries);

    // If AI trails in Solo mode, showcase the draft briefly and auto-pick deterministically
    if (seriesModeRef.current === 'solo_ai' && trailingTeam === 'right' && choices.length > 0) {
      aiDraftTimerRef.current = window.setTimeout(() => {
        aiDraftTimerRef.current = null;
        handlePickMutator(choices[0]);
      }, 1350);
    }
  }, [clearAiDraftTimer, frozenStats?.winner, handlePickMutator]);

  const returnToTitle = useCallback(() => {
    audioRef.current?.playUiClick();
    clearAiDraftTimer();
    if (modeRef.current === 'online' || netRef.current?.isConnected()) {
      netRef.current?.leaveRoom();
      netRef.current?.disconnect();
      setOnlineRoom(null);
    }
    cancelAllInputRef.current(false);
    setPhoneControllerOpen(false);
    setShowMatchSetup(false);
    setShowGauntletModal(false);
    activeSessionModeRef.current = 'standard';
    setActiveSessionMode('standard');
    activeGauntletStageRef.current = null;
    setActiveGauntletStage(null);
    seriesStateRef.current = null;
    setSeriesState(null);
    setFrozenStats(null);
    pendingGameoverStatsRef.current = null;
    matchFinalizedRef.current = false;
    hitstopRef.current = 0;
    slowMoTimerRef.current = 0;
    lastTimerTickSecRef.current = null;
    particlesRef.current?.clear();
    rendererRef.current?.clearScorchMarks();
    modeRef.current = 'solo_ai';
    localTeamRef.current = 'left';
    setMode('solo_ai');
    setLocalTeam('left');

    simRef.current?.resetWorld({
      ambientPreview: true,
      aiTeams: { left: false, right: true },
      worldMode: worldModeRef.current,
      worldSeed: worldSeedRef.current,
      mirrorMode: mirrorModeRef.current,
      enabledMaps: enabledMapsRef.current,
    });
    const titleSnap = simRef.current?.getSnapshot(1) ?? null;
    latestSnapRef.current = titleSnap;
    rendererRef.current?.resetCameraImmediate(titleSnap);
    syncZoomDisplay(1, true);
    syncBodyState('title');
  }, [clearAiDraftTimer, syncBodyState, syncZoomDisplay]);

  useEffect(() => {
    returnToTitleRef.current = returnToTitle;
  }, [returnToTitle]);

  const handleOpenOnline = useCallback(() => {
    audioRef.current?.unlock();
    audioRef.current?.playUiClick();
    setOnlineError(null);
    setShowOnlineModal(true);
    netRef.current?.connect().catch((err: Error) => {
      setOnlineError(err.message || 'Unable to connect to multiplayer server.');
    });
  }, []);

  const handleFireShot = useCallback((team: TeamId, pull: Vec2, weapon: WeaponId) => {
    if (modeRef.current === 'online') {
      netRef.current?.fireShot(pull, weapon);
      return;
    }
    const sim = simRef.current;
    if (sim?.fireShot(team, pull, weapon)) {
      latestSnapRef.current = sim.getSnapshot(1);
    }
  }, []);

  const handleTriggerAbility = useCallback((targetWorld?: Vec2) => {
    if (modeRef.current === 'online') {
      netRef.current?.triggerAbility(targetWorld);
      return;
    }
    const sim = simRef.current;
    if (!sim) return;
    const snap = latestSnapRef.current ?? sim.getSnapshot(1);
    if (sim.triggerActiveAbility(snap.hud.activeTeam, targetWorld)) {
      latestSnapRef.current = sim.getSnapshot(1);
    }
  }, []);

  const handleHudTriggerAbility = useCallback(() => {
    handleTriggerAbility();
  }, [handleTriggerAbility]);

  const handleTogglePhoneController = useCallback(() => {
    audioRef.current?.playUiClick();
    setPhoneControllerOpen((prev) => !prev);
  }, []);

  const handleSelectNeighbor = useCallback((neighborId: string) => {
    audioRef.current?.playUiClick();
    cancelAllInputRef.current(true);
    if (modeRef.current === 'online') {
      netRef.current?.selectNeighbor(neighborId);
      return;
    }
    const sim = simRef.current;
    if (!sim) return;
    const snap = sim.getSnapshot(1);
    if (sim.selectActiveNeighbor(snap.hud.activeTeam, neighborId)) {
      latestSnapRef.current = sim.getSnapshot(1);
    }
  }, []);

  const handleSelectWeapon = useCallback((weapon: WeaponId) => {
    audioRef.current?.playUiClick();
    if (modeRef.current === 'online') {
      netRef.current?.selectWeapon(weapon);
      return;
    }
    const sim = simRef.current;
    if (!sim) return;
    const snap = sim.getSnapshot(1);
    if (sim.selectWeapon(snap.hud.activeTeam, weapon)) {
      latestSnapRef.current = sim.getSnapshot(1);
    }
  }, []);

  const handleToggleSuperWeapon = useCallback(() => {
    const snap = getCurrentSnapshot();
    if (!snap) return;
    const activeTeam = snap.hud.activeTeam;
    const superWeapon = snap.hud.pendingSuperWeapon?.[activeTeam];
    if (!superWeapon) return;
    const roster = activeTeam === 'left' ? snap.hud.leftNeighbors : snap.hud.rightNeighbors;
    const activeNbr = roster.find((n) => n.id === snap.hud.activeNeighborId);
    const baseWeapon = activeNbr?.signatureWeapon ?? snap.hud.selectedWeapon;
    const nextWeapon = snap.hud.selectedWeapon === superWeapon ? baseWeapon : superWeapon;
    handleSelectWeapon(nextWeapon);
  }, [getCurrentSnapshot, handleSelectWeapon]);

  const handleRoomHop = useCallback(() => {
    const snap = getCurrentSnapshot();
    if (!snap || !canLocalControl(snap)) return;
    const tokens = snap.hud.tacticalTokens?.[snap.hud.activeTeam];
    if (tokens !== undefined && tokens <= 0) return;
    if (modeRef.current === 'online') {
      audioRef.current?.playUiClick();
      cancelAllInputRef.current(true);
      netRef.current?.roomHop();
      return;
    }
    const simWithTactics = simRef.current as (NeighborhoodSimulation & TacticalSimActions) | null;
    if (simWithTactics?.performRoomHop?.(snap.hud.activeTeam)) {
      audioRef.current?.playUiClick();
      cancelAllInputRef.current(true);
      latestSnapRef.current = simRef.current?.getSnapshot(1) ?? latestSnapRef.current;
    }
  }, [canLocalControl, getCurrentSnapshot]);

  const handleBrace = useCallback(() => {
    const snap = getCurrentSnapshot();
    if (!snap || !canLocalControl(snap)) return;
    const tokens = snap.hud.tacticalTokens?.[snap.hud.activeTeam];
    if (tokens !== undefined && tokens <= 0) return;
    const roster = snap.hud.activeTeam === 'left' ? snap.hud.leftNeighbors : snap.hud.rightNeighbors;
    const activeNbr = roster.find((n) => n.id === snap.hud.activeNeighborId);
    if ((activeNbr?.bracedTurns ?? 0) > 0) return;
    if (modeRef.current === 'online') {
      audioRef.current?.playUiClick();
      netRef.current?.brace();
      return;
    }
    const simWithTactics = simRef.current as (NeighborhoodSimulation & TacticalSimActions) | null;
    if (simWithTactics?.performBrace?.(snap.hud.activeTeam)) {
      audioRef.current?.playUiClick();
      latestSnapRef.current = simRef.current?.getSnapshot(1) ?? latestSnapRef.current;
    }
  }, [canLocalControl, getCurrentSnapshot]);

  const handleToggleMute = useCallback(() => {
    audioRef.current?.unlock();
    const next = audioRef.current?.toggleMute() ?? false;
    setMuted(next);
    if (!next) {
      lastWindAmbienceRef.current = Number.NaN;
    }
  }, []);

  const handlePauseToggle = useCallback(() => {
    audioRef.current?.playUiClick();
    if (screenRef.current === 'playing') {
      cancelAllInputRef.current(true);
      syncBodyState('paused');
    } else if (screenRef.current === 'paused') {
      syncBodyState('playing');
    }
  }, [syncBodyState]);

  const handleRestart = useCallback(() => {
    audioRef.current?.playUiClick();
    if (modeRef.current === 'online') {
      netRef.current?.rematch();
      return;
    }
    if (activeSessionModeRef.current === 'gauntlet' && activeGauntletStageRef.current) {
      handleSelectGauntletStage(activeGauntletStageRef.current);
      return;
    }
    if (activeSessionModeRef.current === 'daily' && activeDailySpecRef.current) {
      handleStartDaily(activeDailySpecRef.current.dateKey);
      return;
    }
    startLocalMatch(modeRef.current === 'local_pvp' ? 'local_pvp' : 'solo_ai');
  }, [handleSelectGauntletStage, handleStartDaily, startLocalMatch]);

  const handleCloseModals = useCallback(() => {
    setShowMapModal(false);
    setShowOnlineModal(false);
    setShowMatchSetup(false);
    setShowGauntletModal(false);
  }, []);

  const handleQuickStart = useCallback(() => {
    startLocalMatch('solo_ai');
  }, [startLocalMatch]);

  const handlePhoneAimChange = useCallback(
    (pull: Vec2 | null) => {
      if (!pull) {
        if (modeRef.current === 'online') {
          netRef.current?.sendAim(null);
        } else {
          simRef.current?.setAimPreview(null);
        }
        return;
      }
      const snap = getCurrentSnapshot();
      if (!snap || !canLocalControl(snap)) return;
      const preview: AimPreview = {
        team: snap.hud.activeTeam,
        shooterId: snap.hud.activeNeighborId,
        origin: getNeighborSlingshotOrigin(snap),
        pull,
        weapon: snap.hud.selectedWeapon,
        active: true,
      };
      if (modeRef.current === 'online') {
        const now = performance.now();
        if (now - lastPhoneAimEmitRef.current > 35) {
          lastPhoneAimEmitRef.current = now;
          netRef.current?.sendAim(preview);
        }
      } else {
        simRef.current?.setAimPreview(preview);
      }
    },
    [canLocalControl, getCurrentSnapshot]
  );

  const handlePhoneFireShot = useCallback(
    (pull: Vec2) => {
      const snap = getCurrentSnapshot();
      if (!snap || !canLocalControl(snap)) return;
      handleDismissOnboarding();
      handleFireShot(snap.hud.activeTeam, pull, snap.hud.selectedWeapon);
    },
    [canLocalControl, getCurrentSnapshot, handleDismissOnboarding, handleFireShot]
  );

  // Unified pointer, touch pinch-zoom, wheel, and keyboard input hook
  const {
    canvasCursor,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
    handlePointerLeave,
    stepFrameInput,
    cancelAllInput,
  } = useGameInput({
    canvasRef,
    simRef,
    rendererRef,
    audioRef,
    netRef,
    screenRef,
    modeRef,
    panModeRef,
    modalOverlayOpenRef,
    screen,
    panMode,
    getCurrentSnapshot,
    canLocalControl,
    canLocalTriggerAbility,
    syncZoomDisplay,
    getCanvasRect,
    onFireShot: handleFireShot,
    onTriggerAbility: handleTriggerAbility,
    onFocusPreset: handleFocusPreset,
    onZoomIn: handleZoomIn,
    onZoomOut: handleZoomOut,
    onToggleZoom: handleToggleZoom,
    onTogglePanMode: handleTogglePanMode,
    onToggleMute: handleToggleMute,
    onPauseToggle: handlePauseToggle,
    onRestart: handleRestart,
    onQuickStart: handleQuickStart,
    onCloseModals: handleCloseModals,
    onDismissOnboarding: handleDismissOnboarding,
    onSelectNeighbor: handleSelectNeighbor,
    onToggleSuperWeapon: handleToggleSuperWeapon,
    onRoomHop: handleRoomHop,
    onBrace: handleBrace,
  });

  useEffect(() => {
    stepFrameInputRef.current = stepFrameInput;
    cancelAllInputRef.current = cancelAllInput;
  }, [cancelAllInput, stepFrameInput]);

  // Initialize Simulation, Renderer, Particles, Audio, WebSocket & Main 120fps Loop ONCE
  useEffect(() => {
    const sim = new NeighborhoodSimulation({
      ambientPreview: true,
      aiTeams: { left: false, right: true },
      worldMode: worldModeRef.current,
      worldSeed: worldSeedRef.current,
      mirrorMode: mirrorModeRef.current,
      enabledMaps: enabledMapsRef.current,
    });
    const renderer = new GameRenderer();
    renderer.setAutoCam(autoCamRef.current);
    renderer.setReducedShake(reducedShakeRef.current);
    const particles = new ParticlePool(900, 48, 40, 24, 20);
    const audio = new SoundEngine();
    audio.setVolume(volumeRef.current);

    simRef.current = sim;
    rendererRef.current = renderer;
    particlesRef.current = particles;
    audioRef.current = audio;

    const net = new MultiplayerClient({
      onConnectionChange: (conn) => setOnlineConnected(conn),
      onWelcome: (id) => setOnlinePlayerId(id),
      onRoomState: (room) => {
        setOnlineRoom(room);
        setOnlineError(null);
        const me = room.players.find((p) => p.id === net.getPlayerId());
        if (me) {
          localTeamRef.current = me.team;
          setLocalTeam(me.team);
        }
      },
      onRoomError: (msg) => setOnlineError(msg),
      onMatchStarted: (snap) => {
        clearAiDraftTimer();
        activeSessionModeRef.current = 'standard';
        setActiveSessionMode('standard');
        activeGauntletStageRef.current = null;
        setActiveGauntletStage(null);
        seriesStateRef.current = null;
        setSeriesState(null);
        modeRef.current = 'online';
        setMode('online');
        setShowOnlineModal(false);
        setShowMapModal(false);
        setShowMatchSetup(false);
        setShowGauntletModal(false);
        setFrozenStats(null);
        pendingGameoverStatsRef.current = null;
        matchFinalizedRef.current = false;
        hitstopRef.current = 0;
        slowMoTimerRef.current = 0;
        lastTimerTickSecRef.current = null;
        cancelAllInputRef.current(false);
        particles.clear();
        renderer.clearScorchMarks();
        latestSnapRef.current = snap;
        renderer.resetCameraImmediate(snap);
        syncZoomDisplay(renderer.getCameraStatus().zoomMult, true);
        lastHudSigRef.current = hudSignature(snap.hud);
        setHud(snap.hud);
        const charges = extractAbilityCharges(snap);
        lastAbilityChargesRef.current = charges;
        setAbilityChargesLeft(charges);
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        syncBodyState('playing');
      },
      onWorldSnapshot: (snap, events) => {
        latestSnapRef.current = snap;
        if (events.length > 0) {
          processEvents(events, snap);
        }
        const sig = hudSignature(snap.hud);
        if (sig !== lastHudSigRef.current) {
          lastHudSigRef.current = sig;
          setHud(snap.hud);
        }
        const charges = extractAbilityCharges(snap);
        if (charges !== lastAbilityChargesRef.current) {
          lastAbilityChargesRef.current = charges;
          setAbilityChargesLeft(charges);
        }
        if (snap.hud.phase === 'gameover' && snap.hud.stats) {
          if (screenRef.current === 'paused') {
            // Paused online clients must never miss match completion!
            pendingGameoverStatsRef.current = null;
            finalizeMatchOverRef.current(snap.hud.stats);
          } else if (screenRef.current === 'playing') {
            pendingGameoverStatsRef.current = snap.hud.stats;
          }
        }
      },
      onRoomClosed: (reason) => {
        setOnlineRoom(null);
        if (modeRef.current === 'online' && screenRef.current !== 'title') {
          returnToTitleRef.current();
          setOnlineError(reason || 'Multiplayer room closed.');
          setShowOnlineModal(true);
        } else {
          setOnlineError(reason || 'Multiplayer room closed.');
        }
      },
    });
    netRef.current = net;

    // ResizeObserver + orientation/visualViewport listeners MUST initialize BEFORE URL-param / resetCameraImmediate
    // so mobile portrait viewports compute exact frame-0 camera framing without a 1280x720 flash!
    const canvas = canvasRef.current;
    const wrap = canvasWrapRef.current;
    let cachedCtx: CanvasRenderingContext2D | null = canvas?.getContext('2d', { alpha: false }) ?? null;
    let viewW = window.innerWidth;
    let viewH = window.innerHeight;
    let pausedFramePainted = false;
    let resizeTimerId: number | null = null;

    const updateCanvasSize = () => {
      if (!canvas || !wrap) return;
      const rect = wrap.getBoundingClientRect();
      canvasRectRef.current = canvas.getBoundingClientRect();
      viewW = Math.max(320, Math.round(rect.width || window.innerWidth));
      viewH = Math.max(240, Math.round(rect.height || window.innerHeight));
      // Keep phones razor-sharp @ 2x while capping HiDPI desktop backing store to <= 3 MP (3-5x less raster fill!)
      const pixelCapDpr = Math.sqrt(3_000_000 / Math.max(1, viewW * viewH));
      const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.max(1, pixelCapDpr));
      canvas.width = Math.round(viewW * dpr);
      canvas.height = Math.round(viewH * dpr);
      renderer.director.viewportW = viewW;
      renderer.director.viewportH = viewH;
      renderer.camera.viewportW = viewW;
      renderer.camera.viewportH = viewH;
      if (!cachedCtx) {
        cachedCtx = canvas.getContext('2d', { alpha: false });
      }
      if (cachedCtx) {
        cachedCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      // Force repaint so resizing/rotating while paused never leaves a blank canvas
      pausedFramePainted = false;
    };
    const refreshCanvasRectOnly = () => {
      if (canvas) {
        canvasRectRef.current = canvas.getBoundingClientRect();
      }
    };
    updateCanvasSize();
    const ro = new ResizeObserver(updateCanvasSize);
    if (wrap) ro.observe(wrap);
    const onOrientationOrResize = () => {
      updateCanvasSize();
      if (resizeTimerId !== null) window.clearTimeout(resizeTimerId);
      resizeTimerId = window.setTimeout(() => {
        resizeTimerId = null;
        updateCanvasSize();
      }, 120);
    };
    window.addEventListener('resize', onOrientationOrResize);
    window.addEventListener('scroll', refreshCanvasRectOnly, { passive: true });
    window.addEventListener('orientationchange', onOrientationOrResize);
    window.visualViewport?.addEventListener('resize', onOrientationOrResize);

    // Check URL query params (?autostart=1, ?world=templates|procedural|mixed, ?seed=SKY-4829, ?mirror=1, ?map=treehouse, ?rmap=galleon, ?room=CODE)
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    const mirrorParam = params.get('mirror');
    const worldParam = params.get('world');
    const seedParam = normalizeWorldSeed(params.get('seed'));
    const mapParam = params.get('map') as TemplateMapId | null;
    const rmapParam = params.get('rmap') as TemplateMapId | null;
    const validMapParam = mapParam && HOUSE_MAP_ORDER.includes(mapParam) ? mapParam : undefined;
    const validRmapParam = rmapParam && HOUSE_MAP_ORDER.includes(rmapParam) ? rmapParam : undefined;
    const dailySeedMatch = /^DAY-(\d{4}-\d{2}-\d{2})$/.exec(seedParam);
    const urlDailySpec = dailySeedMatch ? getDailyChallengeSpec(dailySeedMatch[1]) : null;

    if (urlDailySpec) {
      activeDailySpecRef.current = urlDailySpec;
      setActiveDailySpec(urlDailySpec);
      setDailyBest(loadDailyBest(urlDailySpec.dateKey));
    }

    if (worldParam === 'templates' || worldParam === 'procedural' || worldParam === 'mixed') {
      worldModeRef.current = worldParam;
      setWorldMode(worldParam);
    } else if (urlDailySpec) {
      worldModeRef.current = 'templates';
      setWorldMode('templates');
    } else if (seedParam) {
      worldModeRef.current = 'procedural';
      setWorldMode('procedural');
    } else if (validMapParam || validRmapParam) {
      worldModeRef.current = 'templates';
      setWorldMode('templates');
    }

    if (seedParam) {
      worldSeedRef.current = seedParam;
      setWorldSeed(seedParam);
      setPreviewSeed(seedParam);
    }

    if (mirrorParam === '1' || mirrorParam === 'true') {
      mirrorModeRef.current = true;
      setMirrorMode(true);
    }

    if (params.get('autostart') === '1') {
      if (urlDailySpec) {
        startLocalMatch('solo_ai', {
          sessionMode: 'daily',
          dailySpec: urlDailySpec,
          worldMode: 'templates',
          worldSeed: urlDailySpec.worldSeed,
          mirrorMode: false,
          leftMapOverride: urlDailySpec.leftMapId,
          rightMapOverride: urlDailySpec.rightMapId,
          landscapeFeatureOverride: urlDailySpec.landscapeFeature,
          rulesOverride: urlDailySpec.rules,
          aiPersonalityOverride: urlDailySpec.aiPersonality,
          mutatorsOverride: urlDailySpec.rules.mutators ?? [urlDailySpec.mutator],
        });
      } else {
        startLocalMatch('solo_ai', {
          worldMode: worldModeRef.current,
          worldSeed: worldSeedRef.current,
          mirrorMode: mirrorModeRef.current,
          enabledMaps: enabledMapsRef.current,
          leftMapOverride: validMapParam,
          rightMapOverride: validRmapParam ?? (validMapParam && mirrorModeRef.current ? validMapParam : undefined),
        });
      }
    } else if (roomParam && roomParam.trim().length > 0) {
      document.body.dataset.state = 'title';
      setInitialJoinCode(roomParam.trim().toUpperCase().slice(0, 4));
      setShowOnlineModal(true);
      net.connect().catch(() => {});
    } else {
      if (urlDailySpec) {
        sim.resetWorld({
          ambientPreview: true,
          aiTeams: { left: false, right: true },
          worldMode: 'templates',
          worldSeed: urlDailySpec.worldSeed,
          mirrorMode: false,
          leftMapOverride: urlDailySpec.leftMapId,
          rightMapOverride: urlDailySpec.rightMapId,
          landscapeFeatureOverride: urlDailySpec.landscapeFeature,
        });
      } else if (worldParam || seedParam || validMapParam || validRmapParam || mirrorParam) {
        sim.resetWorld({
          ambientPreview: true,
          aiTeams: { left: false, right: true },
          worldMode: worldModeRef.current,
          worldSeed: worldSeedRef.current,
          mirrorMode: mirrorModeRef.current,
          enabledMaps: enabledMapsRef.current,
          leftMapOverride: validMapParam,
          rightMapOverride: validRmapParam ?? (validMapParam && mirrorModeRef.current ? validMapParam : undefined),
        });
      }
      const bootSnap = sim.getSnapshot(1);
      latestSnapRef.current = bootSnap;
      renderer.resetCameraImmediate(bootSnap);
      document.body.dataset.state = 'title';
    }

    // Master 120fps-native fixed-timestep simulation + interpolated Canvas2D render loop
    let rafId = 0;
    let lastTimeMs = performance.now();
    let accumulator = 0;

    const frame = (nowMs: number) => {
      rafId = window.requestAnimationFrame(frame);
      const rawDt = Math.min(0.05, Math.max(0.0001, (nowMs - lastTimeMs) / 1000));
      lastTimeMs = nowMs;

      const isPaused = screenRef.current === 'paused';
      const isTitleModalIdle =
        screenRef.current === 'title' && modalOverlayOpenRef.current && !previewDirtyRef.current;
      if (previewDirtyRef.current) {
        pausedFramePainted = false;
      }
      if (!isPaused && !isTitleModalIdle) {
        pausedFramePainted = false;
      } else if (pausedFramePainted) {
        return;
      }
      previewDirtyRef.current = false;
      const isOnline = modeRef.current === 'online';
      const isTitle = screenRef.current === 'title';

      // Real-time FX, hitstop & smooth bullet-time micro-dilation tick (local-only time dilation!)
      let timeScale = 1.0;
      let fxDt = 0;
      if (!isPaused) {
        if (!isOnline) {
          if (hitstopRef.current > 0) {
            hitstopRef.current = Math.max(0, hitstopRef.current - rawDt);
          } else if (slowMoTimerRef.current > 0) {
            slowMoTimerRef.current = Math.max(0, slowMoTimerRef.current - rawDt);
            // Silky cubic ease from 0.42x slow-mo back to 1.0x full speed!
            const t = 1 - Math.min(1, slowMoTimerRef.current / 0.28);
            timeScale = 0.42 + 0.58 * t * t;
          }
          fxDt = rawDt * (hitstopRef.current > 0 ? 0.35 : timeScale);
        } else {
          fxDt = rawDt;
        }
        worldAnimSecRef.current += fxDt;
        particles.update(fxDt);
      }

      let snap: WorldSnapshot | null = null;

      if (isOnline && !isTitle) {
        const baseSnap = net.getInterpolatedSnapshot(nowMs, null);
        if (baseSnap) {
          const liveAim = stepFrameInputRef.current(baseSnap, rawDt);
          snap = liveAim ? { ...baseSnap, aim: liveAim } : baseSnap;
          latestSnapRef.current = snap;
        }
      } else {
        // Once Title Screen preview houses finish settling (tick > 180), pause Matter physics
        // while keeping 60-120fps ambient sky, birds, clouds & camera panning silky smooth!
        const prevTitleSnap = latestSnapRef.current;
        const titlePreviewSettled =
          isTitle &&
          prevTitleSnap !== null &&
          prevTitleSnap.tick > 180 &&
          prevTitleSnap.projectiles.length === 0 &&
          prevTitleSnap.shockwaves.length === 0;

        if (titlePreviewSettled) {
          accumulator = 0;
          snap = prevTitleSnap;
        } else {
          let pendingEvents: SimEvent[] = [];
          if (!isPaused && hitstopRef.current <= 0) {
            accumulator += rawDt * timeScale;
            let steps = 0;
            // Cap catch-up to 4 fixed steps per rAF and clamp accumulator smoothly to avoid spiral-of-death lag
            while (accumulator >= FIXED_DT && steps < 4) {
              sim.stepFixed();
              accumulator -= FIXED_DT;
              steps++;
            }
            if (accumulator > FIXED_DT * 3) {
              accumulator = FIXED_DT * 3;
            }
            pendingEvents = sim.drainEvents();
          }

          const alpha = Math.max(0, Math.min(1, accumulator / FIXED_DT));
          snap = sim.getSnapshot(alpha);
          latestSnapRef.current = snap;

          // Process events AFTER grabbing fresh post-step snapshot so final-KO detection sees updated alive counts!
          if (pendingEvents.length > 0) {
            processEvents(pendingEvents, snap);
          }

          if (!isTitle) {
            const liveAim = stepFrameInputRef.current(snap, rawDt);
            if (liveAim) {
              snap = { ...snap, aim: liveAim };
              latestSnapRef.current = snap;
            }

            const sig = hudSignature(snap.hud);
            if (sig !== lastHudSigRef.current) {
              lastHudSigRef.current = sig;
              setHud(snap.hud);
            }
            const charges = extractAbilityCharges(snap);
            if (charges !== lastAbilityChargesRef.current) {
              lastAbilityChargesRef.current = charges;
              setAbilityChargesLeft(charges);
            }
            if (snap.hud.phase === 'gameover' && snap.hud.stats && screenRef.current === 'playing') {
              pendingGameoverStatsRef.current = snap.hud.stats;
            }
          }
        }
      }

      if (snap && canvas) {
        if (!isPaused && !isTitle) {
          if (snap.projectiles.length > 0) {
            particles.emitProjectileTrails(snap.projectiles, fxDt);
          }

          // Subtle wind ambience (resynced periodically so async AudioContext unlock picks up wind automatically)
          // & final-5-second timer urgency ticks
          if (screenRef.current === 'playing') {
            if (snap.hud.wind !== lastWindAmbienceRef.current || nowMs - lastWindSyncMsRef.current >= 500) {
              lastWindAmbienceRef.current = snap.hud.wind;
              lastWindSyncMsRef.current = nowMs;
              audio.setWindAmbience(snap.hud.wind);
            }
            if (snap.hud.phase === 'aiming' && snap.hud.turnTimer > 0 && snap.hud.turnTimer <= 5) {
              const sec = Math.ceil(snap.hud.turnTimer);
              if (sec !== lastTimerTickSecRef.current) {
                lastTimerTickSecRef.current = sec;
                audio.playTimerTick(sec);
              }
            } else {
              lastTimerTickSecRef.current = null;
            }
          }
        }

        if (!cachedCtx) {
          cachedCtx = canvas.getContext('2d', { alpha: false });
        }
        if (cachedCtx) {
          const animSec = worldAnimSecRef.current;
          renderer.updateCamera(rawDt, viewW, viewH, snap, isTitle, animSec, fxDt);
          renderer.render(cachedCtx, viewW, viewH, snap, particles, animSec, isTitle);

          // Keep HUD zoom readout smoothly in sync (throttled <= 4Hz during easing/breathing so <App> never churns)
          if (screenRef.current === 'playing') {
            syncZoomDisplay(renderer.getCameraStatus().zoomMult, false);
          }

          // Defer GameOverModal until dramatic Final-KO close-up slow-mo finishes playing out
          if (
            pendingGameoverStatsRef.current &&
            screenRef.current === 'playing' &&
            renderer.director.finalKoTimer <= 0
          ) {
            const finalStats = pendingGameoverStatsRef.current;
            pendingGameoverStatsRef.current = null;
            finalizeMatchOverRef.current(finalStats);
          }

          if (isPaused || (isTitle && modalOverlayOpenRef.current)) {
            pausedFramePainted = true;
          }
        }
      }
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      clearAiDraftTimer();
      window.cancelAnimationFrame(rafId);
      if (resizeTimerId !== null) window.clearTimeout(resizeTimerId);
      ro.disconnect();
      window.removeEventListener('resize', onOrientationOrResize);
      window.removeEventListener('scroll', refreshCanvasRectOnly);
      window.removeEventListener('orientationchange', onOrientationOrResize);
      window.visualViewport?.removeEventListener('resize', onOrientationOrResize);
      audio.setWindAmbience(0);
      audio.dispose();
      sim.destroy();
      net.disconnect();
    };
  }, [clearAiDraftTimer, processEvents, startLocalMatch, syncBodyState, syncZoomDisplay]);

  const isOnlineHost = Boolean(onlineRoom && onlinePlayerId && onlineRoom.hostId === onlinePlayerId);
  const canControlTeamNow = Boolean(
    hud &&
      screen === 'playing' &&
      (mode === 'local_pvp' ||
        (mode === 'solo_ai' && hud.activeTeam === 'left') ||
        (mode === 'online' && localTeam === hud.activeTeam))
  );
  const canControlPhonePad = Boolean(canControlTeamNow && hud?.phase === 'aiming');
  const canTriggerPhoneAbility = Boolean(canControlTeamNow && hud?.canTriggerAbility);

  const gauntletTotals = getTotalGauntletStars(gauntletProgress);

  const seriesLabel: string | null =
    activeSessionMode === 'gauntlet' && activeGauntletStage
      ? `Gauntlet ${activeGauntletStage.stageNumber}/${GAUNTLET_STAGES.length}`
      : activeSessionMode === 'daily'
        ? `Daily · ${activeDailySpec.dateKey}`
        : seriesState?.active
          ? `Bo3 R${seriesState.round} · ${seriesState.leftWins}–${seriesState.rightWins}`
          : null;

  const gauntletResult: GauntletResultSummary | null = (() => {
    if (activeSessionMode !== 'gauntlet' || !activeGauntletStage) return null;
    const idx = GAUNTLET_STAGES.findIndex((s) => s.id === activeGauntletStage.id);
    const nextStage = idx >= 0 && idx + 1 < GAUNTLET_STAGES.length ? GAUNTLET_STAGES[idx + 1] : null;
    return {
      stageTitle: activeGauntletStage.title,
      starsEarned: lastGauntletStars,
      hasNextStage: Boolean(nextStage),
      onNextStage: nextStage ? () => handleSelectGauntletStage(nextStage) : undefined,
    };
  })();

  const dailyResult: DailyResultSummary | null =
    activeSessionMode === 'daily'
      ? {
          dateKey: activeDailySpec.dateKey,
          bestTurns: dailyBest.bestTurns,
          streak: dailyBest.streak,
          onShareSeed: () => {
            const shareUrl = `${window.location.origin}${window.location.pathname}?seed=${activeDailySpec.worldSeed}`;
            navigator.clipboard?.writeText(shareUrl).catch(() => {});
          },
        }
      : null;

  const seriesResult: SeriesResultSummary | null =
    seriesState?.active && mode !== 'online'
      ? {
          round: seriesState.round,
          leftWins: seriesState.leftWins,
          rightWins: seriesState.rightWins,
          isSeriesOver: seriesState.leftWins >= 2 || seriesState.rightWins >= 2,
          onNextRound: handleOpenMutatorDraft,
        }
      : null;

  const cursorClass =
    canvasCursor === 'grabbing'
      ? 'cursor-grabbing'
      : canvasCursor === 'grab'
        ? 'cursor-grab'
        : canvasCursor === 'pointer'
          ? 'cursor-pointer'
          : canvasCursor === 'crosshair'
            ? 'cursor-crosshair'
            : 'cursor-default';

  return (
    <main className="fixed inset-0 w-screen h-[100dvh] overflow-hidden bg-[#5db7f2]">
      {/* Isolated Canvas Mount — true edge-to-edge full screen under iPhone notch/Dynamic Island */}
      <div ref={canvasWrapRef} className="fixed inset-0 z-0 w-full h-full">
        <canvas
          ref={canvasRef}
          data-testid="game-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onPointerLeave={handlePointerLeave}
          onContextMenu={(e) => e.preventDefault()}
          className={`block w-full h-full touch-none ${cursorClass}`}
        />
      </div>

      {/* Title Screen Overlay */}
      {screen === 'title' && (
        <TitleOverlay
          worldMode={worldMode}
          worldSeed={worldSeed}
          mirrorMode={mirrorMode}
          enabledMapCount={enabledMaps.length}
          rulesSummary={formatRulesSummary(matchRules)}
          gauntletStars={gauntletTotals.earned}
          gauntletMaxStars={gauntletTotals.max}
          dailyLabel={activeDailySpec.dateKey}
          dailyStreak={dailyBest.streak}
          onToggleMirrorMode={() => handleToggleMirrorMode()}
          onOpenMaps={() => {
            audioRef.current?.unlock();
            audioRef.current?.playUiClick();
            setShowMapModal(true);
          }}
          onOpenMatchSetup={() => {
            audioRef.current?.unlock();
            audioRef.current?.playUiClick();
            setShowMatchSetup(true);
          }}
          onOpenGauntlet={() => {
            audioRef.current?.unlock();
            audioRef.current?.playUiClick();
            setGauntletProgress(loadGauntletProgress());
            setShowGauntletModal(true);
          }}
          onStartDaily={() => handleStartDaily(activeDailySpec.dateKey)}
          onRollSeed={handleRandomizeSeed}
          onQuickMatch={() => startLocalMatch('solo_ai')}
          onPassAndPlay={() => startLocalMatch('local_pvp')}
          onOpenOnline={handleOpenOnline}
        />
      )}

      {/* Neighborhood Street Gauntlet Campaign Modal */}
      {showGauntletModal && (
        <GauntletModal
          stages={GAUNTLET_STAGES}
          progress={gauntletProgress}
          onSelectStage={handleSelectGauntletStage}
          onClose={() => {
            audioRef.current?.playUiClick();
            setShowGauntletModal(false);
          }}
        />
      )}

      {/* Match Lobby & Rules Modal */}
      {showMatchSetup && (
        <MatchSetupModal
          rules={matchRules}
          worldMode={worldMode}
          mirrorMode={mirrorMode}
          enabledMaps={enabledMaps}
          onChangeRules={handleChangeMatchRules}
          onApplyMapPreset={handleApplyMapPreset}
          onStartSolo={() => startLocalMatch('solo_ai')}
          onStartLocalPvp={() => startLocalMatch('local_pvp')}
          onClose={() => {
            audioRef.current?.playUiClick();
            setShowMatchSetup(false);
          }}
        />
      )}

      {/* Worlds, Templates & Seeds Modal */}
      {showMapModal && (
        <MapRosterModal
          worldMode={worldMode}
          worldSeed={worldSeed}
          previewSeed={previewSeed}
          mirrorMode={mirrorMode}
          enabledMaps={enabledMaps}
          onChangeWorldMode={handleChangeWorldMode}
          onChangeWorldSeed={handleChangeWorldSeed}
          onRandomizeSeed={handleRandomizeSeed}
          onToggleMirrorMode={(next) => handleToggleMirrorMode(next)}
          onToggleMap={handleToggleMapInRoster}
          onEnableAll={handleEnableAllMaps}
          onPreviewMap={handlePreviewMap}
          onPreviewProcedural={handlePreviewProcedural}
          onClose={() => {
            audioRef.current?.playUiClick();
            setShowMapModal(false);
          }}
        />
      )}

      {/* Playing HUD */}
      {screen !== 'title' && hud && (
        <GameHud
          hud={hud}
          mode={mode}
          localTeam={localTeam}
          roomCode={mode === 'online' ? onlineRoom?.code ?? null : null}
          seriesLabel={seriesLabel}
          muted={muted}
          zoomMult={zoomMult}
          panMode={panMode}
          abilityChargesLeft={abilityChargesLeft}
          autoCamEnabled={autoCamEnabled}
          phoneControllerOpen={phoneControllerOpen}
          showOnboardingHint={showOnboardingHint}
          onDismissOnboarding={handleDismissOnboarding}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          onToggleZoom={handleToggleZoom}
          onTogglePanMode={handleTogglePanMode}
          onFocusPreset={handleFocusPreset}
          onSelectNeighbor={handleSelectNeighbor}
          onToggleSuperWeapon={handleToggleSuperWeapon}
          onSelectWeapon={handleSelectWeapon}
          onRoomHop={handleRoomHop}
          onBrace={handleBrace}
          onTogglePhoneController={handleTogglePhoneController}
          onTriggerAbility={handleHudTriggerAbility}
          onToggleMute={handleToggleMute}
          onPause={handlePauseToggle}
          onRestart={handleRestart}
        />
      )}

      {/* Optional Mobile Smartphone Slingshot Controller Overlay */}
      {screen === 'playing' && hud && phoneControllerOpen && (
        <PhoneControllerOverlay
          hud={hud}
          canControl={canControlPhonePad}
          canTriggerAbility={canTriggerPhoneAbility}
          localTeam={localTeam}
          abilityChargesLeft={abilityChargesLeft}
          onAimChange={handlePhoneAimChange}
          onFireShot={handlePhoneFireShot}
          onTriggerAbility={() => handleTriggerAbility()}
          onSelectNeighbor={handleSelectNeighbor}
          onExitController={() => {
            audioRef.current?.playUiClick();
            setPhoneControllerOpen(false);
          }}
        />
      )}

      {/* Online Multiplayer Lobby Modal */}
      {showOnlineModal && (
        <OnlineLobbyModal
          room={onlineRoom}
          playerId={onlinePlayerId}
          connected={onlineConnected}
          error={onlineError}
          initialJoinCode={initialJoinCode}
          onCreateRoom={(n) =>
            netRef.current?.createRoom(
              n,
              mirrorModeRef.current,
              enabledMapsRef.current,
              worldModeRef.current,
              worldSeedRef.current,
              matchRulesRef.current
            )
          }
          onJoinRoom={(c, n) => netRef.current?.joinRoom(c, n)}
          onSwitchTeam={(t) => netRef.current?.switchTeam(t)}
          onToggleBots={(b) => netRef.current?.toggleBots(b)}
          onUpdateMapSettings={(mm, em, wm, ws) =>
            netRef.current?.updateMapSettings(mm, em, wm, ws, matchRulesRef.current)
          }
          onStartMatch={() => netRef.current?.startMatch()}
          onLeaveRoom={() => {
            netRef.current?.leaveRoom();
            setOnlineRoom(null);
          }}
          onRetryConnect={handleOpenOnline}
          onClose={() => {
            audioRef.current?.playUiClick();
            setShowOnlineModal(false);
          }}
        />
      )}

      {/* Pause Modal */}
      {screen === 'paused' && (
        <PauseModal
          mode={mode}
          volume={volume}
          autoCamEnabled={autoCamEnabled}
          reducedShake={reducedShake}
          onVolumeChange={handleVolumeChange}
          onToggleAutoCam={handleToggleAutoCam}
          onToggleReducedShake={handleToggleReducedShake}
          onResume={() => {
            audioRef.current?.playUiClick();
            syncBodyState('playing');
          }}
          onRestart={handleRestart}
          onBackToTitle={returnToTitle}
        />
      )}

      {/* Victory / Game Over Modal */}
      {screen === 'gameover' && frozenStats && !seriesState?.pendingDraftTeam && (
        <GameOverModal
          stats={frozenStats}
          mode={mode}
          localTeam={localTeam}
          isOnlineHost={isOnlineHost}
          gauntletResult={gauntletResult}
          dailyResult={dailyResult}
          seriesResult={seriesResult}
          onPlayAgain={handleRestart}
          onOpenMatchSetup={
            mode === 'online'
              ? undefined
              : () => {
                  audioRef.current?.playUiClick();
                  setShowMatchSetup(true);
                }
          }
          onBackToTitle={returnToTitle}
        />
      )}

      {/* Best-of-3 Street Mutator Draft Modal */}
      {seriesState?.active && seriesState.pendingDraftTeam && seriesState.draftChoices.length > 0 && (
        <MutatorDraftModal
          draftingTeam={seriesState.pendingDraftTeam}
          round={seriesState.round + 1}
          leftWins={seriesState.leftWins}
          rightWins={seriesState.rightWins}
          choices={seriesState.draftChoices.map((id) => STREET_MUTATORS[id])}
          activeMutators={seriesState.activeMutators.map((id) => STREET_MUTATORS[id])}
          onPickMutator={handlePickMutator}
        />
      )}
    </main>
  );
}
