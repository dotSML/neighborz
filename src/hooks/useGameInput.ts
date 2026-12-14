import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react';
import type { HudCameraPreset } from '../components/GameHud';
import type { SoundEngine } from '../game/audio';
import {
  GROUND_Y,
  LEFT_HOUSE_X,
  MAX_PULL_DISTANCE,
  MIN_PULL_DISTANCE,
  RIGHT_HOUSE_X,
} from '../game/constants';
import type { MultiplayerClient } from '../game/network';
import type { GameRenderer } from '../game/renderer';
import { computeScreenSpaceSlingshotPull } from '../game/rules';
import type { NeighborhoodSimulation } from '../game/simulation';
import type {
  AimPreview,
  AppScreen,
  GameMode,
  NeighborState,
  TeamId,
  Vec2,
  WeaponId,
  WorldSnapshot,
} from '../game/types';

export type CanvasCursorMode = 'default' | 'crosshair' | 'grab' | 'grabbing' | 'pointer';

const NEIGHBOR_PICK_WORLD_RADIUS = 38;
const TAP_MAX_SCREEN_MOVE_PX = 10;

export interface SlingshotDragState {
  active: boolean;
  pointerId: number | null;
  startScreen: Vec2;
  currentScreen: Vec2;
  maxScreenMovePx: number;
  screenPullRadius: number;
  pull: Vec2;
  team: TeamId;
  shooterId: string;
  weapon: WeaponId;
  turnNumber: number;
}

export interface UseGameInputOptions {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  simRef: RefObject<NeighborhoodSimulation | null>;
  rendererRef: RefObject<GameRenderer | null>;
  audioRef: RefObject<SoundEngine | null>;
  netRef: RefObject<MultiplayerClient | null>;
  screenRef: RefObject<AppScreen>;
  modeRef: RefObject<GameMode>;
  panModeRef: RefObject<boolean>;
  modalOverlayOpenRef: RefObject<boolean>;
  screen: AppScreen;
  panMode: boolean;
  getCurrentSnapshot: () => WorldSnapshot | null;
  canLocalControl: (snap: WorldSnapshot) => boolean;
  canLocalTriggerAbility: (snap: WorldSnapshot) => boolean;
  syncZoomDisplay: (rawMult: number, immediate?: boolean) => void;
  getCanvasRect?: (refresh?: boolean) => DOMRect | null;
  onFireShot: (team: TeamId, pull: Vec2, weapon: WeaponId) => void;
  onTriggerAbility: (targetWorld?: Vec2) => void;
  onFocusPreset: (preset: HudCameraPreset) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onToggleZoom: () => void;
  onTogglePanMode: () => void;
  onToggleMute: () => void;
  onPauseToggle: () => void;
  onRestart: () => void;
  onQuickStart: () => void;
  onCloseModals: () => void;
  onDismissOnboarding: () => void;
  onSelectNeighbor?: (neighborId: string) => void;
  onToggleSuperWeapon?: () => void;
  onRoomHop?: () => void;
  onBrace?: () => void;
  onHoverNeighbor?: (neighborId: string | null) => void;
}

export interface UseGameInputResult {
  canvasCursor: CanvasCursorMode;
  handlePointerDown: (e: ReactPointerEvent<HTMLCanvasElement>) => void;
  handlePointerMove: (e: ReactPointerEvent<HTMLCanvasElement>) => void;
  handlePointerUp: (e: ReactPointerEvent<HTMLCanvasElement>) => void;
  handlePointerCancel: (e: ReactPointerEvent<HTMLCanvasElement>) => void;
  handlePointerLeave: () => void;
  stepFrameInput: (snap: WorldSnapshot, rawDt: number) => AimPreview | null;
  cancelAllInput: (clearRemoteAim?: boolean) => void;
}

function findEligibleNeighborAtWorld(snap: WorldSnapshot, worldPt: Vec2): NeighborState | null {
  if (snap.hud.turnOrder !== 'pick' || snap.hud.phase !== 'aiming') return null;
  let best: NeighborState | null = null;
  let bestDist = NEIGHBOR_PICK_WORLD_RADIUS;
  for (const nbr of snap.neighbors) {
    if (nbr.team !== snap.hud.activeTeam || !nbr.alive) continue;
    if ((nbr.cooldownTurns ?? 0) > 0) continue;
    const dist = Math.hypot(nbr.x - worldPt.x, nbr.y - worldPt.y);
    if (dist <= bestDist) {
      bestDist = dist;
      best = nbr;
    }
  }
  return best;
}

/**
 * Derives the exact live slingshot origin from the active surviving neighbor snapshot,
 * matching `NeighborhoodSimulation.getActiveShooterOrigin()` without any hardcoded stale fallback.
 */
