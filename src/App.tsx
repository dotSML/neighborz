import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { MapRosterModal } from './components/MapRosterModal';
import { OnlineLobbyModal } from './components/OnlineLobbyModal';
import { GameOverModal, PauseModal } from './components/StatusModals';
import { TitleOverlay } from './components/TitleOverlay';
import { SoundEngine } from './game/audio';
import {
  FIXED_DT,
  MAX_PULL_DISTANCE,
  MIN_PULL_DISTANCE,
} from './game/constants';
import { HOUSE_MAP_ORDER } from './game/houseBlueprints';
import { MultiplayerClient } from './game/network';
import { ParticlePool } from './game/particles';
import { generateRandomSeed, normalizeWorldSeed } from './game/proceduralWorld';
import { GameRenderer } from './game/renderer';
import { sanitizeEnabledMaps, sanitizeWorldMode } from './game/rules';
import { NeighborhoodSimulation } from './game/simulation';
import type {
  AimPreview,
  AppScreen,
  GameMode,
  HouseMapId,
  HudSnapshot,
  MatchStats,
  RoomState,
  SimEvent,
  TeamId,
  TemplateMapId,
  Vec2,
  WeaponId,
  WorldMode,
  WorldSnapshot,
} from './game/types';

const STORAGE_KEY_MAP_SETTINGS = 'neighbourhood_map_settings_v5';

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
    h.mirrorMode ? 1 : 0,
    h.canTriggerAbility ? 1 : 0,
    h.activeProjectileWeapon ?? '',
    h.bannerText ?? '',
    h.activeAnomaly ? `${h.activeAnomaly.kind}:${h.activeAnomaly.turnsLeft}` : '',
    h.pendingSuperWeapon?.left ?? '',
    h.pendingSuperWeapon?.right ?? '',
    h.leftNeighbors.map((n) => `${n.hp}:${n.shieldHp ?? 0}:${n.alive ? 1 : 0}`).join(','),
    h.rightNeighbors.map((n) => `${n.hp}:${n.shieldHp ?? 0}:${n.alive ? 1 : 0}`).join(','),
    Object.values(h.ammo[h.activeTeam]).join(','),
    h.stats ? h.stats.winner : '',
  ].join('|');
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
  const lastHudSigRef = useRef('');
  const lastStretchSoundRef = useRef(0);
  const lastAimEmitRef = useRef(0);

  // Pointer drag state for tactile slingshot aiming
  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startWorld: Vec2;
    pull: Vec2;
    origin: Vec2;
    team: TeamId;
    shooterId: string;
    weapon: WeaponId;
  }>({
    active: false,
    pointerId: null,
    startWorld: { x: 0, y: 0 },
    pull: { x: 0, y: 0 },
    origin: { x: 0, y: 0 },
    team: 'left',
    shooterId: '',
    weapon: 'cow',
  });

  // Pointer drag state for camera panning (right-drag, middle-drag, Shift-drag, or Pan Hand mode)
  const panDragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    lastX: number;
    lastY: number;
  }>({
    active: false,
    pointerId: null,
    lastX: 0,
    lastY: 0,
  });

  // Active touch pointers for two-finger pinch-to-zoom & pan
  const activeTouchesRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ active: boolean; prevDist: number; prevMidX: number; prevMidY: number }>({
    active: false,
    prevDist: 0,
    prevMidX: 0,
    prevMidY: 0,
  });

  // Keyboard aim state (for desktop keyboard-only aiming)
  const kbAimRef = useRef<{ active: boolean; angleDeg: number; power: number }>({
    active: false,
    angleDeg: 42,
    power: 0.72,
  });
  const keysHeldRef = useRef<Set<string>>(new Set());

  // React UI state (updated strictly on discrete events)
  const [screen, setScreen] = useState<AppScreen>('title');
  const [mode, setMode] = useState<GameMode>('solo_ai');
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [frozenStats, setFrozenStats] = useState<MatchStats | null>(null);
  const [muted, setMuted] = useState(false);
  const [zoomMult, setZoomMult] = useState(1);
  const [panMode, setPanMode] = useState(false);
  const panModeRef = useRef(false);
  const lastZoomDisplayRef = useRef(1);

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

  // Online Room UI state
  const [showOnlineModal, setShowOnlineModal] = useState(false);
  const modalOverlayOpenRef = useRef(false);
  const previewDirtyRef = useRef(false);
  modalOverlayOpenRef.current = showMapModal || showOnlineModal;
  const [onlineConnected, setOnlineConnected] = useState(false);
  const [onlinePlayerId, setOnlinePlayerId] = useState<string | null>(null);
  const [onlineRoom, setOnlineRoom] = useState<RoomState | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [initialJoinCode, setInitialJoinCode] = useState('');

  const syncBodyState = useCallback((next: AppScreen) => {
    screenRef.current = next;
    document.body.dataset.state = next;
    setScreen(next);
  }, []);

  const syncZoomDisplay = useCallback((rawMult: number) => {
    const rounded = rawMult <= 1.03 ? 1 : Math.round(rawMult * 10) / 10;
    if (rounded !== lastZoomDisplayRef.current) {
      lastZoomDisplayRef.current = rounded;
      setZoomMult(rounded);
    }
    if (rounded <= 1 && panModeRef.current) {
      panModeRef.current = false;
      setPanMode(false);
    }
  }, []);

  const getCurrentSnapshot = useCallback((): WorldSnapshot | null => {
    if (modeRef.current === 'online') {
      return netRef.current?.getInterpolatedSnapshot(performance.now(), null) ?? null;
    }
    return simRef.current?.getSnapshot(1) ?? null;
  }, []);

  const handleZoomIn = useCallback(() => {
    const renderer = rendererRef.current;
    if (!renderer || screenRef.current !== 'playing') return;
    const next = renderer.zoomByStep(1, getCurrentSnapshot());
    syncZoomDisplay(next);
  }, [getCurrentSnapshot, syncZoomDisplay]);

  const handleZoomOut = useCallback(() => {
    const renderer = rendererRef.current;
    if (!renderer || screenRef.current !== 'playing') return;
    const next = renderer.zoomByStep(-1, getCurrentSnapshot());
    syncZoomDisplay(next);
  }, [getCurrentSnapshot, syncZoomDisplay]);

  const handleResetZoom = useCallback(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    renderer.resetUserCamera();
    syncZoomDisplay(1);
  }, [syncZoomDisplay]);

  const handleToggleZoom = useCallback(() => {
    const renderer = rendererRef.current;
    if (!renderer || screenRef.current !== 'playing') return;
    if (renderer.getUserZoomMult() > 1.03) {
      renderer.resetUserCamera();
      syncZoomDisplay(1);
    } else {
      const next = renderer.focusPreset('shooter', getCurrentSnapshot(), 2.1);
      syncZoomDisplay(next);
    }
  }, [getCurrentSnapshot, syncZoomDisplay]);

  const handleTogglePanMode = useCallback(() => {
    const renderer = rendererRef.current;
    if (!renderer || screenRef.current !== 'playing') return;
    if (!panModeRef.current && renderer.getUserZoomMult() <= 1.03) {
      const next = renderer.focusPreset('shooter', getCurrentSnapshot(), 1.85);
      syncZoomDisplay(next);
    }
    const nextPan = !panModeRef.current;
    panModeRef.current = nextPan;
    setPanMode(nextPan);
  }, [getCurrentSnapshot, syncZoomDisplay]);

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

  const processEvents = useCallback((events: SimEvent[]) => {
    const particles = particlesRef.current;
    const renderer = rendererRef.current;
    const audio = audioRef.current;
    if (!particles || !renderer || !audio) return;

    for (const evt of events) {
      particles.emitFromEvent(evt);
      audio.playEvent(evt);

      if (evt.type === 'explosion' || evt.type === 'donkey_smash') {
        const power = evt.intensity ?? 1;
        renderer.addTrauma(Math.min(0.92, 0.45 * power));
        renderer.addScorchMark(evt.x, evt.y, evt.radius ?? 120);
        hitstopRef.current = Math.max(hitstopRef.current, evt.type === 'donkey_smash' ? 0.042 : 0.036);
        if (power >= 1.15 || evt.weapon === 'holy' || evt.weapon === 'donkey' || evt.weapon === 'babzooka') {
          slowMoTimerRef.current = Math.max(slowMoTimerRef.current, 0.24);
        }
      } else if (evt.type === 'ko') {
        renderer.addTrauma(0.45);
        hitstopRef.current = Math.max(hitstopRef.current, 0.045);
        slowMoTimerRef.current = Math.max(slowMoTimerRef.current, 0.28);
      } else if (evt.type === 'beam_snap' || evt.type === 'structural_creak') {
        renderer.addTrauma(0.22);
        hitstopRef.current = Math.max(hitstopRef.current, 0.014);
      } else if (evt.type === 'glass_cleave' || evt.type === 'shatter' || evt.type === 'brick_break') {
        renderer.addTrauma(0.18);
      } else if (evt.type === 'donkey_call' || evt.type === 'sniper_fire') {
        renderer.addTrauma(0.24);
      } else if (evt.type === 'boulder_crush' || evt.type === 'sniper_pierce') {
        renderer.addTrauma(0.2);
      } else if (evt.type === 'mystery_box_pickup' || evt.type === 'balloon_pop' || evt.type === 'wmd_unlock') {
        renderer.addTrauma(0.2);
      } else if (evt.type === 'portal_warp' || evt.type === 'bumper_bounce' || evt.type === 'crystal_zap') {
        renderer.addTrauma(0.22);
        hitstopRef.current = Math.max(hitstopRef.current, 0.016);
      } else if (evt.type === 'bell_gong' || evt.type === 'quake_rumble') {
        renderer.addTrauma(0.42);
        hitstopRef.current = Math.max(hitstopRef.current, 0.025);
      } else if (evt.type === 'boiler_launch' || evt.type === 'firework_stash_burst' || evt.type === 'meteor_call') {
        renderer.addTrauma(0.28);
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
        previewDirtyRef.current = true;
      }
    },
    []
  );

  const handleChangeWorldMode = useCallback(
    (nextMode: WorldMode) => {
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
    const fresh = generateRandomSeed();
    setPreviewSeed(fresh);
    const nextMode: WorldMode = worldModeRef.current === 'templates' ? 'procedural' : worldModeRef.current;
    applyMapSettings(nextMode, fresh, mirrorModeRef.current, enabledMapsRef.current);
  }, [applyMapSettings]);

  const handleToggleMirrorMode = useCallback(
    (next?: boolean) => {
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
      const next = exists ? current.filter((id) => id !== mapId) : [...current, mapId];
      applyMapSettings(worldModeRef.current, worldSeedRef.current, mirrorModeRef.current, next);
    },
    [applyMapSettings]
  );

  const handleEnableAllMaps = useCallback(() => {
    applyMapSettings(worldModeRef.current, worldSeedRef.current, mirrorModeRef.current, [...HOUSE_MAP_ORDER]);
  }, [applyMapSettings]);

  const handlePreviewMap = useCallback((mapId: TemplateMapId) => {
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
      previewDirtyRef.current = true;
    }
  }, []);

  const handlePreviewProcedural = useCallback((seed: string) => {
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
      previewDirtyRef.current = true;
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
      }
    ) => {
      modeRef.current = nextMode;
      localTeamRef.current = nextMode === 'solo_ai' ? 'left' : null;
      setMode(nextMode);
      setShowOnlineModal(false);
      setShowMapModal(false);
      setFrozenStats(null);
      dragRef.current.active = false;
      panDragRef.current.active = false;
      pinchRef.current.active = false;
      activeTouchesRef.current.clear();
      kbAimRef.current.active = false;
      keysHeldRef.current.clear();

      particlesRef.current?.clear();
      rendererRef.current?.clearScorchMarks();
      rendererRef.current?.resetUserCamera();
      syncZoomDisplay(1);
      simRef.current?.resetWorld({
        ambientPreview: false,
        aiTeams: nextMode === 'solo_ai' ? { left: false, right: true } : { left: false, right: false },
        worldMode: overrideOpts?.worldMode ?? worldModeRef.current,
        worldSeed: overrideOpts?.worldSeed ?? worldSeedRef.current,
        mirrorMode: overrideOpts?.mirrorMode ?? mirrorModeRef.current,
        enabledMaps: overrideOpts?.enabledMaps ?? enabledMapsRef.current,
        leftMapOverride: overrideOpts?.leftMapOverride,
        rightMapOverride: overrideOpts?.rightMapOverride,
      });

      const snap = simRef.current?.getSnapshot(1);
      if (snap) {
        lastHudSigRef.current = hudSignature(snap.hud);
        setHud(snap.hud);
      }
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      syncBodyState('playing');
    },
    [syncBodyState]
  );

  const returnToTitle = useCallback(() => {
    if (modeRef.current === 'online') {
      netRef.current?.leaveRoom();
      setOnlineRoom(null);
    }
    dragRef.current.active = false;
    panDragRef.current.active = false;
    pinchRef.current.active = false;
    activeTouchesRef.current.clear();
    kbAimRef.current.active = false;
    keysHeldRef.current.clear();
    setFrozenStats(null);
    particlesRef.current?.clear();
    rendererRef.current?.clearScorchMarks();
    rendererRef.current?.resetUserCamera();
    syncZoomDisplay(1);
    modeRef.current = 'solo_ai';
    setMode('solo_ai');
    simRef.current?.resetWorld({
      ambientPreview: true,
      aiTeams: { left: false, right: true },
      worldMode: worldModeRef.current,
      worldSeed: worldSeedRef.current,
      mirrorMode: mirrorModeRef.current,
      enabledMaps: enabledMapsRef.current,
    });
    syncBodyState('title');
  }, [syncBodyState]);

  const handleOpenOnline = useCallback(() => {
    setOnlineError(null);
    setShowOnlineModal(true);
    netRef.current?.connect().catch((err: Error) => {
      setOnlineError(err.message || 'Unable to connect to multiplayer server.');
    });
  }, []);

  const handleTriggerAbility = useCallback(() => {
    if (modeRef.current === 'online') {
      netRef.current?.triggerAbility();
      return;
    }
    const sim = simRef.current;
    if (!sim) return;
    const snap = sim.getSnapshot(1);
    sim.triggerActiveAbility(snap.hud.activeTeam);
  }, []);

  const handleToggleMute = useCallback(() => {
    const next = audioRef.current?.toggleMute() ?? false;
    setMuted(next);
  }, []);

  const handlePauseToggle = useCallback(() => {
    if (screenRef.current === 'playing') {
      dragRef.current.active = false;
      kbAimRef.current.active = false;
      keysHeldRef.current.clear();
      syncBodyState('paused');
    } else if (screenRef.current === 'paused') {
      syncBodyState('playing');
    }
  }, [syncBodyState]);

  const handleRestart = useCallback(() => {
    if (modeRef.current === 'online') {
      netRef.current?.rematch();
      return;
    }
    startLocalMatch(modeRef.current === 'local_pvp' ? 'local_pvp' : 'solo_ai');
  }, [startLocalMatch]);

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
    const particles = new ParticlePool(480, 24, 28);
    const audio = new SoundEngine();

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
        }
      },
      onRoomError: (msg) => setOnlineError(msg),
      onMatchStarted: (snap) => {
        modeRef.current = 'online';
        setMode('online');
        setShowOnlineModal(false);
        setFrozenStats(null);
        dragRef.current.active = false;
        panDragRef.current.active = false;
        pinchRef.current.active = false;
        activeTouchesRef.current.clear();
        kbAimRef.current.active = false;
        particles.clear();
        renderer.clearScorchMarks();
        renderer.resetUserCamera();
        syncZoomDisplay(1);
        lastHudSigRef.current = hudSignature(snap.hud);
        setHud(snap.hud);
        syncBodyState('playing');
      },
      onWorldSnapshot: (snap, events) => {
        if (events.length > 0) {
          processEvents(events);
        }
        const sig = hudSignature(snap.hud);
        if (sig !== lastHudSigRef.current) {
          lastHudSigRef.current = sig;
          setHud(snap.hud);
        }
        if (snap.hud.phase === 'gameover' && snap.hud.stats && screenRef.current === 'playing') {
          setFrozenStats(snap.hud.stats);
          syncBodyState('gameover');
        }
      },
      onRoomClosed: (reason) => {
        setOnlineError(reason);
        setOnlineRoom(null);
      },
    });
    netRef.current = net;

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

    if (worldParam === 'templates' || worldParam === 'procedural' || worldParam === 'mixed') {
      worldModeRef.current = worldParam;
      setWorldMode(worldParam);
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
      startLocalMatch('solo_ai', {
        worldMode: worldModeRef.current,
        worldSeed: worldSeedRef.current,
        mirrorMode: mirrorModeRef.current,
        enabledMaps: enabledMapsRef.current,
        leftMapOverride: validMapParam,
        rightMapOverride: validRmapParam ?? (validMapParam && mirrorModeRef.current ? validMapParam : undefined),
      });
    } else if (roomParam && roomParam.trim().length > 0) {
      document.body.dataset.state = 'title';
      setInitialJoinCode(roomParam.trim().toUpperCase().slice(0, 4));
      setShowOnlineModal(true);
      net.connect().catch(() => {});
    } else {
      if (worldParam || seedParam || validMapParam || validRmapParam || mirrorParam) {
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
      document.body.dataset.state = 'title';
    }

    // ResizeObserver + orientation/visualViewport listeners for edge-to-edge iOS PWA full-screen canvas
    const canvas = canvasRef.current;
    const wrap = canvasWrapRef.current;
    let viewW = window.innerWidth;
    let viewH = window.innerHeight;

    const updateCanvasSize = () => {
      if (!canvas || !wrap) return;
      const rect = wrap.getBoundingClientRect();
      viewW = Math.max(320, Math.round(rect.width || window.innerWidth));
      viewH = Math.max(240, Math.round(rect.height || window.innerHeight));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(viewW * dpr);
      canvas.height = Math.round(viewH * dpr);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    updateCanvasSize();
    const ro = new ResizeObserver(updateCanvasSize);
    if (wrap) ro.observe(wrap);
    const onOrientationOrResize = () => {
      updateCanvasSize();
      window.setTimeout(updateCanvasSize, 120);
    };
    window.addEventListener('resize', onOrientationOrResize);
    window.addEventListener('orientationchange', onOrientationOrResize);
    window.visualViewport?.addEventListener('resize', onOrientationOrResize);

    // Master 120fps-native fixed-timestep simulation + interpolated Canvas2D render loop
    let rafId = 0;
    let lastTimeMs = performance.now();
    let accumulator = 0;
    let pausedFramePainted = false;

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

      // Real-time FX, hitstop & smooth bullet-time micro-dilation tick
      let timeScale = 1.0;
      if (!isPaused) {
        if (hitstopRef.current > 0) {
          hitstopRef.current = Math.max(0, hitstopRef.current - rawDt);
        } else if (slowMoTimerRef.current > 0) {
          slowMoTimerRef.current = Math.max(0, slowMoTimerRef.current - rawDt);
          // Silky cubic ease from 0.42x slow-mo back to 1.0x full speed!
          const t = 1 - Math.min(1, slowMoTimerRef.current / 0.28);
          timeScale = 0.42 + 0.58 * t * t;
        }
        const fxDt = rawDt * (hitstopRef.current > 0 ? 0.35 : timeScale);
        particles.update(fxDt);
      }

      // Keyboard continuous aim adjustments when playing
      if (screenRef.current === 'playing' && keysHeldRef.current.size > 0) {
        const held = keysHeldRef.current;
        const angleDelta = (held.has('ArrowUp') || held.has('KeyW') ? 1 : 0) - (held.has('ArrowDown') || held.has('KeyS') ? 1 : 0);
        const powerDelta = (held.has('ArrowRight') || held.has('KeyD') ? 1 : 0) - (held.has('ArrowLeft') || held.has('KeyA') ? 1 : 0);
        if (angleDelta !== 0 || powerDelta !== 0) {
          kbAimRef.current.active = true;
          kbAimRef.current.angleDeg = Math.max(8, Math.min(82, kbAimRef.current.angleDeg + angleDelta * 62 * rawDt));
          kbAimRef.current.power = Math.max(0.2, Math.min(1.0, kbAimRef.current.power + powerDelta * 0.65 * rawDt));
        }
      }

      let snap: WorldSnapshot | null = null;

      if (isOnline && !isTitle) {
        const baseSnap = net.getInterpolatedSnapshot(nowMs, null);
        const localAim = dragRef.current.active
          ? ({
              team: dragRef.current.team,
              shooterId: dragRef.current.shooterId,
              origin: dragRef.current.origin,
              pull: dragRef.current.pull,
              weapon: dragRef.current.weapon,
              active: true,
            } satisfies AimPreview)
          : null;
        snap = localAim && baseSnap ? { ...baseSnap, aim: localAim } : baseSnap;
      } else {
        if (!isPaused && hitstopRef.current <= 0) {
          accumulator += rawDt * timeScale;
          let steps = 0;
          while (accumulator >= FIXED_DT && steps < 6) {
            sim.stepFixed();
            accumulator -= FIXED_DT;
            steps++;
          }
          if (accumulator > FIXED_DT * 6) {
            accumulator = 0;
          }
          const events = sim.drainEvents();
          if (events.length > 0) {
            processEvents(events);
          }
        }

        // Sync keyboard aim preview into local simulation if active
        const alpha = Math.max(0, Math.min(1, accumulator / FIXED_DT));
        snap = sim.getSnapshot(alpha);

        if (kbAimRef.current.active && canLocalControl(snap) && !dragRef.current.active) {
          const origin = sim.getActiveShooterOrigin();
          const dir = snap.hud.activeTeam === 'left' ? 1 : -1;
          const rad = (kbAimRef.current.angleDeg * Math.PI) / 180;
          const dist = kbAimRef.current.power * MAX_PULL_DISTANCE;
          const pull: Vec2 = {
            x: -dir * Math.cos(rad) * dist,
            y: Math.sin(rad) * dist,
          };
          const kbPreview: AimPreview = {
            team: snap.hud.activeTeam,
            shooterId: snap.hud.activeNeighborId,
            origin,
            pull,
            weapon: snap.hud.selectedWeapon,
            active: true,
          };
          sim.setAimPreview(kbPreview);
          snap = { ...snap, aim: kbPreview };
        }

        if (!isTitle) {
          const sig = hudSignature(snap.hud);
          if (sig !== lastHudSigRef.current) {
            lastHudSigRef.current = sig;
            setHud(snap.hud);
          }
          if (snap.hud.phase === 'gameover' && snap.hud.stats && screenRef.current === 'playing') {
            setFrozenStats(snap.hud.stats);
            syncBodyState('gameover');
          }
        }
      }

      if (snap && canvas) {
        if (!isPaused && !isTitle) {
          if (snap.projectiles.length > 0) {
            particles.emitProjectileTrails(snap.projectiles, rawDt);
          }
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const nowSec = nowMs * 0.001;
          renderer.updateCamera(rawDt, viewW, viewH, snap, isTitle, nowSec);
          renderer.render(ctx, viewW, viewH, snap, particles, nowSec, isTitle);
          if (isPaused || (isTitle && modalOverlayOpenRef.current)) {
            pausedFramePainted = true;
          }
        }
      }
    };

    rafId = window.requestAnimationFrame(frame);

    // Non-passive wheel listener for silky cursor-anchored zoom (mouse wheel + trackpad pinch)
    const onCanvasWheel = (e: WheelEvent) => {
      if (screenRef.current !== 'playing' || !canvas) return;
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const clampedDelta = Math.max(-160, Math.min(160, e.deltaY));
      const sensitivity = e.ctrlKey ? 0.0085 : 0.0019;
      const factor = Math.exp(-clampedDelta * sensitivity);
      const next = renderer.zoomAtScreenPoint(factor, e.clientX, e.clientY, rect);
      syncZoomDisplay(next);
    };
    canvas?.addEventListener('wheel', onCanvasWheel, { passive: false });

    // Clear held inputs on blur / visibility change (never auto-pause on blur)
    const releaseInputs = () => {
      keysHeldRef.current.clear();
      panDragRef.current.active = false;
      pinchRef.current.active = false;
      activeTouchesRef.current.clear();
      renderer.setPanning(false);
      if (dragRef.current.active) {
        dragRef.current.active = false;
        sim.setAimPreview(null);
      }
    };
    window.addEventListener('blur', releaseInputs);
    document.addEventListener('visibilitychange', releaseInputs);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      canvas?.removeEventListener('wheel', onCanvasWheel);
      window.removeEventListener('resize', onOrientationOrResize);
      window.removeEventListener('orientationchange', onOrientationOrResize);
      window.visualViewport?.removeEventListener('resize', onOrientationOrResize);
      window.removeEventListener('blur', releaseInputs);
      document.removeEventListener('visibilitychange', releaseInputs);
      net.disconnect();
    };
  }, [canLocalControl, processEvents, startLocalMatch, syncBodyState, syncZoomDisplay]);

  // Keyboard shortcuts listener
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Ignore typing inside inputs
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      if (screenRef.current === 'title') {
        if (!showOnlineModal && !showMapModal && (e.code === 'Enter' || e.code === 'Space')) {
          e.preventDefault();
          startLocalMatch('solo_ai');
        }
        return;
      }

      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (screenRef.current === 'playing' || screenRef.current === 'paused') {
          e.preventDefault();
          handlePauseToggle();
        }
        return;
      }

      if (e.code === 'KeyM') {
        e.preventDefault();
        handleToggleMute();
        return;
      }

      if (e.code === 'KeyR' && screenRef.current === 'playing' && modeRef.current !== 'online') {
        e.preventDefault();
        handleRestart();
        return;
      }

      if (screenRef.current !== 'playing') return;

      if (e.code === 'Equal' || e.code === 'NumpadAdd') {
        e.preventDefault();
        handleZoomIn();
        return;
      }

      if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
        e.preventDefault();
        handleZoomOut();
        return;
      }

      if (e.code === 'Digit0' || e.code === 'Numpad0') {
        e.preventDefault();
        handleResetZoom();
        return;
      }

      if (e.code === 'KeyZ' && !e.repeat) {
        e.preventDefault();
        handleToggleZoom();
        return;
      }

      if (e.code === 'KeyH' && !e.repeat) {
        e.preventDefault();
        handleTogglePanMode();
        return;
      }

      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        const snap =
          modeRef.current === 'online'
            ? netRef.current?.getInterpolatedSnapshot(performance.now(), null)
            : simRef.current?.getSnapshot(1);
        if (!snap) return;

        if (canLocalTriggerAbility(snap)) {
          handleTriggerAbility();
          return;
        }

        if (canLocalControl(snap)) {
          const dir = snap.hud.activeTeam === 'left' ? 1 : -1;
          const rad = (kbAimRef.current.angleDeg * Math.PI) / 180;
          const dist = kbAimRef.current.power * MAX_PULL_DISTANCE;
          const pull: Vec2 = { x: -dir * Math.cos(rad) * dist, y: Math.sin(rad) * dist };
          kbAimRef.current.active = false;
          if (modeRef.current === 'online') {
            netRef.current?.fireShot(pull, snap.hud.selectedWeapon);
          } else {
            simRef.current?.fireShot(snap.hud.activeTeam, pull);
          }
        }
        return;
      }

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
        keysHeldRef.current.add(e.code);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysHeldRef.current.delete(e.code);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    canLocalControl,
    canLocalTriggerAbility,
    handlePauseToggle,
    handleResetZoom,
    handleRestart,
    handleToggleMute,
    handleTogglePanMode,
    handleToggleZoom,
    handleTriggerAbility,
    handleZoomIn,
    handleZoomOut,
    showMapModal,
    showOnlineModal,
    startLocalMatch,
  ]);

  // Pointer drag-anywhere slingshot aiming + mid-air tap special + pinch-zoom & camera panning
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (screenRef.current !== 'playing') return;
    const canvas = canvasRef.current;
    const renderer = rendererRef.current;
    if (!canvas || !renderer) return;

    // Track multi-touch pointers for seamless two-finger pinch-to-zoom & pan
    if (e.pointerType === 'touch') {
      activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activeTouchesRef.current.size === 2) {
        // Cancel any single-finger aim drag cleanly without firing!
        if (dragRef.current.active) {
          dragRef.current.active = false;
          dragRef.current.pointerId = null;
          if (modeRef.current === 'online') netRef.current?.sendAim(null);
          else simRef.current?.setAimPreview(null);
        }
        panDragRef.current.active = false;
        const pts = Array.from(activeTouchesRef.current.values());
        pinchRef.current = {
          active: true,
          prevDist: Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)),
          prevMidX: (pts[0].x + pts[1].x) * 0.5,
          prevMidY: (pts[0].y + pts[1].y) * 0.5,
        };
        renderer.setPanning(true);
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }

    // Right-click drag, Middle-click drag, Shift+Left drag, or Pan-Hand Mode drags the zoomed camera!
    const wantsPan =
      e.button === 2 ||
      e.button === 1 ||
      (e.button === 0 && e.shiftKey) ||
      (e.button === 0 && panModeRef.current);
    if (wantsPan) {
      if (renderer.getUserZoomMult() > 1.03) {
        canvas.setPointerCapture(e.pointerId);
        renderer.setPanning(true);
        panDragRef.current = {
          active: true,
          pointerId: e.pointerId,
          lastX: e.clientX,
          lastY: e.clientY,
        };
      }
      return;
    }

    const snap =
      modeRef.current === 'online'
        ? netRef.current?.getInterpolatedSnapshot(performance.now(), null)
        : simRef.current?.getSnapshot(1);
    if (!snap) return;

    // Mid-air tap triggers active weapon special ability!
    if (canLocalTriggerAbility(snap)) {
      handleTriggerAbility();
      return;
    }

    if (!canLocalControl(snap)) return;

    const rect = canvas.getBoundingClientRect();
    const worldPt = renderer.screenToWorld(e.clientX, e.clientY, rect);
    const activeNbr = snap.neighbors.find((n) => n.id === snap.hud.activeNeighborId);
    const origin: Vec2 = activeNbr
      ? {
          x: activeNbr.x + (activeNbr.team === 'left' ? 28 : -28),
          y: activeNbr.y - 34,
        }
      : { x: 430, y: 680 };

    canvas.setPointerCapture(e.pointerId);
    kbAimRef.current.active = false;
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startWorld: worldPt,
      pull: { x: 0, y: 0 },
      origin,
      team: snap.hud.activeTeam,
      shooterId: snap.hud.activeNeighborId,
      weapon: snap.hud.selectedWeapon,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const renderer = rendererRef.current;
    if (!canvas || !renderer) return;

    // Two-finger pinch-to-zoom & pan on touchscreens
    if (e.pointerType === 'touch' && activeTouchesRef.current.has(e.pointerId)) {
      activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinchRef.current.active && activeTouchesRef.current.size >= 2) {
        const pts = Array.from(activeTouchesRef.current.values());
        const dist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        const midX = (pts[0].x + pts[1].x) * 0.5;
        const midY = (pts[0].y + pts[1].y) * 0.5;
        const dx = midX - pinchRef.current.prevMidX;
        const dy = midY - pinchRef.current.prevMidY;
        const factor = dist / Math.max(12, pinchRef.current.prevDist);

        renderer.panByScreenDelta(dx, dy);
        const rect = canvas.getBoundingClientRect();
        const next = renderer.zoomAtScreenPoint(factor, midX, midY, rect);
        syncZoomDisplay(next);

        pinchRef.current.prevDist = dist;
        pinchRef.current.prevMidX = midX;
        pinchRef.current.prevMidY = midY;
        return;
      }
    }

    // Active mouse / hand-mode camera panning
    const pan = panDragRef.current;
    if (pan.active && pan.pointerId === e.pointerId) {
      const dx = e.clientX - pan.lastX;
      const dy = e.clientY - pan.lastY;
      pan.lastX = e.clientX;
      pan.lastY = e.clientY;
      renderer.panByScreenDelta(dx, dy);
      return;
    }

    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    const rect = canvas.getBoundingClientRect();
    const worldPt = renderer.screenToWorld(e.clientX, e.clientY, rect);
    let px = worldPt.x - drag.startWorld.x;
    let py = worldPt.y - drag.startWorld.y;
    const mag = Math.hypot(px, py);
    if (mag > MAX_PULL_DISTANCE) {
      const scale = MAX_PULL_DISTANCE / mag;
      px *= scale;
      py *= scale;
    }
    drag.pull = { x: px, y: py };

    const preview: AimPreview = {
      team: drag.team,
      shooterId: drag.shooterId,
      origin: drag.origin,
      pull: drag.pull,
      weapon: drag.weapon,
      active: true,
    };

    if (modeRef.current === 'online') {
      const now = performance.now();
      if (now - lastAimEmitRef.current > 35) {
        lastAimEmitRef.current = now;
        netRef.current?.sendAim(preview);
      }
    } else {
      simRef.current?.setAimPreview(preview);
    }

    // Subtle rubber band creak sound when stretching past thresholds
    const now = performance.now();
    if (mag > MIN_PULL_DISTANCE && now - lastStretchSoundRef.current > 170) {
      lastStretchSoundRef.current = now;
      audioRef.current?.playStretch(Math.min(1, mag / MAX_PULL_DISTANCE));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') {
      activeTouchesRef.current.delete(e.pointerId);
      if (pinchRef.current.active && activeTouchesRef.current.size < 2) {
        pinchRef.current.active = false;
        rendererRef.current?.setPanning(false);
      }
    }

    const pan = panDragRef.current;
    if (pan.active && pan.pointerId === e.pointerId) {
      pan.active = false;
      pan.pointerId = null;
      rendererRef.current?.setPanning(false);
      return;
    }

    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;
    drag.active = false;
    drag.pointerId = null;

    const mag = Math.hypot(drag.pull.x, drag.pull.y);
    if (mag >= MIN_PULL_DISTANCE) {
      if (modeRef.current === 'online') {
        netRef.current?.fireShot(drag.pull, drag.weapon);
      } else {
        simRef.current?.fireShot(drag.team, drag.pull);
      }
    } else {
      if (modeRef.current === 'online') {
        netRef.current?.sendAim(null);
      } else {
        simRef.current?.setAimPreview(null);
      }
    }
  };

  const isOnlineHost = Boolean(onlineRoom && onlinePlayerId && onlineRoom.hostId === onlinePlayerId);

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
          onPointerCancel={handlePointerUp}
          onContextMenu={(e) => e.preventDefault()}
          className={`block w-full h-full touch-none ${
            panMode ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
          }`}
        />
      </div>

      {/* Title Screen Overlay */}
      {screen === 'title' && (
        <TitleOverlay
          worldMode={worldMode}
          worldSeed={worldSeed}
          mirrorMode={mirrorMode}
          enabledMapCount={enabledMaps.length}
          onToggleMirrorMode={() => handleToggleMirrorMode()}
          onOpenMaps={() => setShowMapModal(true)}
          onRollSeed={handleRandomizeSeed}
          onQuickMatch={() => startLocalMatch('solo_ai')}
          onPassAndPlay={() => startLocalMatch('local_pvp')}
          onOpenOnline={handleOpenOnline}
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
          onClose={() => setShowMapModal(false)}
        />
      )}

      {/* Playing HUD */}
      {screen !== 'title' && hud && (
        <GameHud
          hud={hud}
          mode={mode}
          localTeam={localTeamRef.current}
          roomCode={mode === 'online' ? onlineRoom?.code ?? null : null}
          muted={muted}
          zoomMult={zoomMult}
          panMode={panMode}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          onToggleZoom={handleToggleZoom}
          onTogglePanMode={handleTogglePanMode}
          onTriggerAbility={handleTriggerAbility}
          onToggleMute={handleToggleMute}
          onPause={handlePauseToggle}
          onRestart={handleRestart}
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
              worldSeedRef.current
            )
          }
          onJoinRoom={(c, n) => netRef.current?.joinRoom(c, n)}
          onSwitchTeam={(t) => netRef.current?.switchTeam(t)}
          onToggleBots={(b) => netRef.current?.toggleBots(b)}
          onUpdateMapSettings={(mm, em, wm, ws) => netRef.current?.updateMapSettings(mm, em, wm, ws)}
          onStartMatch={() => netRef.current?.startMatch()}
          onLeaveRoom={() => {
            netRef.current?.leaveRoom();
            setOnlineRoom(null);
          }}
          onClose={() => setShowOnlineModal(false)}
        />
      )}

      {/* Pause Modal */}
      {screen === 'paused' && (
        <PauseModal
          mode={mode}
          onResume={() => syncBodyState('playing')}
          onRestart={handleRestart}
          onBackToTitle={returnToTitle}
        />
      )}

      {/* Victory / Game Over Modal */}
      {screen === 'gameover' && frozenStats && (
        <GameOverModal
          stats={frozenStats}
          mode={mode}
          localTeam={localTeamRef.current}
          isOnlineHost={isOnlineHost}
          onPlayAgain={handleRestart}
          onBackToTitle={returnToTitle}
        />
      )}
    </main>
  );
}