export function getNeighborSlingshotOrigin(snap: WorldSnapshot): Vec2 {
  const activeNbr = snap.neighbors.find((n) => n.id === snap.hud.activeNeighborId && n.alive);
  if (activeNbr) {
    return {
      x: activeNbr.x + (activeNbr.team === 'left' ? 28 : -28),
      y: activeNbr.y - 34,
    };
  }
  return {
    x: snap.hud.activeTeam === 'left' ? LEFT_HOUSE_X : RIGHT_HOUSE_X,
    y: GROUND_Y - 180,
  };
}

function isEditableTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}

function isFocusedInteractiveButton(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLButtonElement) return true;
  const role = target.getAttribute('role');
  return role === 'button' || role === 'switch' || role === 'checkbox';
}

/**
 * Unified canvas pointer, touch pinch-zoom, wheel, and keyboard input hook.
 * Uses screen-space slingshot drag math so aiming is 100% immune to camera zoom breathing, easing, and shake.
 */
export function useGameInput({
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
  onFireShot,
  onTriggerAbility,
  onFocusPreset,
  onZoomIn,
  onZoomOut,
  onToggleZoom,
  onTogglePanMode,
  onToggleMute,
  onPauseToggle,
  onRestart,
  onQuickStart,
  onCloseModals,
  onDismissOnboarding,
  onSelectNeighbor,
  onToggleSuperWeapon,
  onRoomHop,
  onBrace,
  onHoverNeighbor,
}: UseGameInputOptions): UseGameInputResult {
  const dragRef = useRef<SlingshotDragState>({
    active: false,
    pointerId: null,
    startScreen: { x: 0, y: 0 },
    currentScreen: { x: 0, y: 0 },
    maxScreenMovePx: 0,
    screenPullRadius: 150,
    pull: { x: 0, y: 0 },
    team: 'left',
    shooterId: '',
    weapon: 'cow',
    turnNumber: 0,
  });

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

  const activeTouchesRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ active: boolean; prevDist: number; prevMidX: number; prevMidY: number }>({
    active: false,
    prevDist: 0,
    prevMidX: 0,
    prevMidY: 0,
  });

  const kbAimRef = useRef<{
    active: boolean;
    angleDeg: number;
    power: number;
    turnNumber: number;
    shooterId: string;
  }>({
    active: false,
    angleDeg: 42,
    power: 0.72,
    turnNumber: 0,
    shooterId: '',
  });

  const keysHeldRef = useRef<Set<string>>(new Set());
  const peekKeyHeldRef = useRef(false);
  const lastStretchRatioRef = useRef(0);
  const lastAimEmitRef = useRef(0);
  const lastKbEmitSigRef = useRef('');
  const hoveredNeighborRef = useRef<string | null>(null);

  const [isGrabbing, setIsGrabbing] = useState(false);
  const [hoveringPickable, setHoveringPickable] = useState(false);

  const updateHoveredNeighbor = useCallback(
    (nextId: string | null) => {
      if (hoveredNeighborRef.current === nextId) return;
      hoveredNeighborRef.current = nextId;
      rendererRef.current?.setHoveredNeighbor(nextId);
      onHoverNeighbor?.(nextId);
      setHoveringPickable(nextId !== null);
    },
    [onHoverNeighbor, rendererRef]
  );

  const readCanvasRect = useCallback(
    (refresh = false): DOMRect | null => {
      if (getCanvasRect) return getCanvasRect(refresh);
      return canvasRef.current?.getBoundingClientRect() ?? null;
    },
    [canvasRef, getCanvasRect]
  );

  const clearAimPreview = useCallback(
    (clearRemote = true) => {
      simRef.current?.setAimPreview(null);
      if (clearRemote && modeRef.current === 'online') {
        netRef.current?.sendAim(null);
      }
    },
    [modeRef, netRef, simRef]
  );

  const emitAimPreview = useCallback(
    (preview: AimPreview) => {
      if (modeRef.current === 'online') {
        const now = performance.now();
        if (now - lastAimEmitRef.current > 35) {
          lastAimEmitRef.current = now;
          netRef.current?.sendAim(preview);
        }
      } else {
        simRef.current?.setAimPreview(preview);
      }
    },
    [modeRef, netRef, simRef]
  );

  const cancelAimOnly = useCallback(
    (clearRemote = true) => {
      const hadAim = dragRef.current.active || kbAimRef.current.active;
      dragRef.current.active = false;
      dragRef.current.pointerId = null;
      kbAimRef.current.active = false;
      lastStretchRatioRef.current = 0;
      lastKbEmitSigRef.current = '';
      setIsGrabbing(false);
      if (hadAim) {
        clearAimPreview(clearRemote);
      }
    },
    [clearAimPreview]
  );

  const cancelAllInput = useCallback(
    (clearRemoteAim = true) => {
      keysHeldRef.current.clear();
      panDragRef.current.active = false;
      panDragRef.current.pointerId = null;
      pinchRef.current.active = false;
      activeTouchesRef.current.clear();
      rendererRef.current?.setPanning(false);
      if (peekKeyHeldRef.current) {
        peekKeyHeldRef.current = false;
        rendererRef.current?.setPeekMap(false);
      }
      updateHoveredNeighbor(null);
      cancelAimOnly(clearRemoteAim);
    },
    [cancelAimOnly, rendererRef, updateHoveredNeighbor]
  );

  // Per-frame reconciliation: cancels stale drags/keyboard aim on turn change & computes live AimPreview
  const stepFrameInput = useCallback(
    (snap: WorldSnapshot, rawDt: number): AimPreview | null => {
      if (
        hoveredNeighborRef.current !== null &&
        (screenRef.current !== 'playing' ||
          modalOverlayOpenRef.current ||
          snap.hud.turnOrder !== 'pick' ||
          !canLocalControl(snap))
      ) {
        updateHoveredNeighbor(null);
      }
      const drag = dragRef.current;
      if (drag.active) {
        const stale =
          screenRef.current !== 'playing' ||
          snap.hud.phase !== 'aiming' ||
          snap.hud.turnNumber !== drag.turnNumber ||
          snap.hud.activeNeighborId !== drag.shooterId ||
          !canLocalControl(snap);
        if (stale) {
          drag.active = false;
          drag.pointerId = null;
          lastStretchRatioRef.current = 0;
          setIsGrabbing(false);
          clearAimPreview(true);
        } else {
          drag.weapon = snap.hud.selectedWeapon;
          const origin = getNeighborSlingshotOrigin(snap);
          return {
            team: drag.team,
            shooterId: drag.shooterId,
            origin,
            pull: drag.pull,
            weapon: drag.weapon,
            active: true,
          };
        }
      }

      const kb = kbAimRef.current;
      if (kb.active) {
        const staleKb =
          screenRef.current !== 'playing' ||
          snap.hud.phase !== 'aiming' ||
          snap.hud.turnNumber !== kb.turnNumber ||
          snap.hud.activeNeighborId !== kb.shooterId ||
          !canLocalControl(snap);
        if (staleKb) {
          kb.active = false;
          clearAimPreview(true);
        }
      }

      // Continuous Arrow / WASD keyboard aiming for both local and online modes
      if (screenRef.current === 'playing' && keysHeldRef.current.size > 0 && canLocalControl(snap)) {
        const held = keysHeldRef.current;
        const angleDelta =
          (held.has('ArrowUp') || held.has('KeyW') ? 1 : 0) -
          (held.has('ArrowDown') || held.has('KeyS') ? 1 : 0);
        const powerDelta =
          (held.has('ArrowRight') || held.has('KeyD') ? 1 : 0) -
          (held.has('ArrowLeft') || held.has('KeyA') ? 1 : 0);

        if (angleDelta !== 0 || powerDelta !== 0) {
          if (!kb.active) {
            kb.active = true;
            kb.turnNumber = snap.hud.turnNumber;
            kb.shooterId = snap.hud.activeNeighborId;
            onDismissOnboarding();
          }
          // Allow downward angles (-45°..84°) so shooters on tall towers can target lower enemy rooms
          kb.angleDeg = Math.max(-45, Math.min(84, kb.angleDeg + angleDelta * 64 * rawDt));
          kb.power = Math.max(0.18, Math.min(1.0, kb.power + powerDelta * 0.65 * rawDt));

          const origin = getNeighborSlingshotOrigin(snap);
          if (Math.abs(kb.power - lastStretchRatioRef.current) >= 0.08) {
            lastStretchRatioRef.current = kb.power;
            audioRef.current?.playStretch(kb.power, origin.x);
          }
        }
      }

      if (kb.active && canLocalControl(snap)) {
        const origin = getNeighborSlingshotOrigin(snap);
        const dir = snap.hud.activeTeam === 'left' ? 1 : -1;
        const rad = (kb.angleDeg * Math.PI) / 180;
        const dist = kb.power * MAX_PULL_DISTANCE;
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
        if (modeRef.current === 'online') {
          const kbSig = `${kbPreview.shooterId}:${Math.round(pull.x)}:${Math.round(pull.y)}:${kbPreview.weapon}`;
          if (kbSig !== lastKbEmitSigRef.current) {
            const now = performance.now();
            if (now - lastAimEmitRef.current > 35) {
              lastAimEmitRef.current = now;
              lastKbEmitSigRef.current = kbSig;
              netRef.current?.sendAim(kbPreview);
            }
          }
        } else {
          simRef.current?.setAimPreview(kbPreview);
        }
        return kbPreview;
      }

      return null;
    },
    [
      audioRef,
      canLocalControl,
      clearAimPreview,
      modalOverlayOpenRef,
      modeRef,
      netRef,
      onDismissOnboarding,
      screenRef,
      simRef,
      updateHoveredNeighbor,
    ]
  );

  // Canvas wheel zoom + global touch cleanup + blur/visibility safety
  useEffect(() => {
    const canvas = canvasRef.current;

    const onCanvasWheel = (e: WheelEvent) => {
      if (screenRef.current !== 'playing' || !canvas) return;
      const renderer = rendererRef.current;
      if (!renderer) return;
      e.preventDefault();
      const rect = readCanvasRect(false);
      if (!rect) return;
      const clampedDelta = Math.max(-160, Math.min(160, e.deltaY));
      const sensitivity = e.ctrlKey ? 0.0085 : 0.0019;
      const factor = Math.exp(-clampedDelta * sensitivity);
      const next = renderer.zoomAtScreenPoint(factor, e.clientX, e.clientY, rect, getCurrentSnapshot());
      syncZoomDisplay(next, false);
    };

    // Global cleanup prevents mobile pinch-zoom trap when uncaptured pointers release outside canvas
    const onWindowPointerEnd = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && activeTouchesRef.current.has(e.pointerId)) {
        activeTouchesRef.current.delete(e.pointerId);
        if (pinchRef.current.active && activeTouchesRef.current.size < 2) {
          pinchRef.current.active = false;
          rendererRef.current?.setPanning(false);
          setIsGrabbing(false);
        }
      }
      if (panDragRef.current.active && panDragRef.current.pointerId === e.pointerId) {
        panDragRef.current.active = false;
        panDragRef.current.pointerId = null;
        rendererRef.current?.setPanning(false);
        setIsGrabbing(false);
      }
      if (
        dragRef.current.active &&
        dragRef.current.pointerId === e.pointerId &&
        (e.type === 'pointercancel' || e.target !== canvasRef.current)
      ) {
        cancelAimOnly(true);
      }
    };

    const onReleaseAll = () => {
      cancelAllInput(true);
    };

    canvas?.addEventListener('wheel', onCanvasWheel, { passive: false });
    window.addEventListener('pointerup', onWindowPointerEnd);
    window.addEventListener('pointercancel', onWindowPointerEnd);
    window.addEventListener('blur', onReleaseAll);
    document.addEventListener('visibilitychange', onReleaseAll);

    return () => {
      canvas?.removeEventListener('wheel', onCanvasWheel);
      window.removeEventListener('pointerup', onWindowPointerEnd);
      window.removeEventListener('pointercancel', onWindowPointerEnd);
      window.removeEventListener('blur', onReleaseAll);
      document.removeEventListener('visibilitychange', onReleaseAll);
    };
  }, [cancelAimOnly, cancelAllInput, canvasRef, getCurrentSnapshot, readCanvasRect, rendererRef, screenRef, syncZoomDisplay]);

  // Keyboard shortcuts listener
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      audioRef.current?.unlock();

      // Never intercept typing inside text inputs, textareas, or selects
      if (isEditableTarget(e.target)) {
        return;
      }

      // Never hijack browser/OS modifier shortcuts
      if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }

      const buttonFocused = isFocusedInteractiveButton(e.target);

      if (e.code === 'Escape') {
        if (modalOverlayOpenRef.current) {
          e.preventDefault();
          onCloseModals();
          return;
        }
        if (dragRef.current.active || kbAimRef.current.active) {
          e.preventDefault();
          cancelAimOnly(true);
          return;
        }
        if (screenRef.current === 'playing' || screenRef.current === 'paused') {
          e.preventDefault();
          onPauseToggle();
        }
        return;
      }

      if (screenRef.current === 'title') {
        if (!modalOverlayOpenRef.current && !buttonFocused && (e.code === 'Enter' || e.code === 'Space')) {
          e.preventDefault();
          onQuickStart();
        }
        return;
      }

      if (e.code === 'KeyP') {
        if (screenRef.current === 'playing' || screenRef.current === 'paused') {
          e.preventDefault();
          onPauseToggle();
        }
        return;
      }

      if (e.code === 'KeyM') {
        e.preventDefault();
        onToggleMute();
        return;
      }

      if (e.code === 'KeyR' && screenRef.current === 'playing' && modeRef.current !== 'online' && !modalOverlayOpenRef.current) {
        e.preventDefault();
        onRestart();
        return;
      }

      if (screenRef.current !== 'playing') return;
      if (modalOverlayOpenRef.current) return;

      // Pick-Your-Neighbor hotkeys: Digit1..Digit6 select by 1-based roster index; [ / ] cycle eligible neighbors
      if (
        !e.repeat &&
        onSelectNeighbor &&
        (e.code === 'Digit1' ||
          e.code === 'Digit2' ||
          e.code === 'Digit3' ||
          e.code === 'Digit4' ||
          e.code === 'Digit5' ||
          e.code === 'Digit6')
      ) {
        const snap = getCurrentSnapshot();
        if (snap && snap.hud.turnOrder === 'pick' && canLocalControl(snap)) {
          const idx = Number(e.code.slice(5)) - 1;
          const roster = snap.hud.activeTeam === 'left' ? snap.hud.leftNeighbors : snap.hud.rightNeighbors;
          const target = roster[idx];
          if (target && target.alive && (target.cooldownTurns ?? 0) <= 0) {
            e.preventDefault();
            if (target.id !== snap.hud.activeNeighborId) {
              cancelAimOnly(true);
              onSelectNeighbor(target.id);
            }
          }
        }
        return;
      }

      if (!e.repeat && onSelectNeighbor && (e.code === 'BracketLeft' || e.code === 'BracketRight')) {
        const snap = getCurrentSnapshot();
        if (snap && snap.hud.turnOrder === 'pick' && canLocalControl(snap)) {
          const roster = snap.hud.activeTeam === 'left' ? snap.hud.leftNeighbors : snap.hud.rightNeighbors;
          const eligible = roster.filter((n) => n.alive && (n.cooldownTurns ?? 0) <= 0);
          if (eligible.length >= 2) {
            e.preventDefault();
            const currIdx = eligible.findIndex((n) => n.id === snap.hud.activeNeighborId);
            const delta = e.code === 'BracketLeft' ? -1 : 1;
            const nextIdx = currIdx < 0 ? 0 : (currIdx + delta + eligible.length) % eligible.length;
            cancelAimOnly(true);
            onSelectNeighbor(eligible[nextIdx].id);
          }
        }
        return;
      }

      // X: Arm / disarm unlocked W.M.D. super-weapon
      if (e.code === 'KeyX' && !e.repeat && onToggleSuperWeapon) {
        const snap = getCurrentSnapshot();
        if (snap && canLocalControl(snap)) {
          e.preventDefault();
          onToggleSuperWeapon();
        }
        return;
      }

      // Q: Tactical Room-Hop (1 tactical token)
      if (e.code === 'KeyQ' && !e.repeat && onRoomHop) {
        const snap = getCurrentSnapshot();
        if (snap && canLocalControl(snap)) {
          const tokens = snap.hud.tacticalTokens?.[snap.hud.activeTeam];
          if (tokens === undefined || tokens > 0) {
            e.preventDefault();
            onRoomHop();
          }
        }
        return;
      }

      // B: Tactical Brace Shield (1 tactical token)
      if (e.code === 'KeyB' && !e.repeat && onBrace) {
        const snap = getCurrentSnapshot();
        if (snap && canLocalControl(snap)) {
          e.preventDefault();
          onBrace();
        }
        return;
      }

      // Hold Tab (when not tabbing through focused buttons/modals) or Hold V to Peek Full Map
      if ((e.code === 'Tab' && !buttonFocused) || e.code === 'KeyV') {
        e.preventDefault();
        if (!e.repeat) {
          peekKeyHeldRef.current = true;
          rendererRef.current?.setPeekMap(true);
        }
        return;
      }

      if (e.code === 'KeyF' && !e.repeat) {
        e.preventDefault();
        onFocusPreset('shooter');
        return;
      }

      if (e.code === 'KeyE' && !e.repeat) {
        e.preventDefault();
        onFocusPreset('enemy');
        return;
      }

      if ((e.code === 'KeyO' || e.code === 'Digit0' || e.code === 'Numpad0') && !e.repeat) {
        e.preventDefault();
        onFocusPreset('overview');
        return;
      }

      if (e.code === 'Equal' || e.code === 'NumpadAdd') {
        e.preventDefault();
        onZoomIn();
        return;
      }

      if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
        e.preventDefault();
        onZoomOut();
        return;
      }

      if (e.code === 'KeyZ' && !e.repeat) {
        e.preventDefault();
        onToggleZoom();
        return;
      }

      if (e.code === 'KeyH' && !e.repeat) {
        e.preventDefault();
        onTogglePanMode();
        return;
      }

      if (e.code === 'Space' && !e.repeat && !buttonFocused) {
        e.preventDefault();
        const snap = getCurrentSnapshot();
        if (!snap) return;

        if (canLocalTriggerAbility(snap)) {
          onTriggerAbility();
          return;
        }

        if (canLocalControl(snap) && !dragRef.current.active) {
          const dir = snap.hud.activeTeam === 'left' ? 1 : -1;
          const rad = (kbAimRef.current.angleDeg * Math.PI) / 180;
          const dist = kbAimRef.current.power * MAX_PULL_DISTANCE;
          const pull: Vec2 = { x: -dir * Math.cos(rad) * dist, y: Math.sin(rad) * dist };
          kbAimRef.current.active = false;
          lastKbEmitSigRef.current = '';
          onDismissOnboarding();
          onFireShot(snap.hud.activeTeam, pull, snap.hud.selectedWeapon);
        }
        return;
      }

      if (
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'KeyW' ||
        e.code === 'KeyA' ||
        e.code === 'KeyS' ||
        e.code === 'KeyD'
      ) {
        e.preventDefault();
        if (isFocusedInteractiveButton(document.activeElement) && document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        keysHeldRef.current.add(e.code);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysHeldRef.current.delete(e.code);
      if ((e.code === 'Tab' || e.code === 'KeyV') && peekKeyHeldRef.current) {
        peekKeyHeldRef.current = false;
        rendererRef.current?.setPeekMap(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    audioRef,
    cancelAimOnly,
    canLocalControl,
    canLocalTriggerAbility,
    getCurrentSnapshot,
    modalOverlayOpenRef,
    modeRef,
    onBrace,
    onCloseModals,
    onDismissOnboarding,
    onFireShot,
    onFocusPreset,
    onPauseToggle,
    onQuickStart,
    onRestart,
    onRoomHop,
    onSelectNeighbor,
    onToggleMute,
    onTogglePanMode,
    onToggleSuperWeapon,
    onToggleZoom,
    onTriggerAbility,
    onZoomIn,
    onZoomOut,
    rendererRef,
    screenRef,
  ]);

  const handlePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLCanvasElement>) => {
      audioRef.current?.unlock();
      if (document.activeElement instanceof HTMLElement && document.activeElement !== canvasRef.current) {
        document.activeElement.blur();
      }
      if (screenRef.current !== 'playing') return;

      const canvas = canvasRef.current;
      const renderer = rendererRef.current;
      if (!canvas || !renderer) return;

      // Right-click while dragging immediately cancels the slingshot pull without firing
      if (e.button === 2 && dragRef.current.active) {
        cancelAimOnly(true);
        return;
      }

      // Multi-touch tracking for seamless two-finger pinch-to-zoom & pan
      if (e.pointerType === 'touch') {
        activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activeTouchesRef.current.size === 2) {
          cancelAimOnly(true);
          panDragRef.current.active = false;
          panDragRef.current.pointerId = null;
          const pts = Array.from(activeTouchesRef.current.values());
          pinchRef.current = {
            active: true,
            prevDist: Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)),
            prevMidX: (pts[0].x + pts[1].x) * 0.5,
            prevMidY: (pts[0].y + pts[1].y) * 0.5,
          };
          renderer.setPanning(true);
          setIsGrabbing(true);
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture errors on synthetic touch events
          }
          return;
        }
      }

      // Right-drag, Middle-drag, Shift+Left drag, or Pan-Hand mode pans the zoomed camera
      const wantsPan =
        e.button === 2 ||
        e.button === 1 ||
        (e.button === 0 && e.shiftKey) ||
        (e.button === 0 && panModeRef.current);

      if (wantsPan) {
        const status = renderer.getCameraStatus();
        if (status.effectiveZoomMult > 1.03 || status.zoomMult > 1.03) {
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture errors
          }
          renderer.setPanning(true);
          setIsGrabbing(true);
          panDragRef.current = {
            active: true,
            pointerId: e.pointerId,
            lastX: e.clientX,
            lastY: e.clientY,
          };
        }
        return;
      }

      const snap = getCurrentSnapshot();
      if (!snap) return;

      // Mid-air tap/click triggers special ability with exact tapped world target (for Steerable Firework!)
      if (canLocalTriggerAbility(snap)) {
        const rect = readCanvasRect(true);
        if (!rect) return;
        const worldPt = renderer.screenToWorld(e.clientX, e.clientY, rect);
        onTriggerAbility(worldPt);
        return;
      }

      if (!canLocalControl(snap)) return;

      const rect = readCanvasRect(true);
      if (!rect) return;
      const screenPullRadius = Math.min(185, Math.max(115, Math.min(rect.width, rect.height) * 0.25));

      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors
      }

      kbAimRef.current.active = false;
      lastStretchRatioRef.current = 0;
      dragRef.current = {
        active: true,
        pointerId: e.pointerId,
        startScreen: { x: e.clientX, y: e.clientY },
        currentScreen: { x: e.clientX, y: e.clientY },
        maxScreenMovePx: 0,
        screenPullRadius,
        pull: { x: 0, y: 0 },
        team: snap.hud.activeTeam,
        shooterId: snap.hud.activeNeighborId,
        weapon: snap.hud.selectedWeapon,
        turnNumber: snap.hud.turnNumber,
      };
      onDismissOnboarding();
      setIsGrabbing(true);
    },
    [
      audioRef,
      cancelAimOnly,
      canLocalControl,
      canLocalTriggerAbility,
      canvasRef,
      getCurrentSnapshot,
      onDismissOnboarding,
      onTriggerAbility,
      panModeRef,
      readCanvasRect,
      rendererRef,
      screenRef,
    ]
  );

  const handlePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLCanvasElement>) => {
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
          const rect = readCanvasRect(false);
          if (rect) {
            const next = renderer.zoomAtScreenPoint(factor, midX, midY, rect, getCurrentSnapshot());
            syncZoomDisplay(next, false);
          }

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
        syncZoomDisplay(renderer.getCameraStatus().zoomMult, false);
        return;
      }

      const drag = dragRef.current;
      if (!drag.active || drag.pointerId !== e.pointerId) {
        // Passive hover hit-test for direct on-canvas Pick-Your-Neighbor signposting
        if (
          screenRef.current === 'playing' &&
          !modalOverlayOpenRef.current &&
          !pinchRef.current.active &&
          !panDragRef.current.active
        ) {
          const snap = getCurrentSnapshot();
          if (snap && snap.hud.turnOrder === 'pick' && canLocalControl(snap)) {
            const rect = readCanvasRect(false);
            if (rect) {
              const worldPt = renderer.screenToWorld(e.clientX, e.clientY, rect);
              const hit = findEligibleNeighborAtWorld(snap, worldPt);
              updateHoveredNeighbor(hit?.id ?? null);
            }
          } else {
            updateHoveredNeighbor(null);
          }
        } else {
          updateHoveredNeighbor(null);
        }
        return;
      }

      const snap = getCurrentSnapshot();
      if (
        !snap ||
        screenRef.current !== 'playing' ||
        snap.hud.phase !== 'aiming' ||
        snap.hud.turnNumber !== drag.turnNumber ||
        snap.hud.activeNeighborId !== drag.shooterId ||
        !canLocalControl(snap)
      ) {
        cancelAimOnly(true);
        return;
      }

      // Screen-space pull: 100% immune to camera zoom breathing, easing, and trauma shake!
      drag.currentScreen = { x: e.clientX, y: e.clientY };
      const moveDist = Math.hypot(e.clientX - drag.startScreen.x, e.clientY - drag.startScreen.y);
      if (moveDist > drag.maxScreenMovePx) {
        drag.maxScreenMovePx = moveDist;
      }
      if (drag.maxScreenMovePx >= TAP_MAX_SCREEN_MOVE_PX) {
        updateHoveredNeighbor(null);
      }
      drag.pull = computeScreenSpaceSlingshotPull(drag.startScreen, drag.currentScreen, drag.screenPullRadius);
      drag.weapon = snap.hud.selectedWeapon;

      const origin = getNeighborSlingshotOrigin(snap);
      const preview: AimPreview = {
        team: drag.team,
        shooterId: drag.shooterId,
        origin,
        pull: drag.pull,
        weapon: drag.weapon,
        active: true,
      };
      emitAimPreview(preview);

      // Delta-triggered stereo-panned elastic stretch creak (fires only when ratio moves >= 0.08)
      const mag = Math.hypot(drag.pull.x, drag.pull.y);
      const ratio = Math.min(1, mag / MAX_PULL_DISTANCE);
      if (mag >= MIN_PULL_DISTANCE && Math.abs(ratio - lastStretchRatioRef.current) >= 0.08) {
        lastStretchRatioRef.current = ratio;
        audioRef.current?.playStretch(ratio, origin.x);
      }
    },
    [
      audioRef,
      cancelAimOnly,
      canLocalControl,
      canvasRef,
      emitAimPreview,
      getCurrentSnapshot,
      modalOverlayOpenRef,
      readCanvasRect,
      rendererRef,
      screenRef,
      syncZoomDisplay,
      updateHoveredNeighbor,
    ]
  );

  const handlePointerUp = useCallback(
    (e: ReactPointerEvent<HTMLCanvasElement>) => {
      if (e.pointerType === 'touch') {
        activeTouchesRef.current.delete(e.pointerId);
        if (pinchRef.current.active && activeTouchesRef.current.size < 2) {
          pinchRef.current.active = false;
          rendererRef.current?.setPanning(false);
          setIsGrabbing(false);
        }
      }

      const pan = panDragRef.current;
      if (pan.active && pan.pointerId === e.pointerId) {
        pan.active = false;
        pan.pointerId = null;
        rendererRef.current?.setPanning(false);
        setIsGrabbing(false);
        return;
      }

      const drag = dragRef.current;
      if (!drag.active || drag.pointerId !== e.pointerId) return;
      drag.active = false;
      drag.pointerId = null;
      lastStretchRatioRef.current = 0;
      setIsGrabbing(false);

      // Verify turn/phase/shooter did not expire mid-drag before firing!
      const snap = getCurrentSnapshot();
      if (
        !snap ||
        screenRef.current !== 'playing' ||
        snap.hud.phase !== 'aiming' ||
        snap.hud.turnNumber !== drag.turnNumber ||
        snap.hud.activeNeighborId !== drag.shooterId ||
        !canLocalControl(snap)
      ) {
        clearAimPreview(true);
        return;
      }

      const finalMove = Math.hypot(e.clientX - drag.startScreen.x, e.clientY - drag.startScreen.y);
      const maxMove = Math.max(drag.maxScreenMovePx, finalMove);
      const mag = Math.hypot(drag.pull.x, drag.pull.y);
      if (mag >= MIN_PULL_DISTANCE) {
        updateHoveredNeighbor(null);
        onFireShot(drag.team, drag.pull, snap.hud.selectedWeapon);
      } else {
        clearAimPreview(true);
        // Short tap (<10px movement) over an eligible friendly neighbor in Pick mode selects them directly!
        if (
          maxMove < TAP_MAX_SCREEN_MOVE_PX &&
          snap.hud.turnOrder === 'pick' &&
          onSelectNeighbor &&
          rendererRef.current
        ) {
          const rect = readCanvasRect(false);
          if (rect) {
            const worldPt = rendererRef.current.screenToWorld(e.clientX, e.clientY, rect);
            const hit = findEligibleNeighborAtWorld(snap, worldPt);
            if (hit && hit.id !== snap.hud.activeNeighborId) {
              updateHoveredNeighbor(null);
              onSelectNeighbor(hit.id);
            }
          }
        }
      }
    },
    [
      canLocalControl,
      clearAimPreview,
      getCurrentSnapshot,
      onFireShot,
      onSelectNeighbor,
      readCanvasRect,
      rendererRef,
      screenRef,
      updateHoveredNeighbor,
    ]
  );

  const handlePointerLeave = useCallback(() => {
    updateHoveredNeighbor(null);
  }, [updateHoveredNeighbor]);

  // Dedicated cancel handler: NEVER fires a shot on interrupted OS touch/gesture!
  const handlePointerCancel = useCallback(
    (e: ReactPointerEvent<HTMLCanvasElement>) => {
      if (e.pointerType === 'touch') {
        activeTouchesRef.current.delete(e.pointerId);
        if (pinchRef.current.active && activeTouchesRef.current.size < 2) {
          pinchRef.current.active = false;
          rendererRef.current?.setPanning(false);
          setIsGrabbing(false);
        }
      }

      const pan = panDragRef.current;
      if (pan.active && pan.pointerId === e.pointerId) {
        pan.active = false;
        pan.pointerId = null;
        rendererRef.current?.setPanning(false);
        setIsGrabbing(false);
      }

      const drag = dragRef.current;
      if (drag.active && drag.pointerId === e.pointerId) {
        drag.active = false;
        drag.pointerId = null;
        lastStretchRatioRef.current = 0;
        setIsGrabbing(false);
        clearAimPreview(true);
      }
    },
    [clearAimPreview, rendererRef]
  );

  const canvasCursor: CanvasCursorMode =
    screen !== 'playing'
      ? 'default'
      : isGrabbing
        ? 'grabbing'
        : panMode
          ? 'grab'
          : hoveringPickable
            ? 'pointer'
            : 'crosshair';

  return {
    canvasCursor,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
    handlePointerLeave,
    stepFrameInput,
    cancelAllInput,
  };
}
