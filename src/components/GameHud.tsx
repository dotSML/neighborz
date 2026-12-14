import {
  Crosshair,
  Flame,
  Gamepad2,
  Hand,
  Info,
  Map as MapIcon,
  Pause,
  RotateCcw,
  Skull,
  Sparkles,
  Target,
  Volume2,
  VolumeX,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { TEAM_META, TURN_TIME_LIMIT, WEAPONS } from '../game/constants';
import { NEUTRAL_STRUCTURES } from '../game/maps/neutralStructures';
import { CAMERA_MAX_ZOOM_MULT } from '../game/rules';
import type { GameMode, HudSnapshot, TeamId, WeaponId } from '../game/types';
import { VitalityPip, WeaponIcon } from './GameIcons';

export type HudCameraPreset = 'overview' | 'left' | 'right' | 'shooter' | 'enemy';

export interface GameHudProps {
  hud: HudSnapshot;
  mode: GameMode;
  localTeam: TeamId | null;
  roomCode: string | null;
  muted: boolean;
  zoomMult: number;
  panMode: boolean;
  abilityChargesLeft?: number | null;
  autoCamEnabled?: boolean;
  phoneControllerOpen?: boolean;
  showOnboardingHint?: boolean;
  onDismissOnboarding?: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onToggleZoom: () => void;
  onTogglePanMode: () => void;
  onFocusPreset?: (preset: HudCameraPreset) => void;
  onSelectNeighbor?: (neighborId: string) => void;
  onToggleSuperWeapon?: () => void;
  onSelectWeapon?: (weapon: WeaponId) => void;
  onTogglePhoneController?: () => void;
  onTriggerAbility: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
}

const WEAPON_CUE_BADGE: Record<WeaponId, string> = {
  cow: '3× BOUNCE',
  sniper: 'PIERCE',
  bird: '4× FLAP',
  cannon: '3× SPLIT',
  boulder: 'SLAM',
  babzooka: 'ROCKET',
  firework: 'STEER',
  mole: 'DRILL',
  boomerang: 'RETURN',
  magnet: 'VORTEX',
  banana: '5× SPLIT',
  holy: 'CHOIR',
  donkey: 'SKY DROP',
};

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-1';

export function GameHud({
  hud,
  mode,
  localTeam,
  roomCode,
  muted,
  zoomMult,
  panMode,
  abilityChargesLeft,
  phoneControllerOpen = false,
  showOnboardingHint = true,
  onDismissOnboarding,
  onZoomIn,
  onZoomOut,
  onToggleZoom,
  onTogglePanMode,
  onFocusPreset,
  onSelectNeighbor,
  onToggleSuperWeapon,
  onSelectWeapon,
  onTogglePhoneController,
  onTriggerAbility,
  onToggleMute,
  onPause,
  onRestart,
}: GameHudProps) {
  const [showWeaponTip, setShowWeaponTip] = useState(false);
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [maxTurnTimer, setMaxTurnTimer] = useState<number>(() =>
    hud.turnTimer > 0 ? Math.max(hud.turnTimer, 10) : TURN_TIME_LIMIT
  );
  const [isUnlimitedTurn, setIsUnlimitedTurn] = useState<boolean>(() => hud.turnTimer <= 0);
  const turnKeyRef = useRef<string>(`${hud.turnNumber}:${hud.activeTeam}`);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsTouchDevice(
        'ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0
      );
    }
  }, []);

  // Track turn timer ceiling & detect unlimited (turnTimeLimit === 0) turns without flickering ∞ at 0s timeout
  useEffect(() => {
    const turnKey = `${hud.turnNumber}:${hud.activeTeam}`;
    if (turnKey !== turnKeyRef.current) {
      turnKeyRef.current = turnKey;
      if (hud.turnTimer <= 0) {
        setIsUnlimitedTurn(true);
      } else {
        setIsUnlimitedTurn(false);
        setMaxTurnTimer(Math.max(hud.turnTimer, 10));
      }
      return;
    }
    if (hud.turnTimer > 0) {
      if (isUnlimitedTurn) setIsUnlimitedTurn(false);
      if (hud.turnTimer > maxTurnTimer) setMaxTurnTimer(hud.turnTimer);
    }
  }, [hud.turnNumber, hud.activeTeam, hud.turnTimer, isUnlimitedTurn, maxTurnTimer]);

  // Auto-collapse optional weapon tooltip whenever the turn or active neighbor switches
  useEffect(() => {
    setShowWeaponTip(false);
  }, [hud.activeNeighborId, hud.turnNumber]);

  // Auto-dismiss first-turn onboarding once the player has fired their first shot
  useEffect(() => {
    if (hud.turnNumber > 1 || hud.phase === 'flying') {
      setOnboardingDismissed(true);
    }
  }, [hud.turnNumber, hud.phase]);

  const isZoomedIn = zoomMult > 1.03;
  const isMaxZoom = zoomMult >= CAMERA_MAX_ZOOM_MULT - 0.04;

  const canControl =
    hud.phase === 'aiming' &&
    (mode === 'local_pvp' ||
      (mode === 'solo_ai' && hud.activeTeam === 'left') ||
      (mode === 'online' && localTeam === hud.activeTeam));

  const canTapAbility =
    hud.canTriggerAbility &&
    (mode === 'local_pvp' ||
      (mode === 'solo_ai' && hud.activeTeam === 'left') ||
      (mode === 'online' && localTeam === hud.activeTeam));

  const canPickLeft =
    canControl && hud.activeTeam === 'left' && hud.turnOrder === 'pick' && Boolean(onSelectNeighbor);
  const canPickRight =
    canControl && hud.activeTeam === 'right' && hud.turnOrder === 'pick' && Boolean(onSelectNeighbor);

  const activeWeaponSpec = WEAPONS[hud.selectedWeapon];
  const abilityWeaponId = hud.activeProjectileWeapon ?? hud.selectedWeapon;
  const abilityWeaponSpec = WEAPONS[abilityWeaponId];

  const pendingWmd = hud.pendingSuperWeapon?.[hud.activeTeam] ?? null;
  const isSuperWmdShot = pendingWmd !== null && pendingWmd === hud.selectedWeapon;
  const activeTeamNeighbors = hud.activeTeam === 'left' ? hud.leftNeighbors : hud.rightNeighbors;
  const activeNeighbor = activeTeamNeighbors.find((n) => n.id === hud.activeNeighborId);
  const signatureWeapon = activeNeighbor?.signatureWeapon ?? hud.selectedWeapon;

  const canToggleWmd =
    Boolean(pendingWmd) &&
    canControl &&
    Boolean(onToggleSuperWeapon || onSelectWeapon);

  const handleWmdToggle = () => {
    if (onToggleSuperWeapon) {
      onToggleSuperWeapon();
      return;
    }
    if (onSelectWeapon && pendingWmd) {
      onSelectWeapon(isSuperWmdShot ? signatureWeapon : pendingWmd);
    }
  };

  // Visual Wind Bar metrics (-10..+10)
  const windAbs = Math.abs(hud.wind);
  const windCalm = windAbs < 0.4;
  const windDirLabel = windCalm ? '•' : hud.wind > 0 ? '→' : '←';
  const windPct = Math.min(100, Math.round((windAbs / 10) * 100));

  // Turn Timer progress bar metrics (0 from turn start = unlimited)
  const isUnlimitedTimer = hud.turnTimer <= 0 && isUnlimitedTurn;
  const timerRatio = isUnlimitedTimer
    ? 1
    : Math.max(0, Math.min(1, hud.turnTimer / Math.max(1, maxTurnTimer)));
  const isTimerUrgent = !isUnlimitedTimer && hud.turnTimer > 0 && hud.turnTimer <= 6 && hud.phase === 'aiming';

  const leftActive = hud.activeTeam === 'left';
  const rightActive = hud.activeTeam === 'right';
  const leftTurnBadge =
    mode === 'solo_ai' ? 'YOUR TURN' : mode === 'online' ? (localTeam === 'left' ? 'YOUR TURN' : 'ACTIVE') : 'TURN';
  const rightTurnBadge =
    mode === 'solo_ai' ? 'AI TURN' : mode === 'online' ? (localTeam === 'right' ? 'YOUR TURN' : 'ACTIVE') : 'TURN';

  const neutralSpec = hud.neutralStructureId ? NEUTRAL_STRUCTURES[hud.neutralStructureId] : null;
  const isOvercharged = Boolean(hud.overchargeTeam?.[hud.activeTeam]);
  const showFirstTurnHint =
    showOnboardingHint &&
    !onboardingDismissed &&
    canControl &&
    hud.turnNumber === 1 &&
    !canTapAbility;

  const handleFocus = (preset: HudCameraPreset) => {
    if (onFocusPreset) {
      onFocusPreset(preset);
      return;
    }
    if (preset === 'shooter') {
      onToggleZoom();
    } else if (preset === 'overview' && isZoomedIn) {
      onToggleZoom();
    }
  };

  const handleDismissOnboarding = () => {
    setOnboardingDismissed(true);
    onDismissOnboarding?.();
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between safe-hud-insets">
      {/* TOP PERIMETER: 2-row compact layout <820px, single-row >=820px — zero clipping */}
      <div className="flex flex-col gap-1 min-[820px]:gap-1.5 w-full">
        <div className="flex flex-wrap min-[820px]:flex-nowrap items-start justify-between gap-1 min-[820px]:gap-2 w-full">
          {/* Top-Left: Maple House Vitality Plaque */}
          <div
            className={`order-1 pointer-events-auto flex items-center gap-1 sm:gap-1.5 xl:gap-2.5 px-1.5 sm:px-2 xl:px-2.5 py-1 xl:py-1.5 rounded-xl border-2 xl:border-[2.5px] transition-all shrink-0 ${
              leftActive
                ? 'bg-[#fff8eb] border-[#d9483b] ring-2 ring-[#d9483b]/35 shadow-[0_2px_0_#96281e] xl:shadow-[0_3px_0_#96281e]'
                : 'bg-[#f6efe2]/85 border-[#1e293b]/80 shadow-[0_2px_0_#1e293b] opacity-90'
            }`}
          >
            <div className="flex flex-col">
              <div className="flex items-center gap-1">
                <span className="font-display text-[11px] xl:text-sm font-extrabold text-[#b9382c] leading-tight whitespace-nowrap">
                  <span className="xl:hidden">Maple</span>
                  <span className="hidden xl:inline">{TEAM_META.left.name}</span>
                </span>
                {leftActive && (
                  <span className="px-1 py-0.5 rounded bg-[#d9483b] text-white font-display text-[7px] sm:text-[8px] font-black tracking-wide leading-none whitespace-nowrap">
                    {leftTurnBadge}
                  </span>
                )}
              </div>
              <span className="font-mono-num text-[9px] xl:text-[10px] font-bold text-slate-600 leading-tight whitespace-nowrap">
                <span className="hidden xl:inline">{hud.leftMapName} · </span>
                {hud.leftIntegrityPct}%
                {canPickLeft && (
                  <span className="hidden sm:inline text-amber-700 font-extrabold"> · Pick</span>
                )}
              </span>
            </div>
            <div className="flex items-center gap-0.5 xl:gap-1">
              {hud.leftNeighbors.map((n) => (
                <VitalityPip
                  key={n.id}
                  name={n.name}
                  weaponLabel={WEAPONS[n.signatureWeapon].name}
                  isActive={n.id === hud.activeNeighborId}
                  hp={n.hp}
                  maxHp={n.maxHp}
                  alive={n.alive}
                  shieldHp={n.shieldHp}
                  teamColor={TEAM_META.left.primary}
                  selectable={canPickLeft}
                  onClick={canPickLeft ? () => onSelectNeighbor?.(n.id) : undefined}
                />
              ))}
            </div>
          </div>

          {/* Top-Center: Active Turn, Signature Weapon, W.M.D. Toggle, Visual Wind Bar & Timer Progress */}
          <div className="order-3 min-[820px]:order-2 w-full min-[820px]:w-auto flex flex-col items-center gap-1 min-w-0">
            <div className="pointer-events-auto max-w-full flex items-center justify-center gap-1.5 sm:gap-2 xl:gap-2.5 px-2 xl:px-3 py-1 xl:py-1.5 rounded-xl bg-[#fff8eb] border-2 xl:border-[2.5px] border-[#1e293b] shadow-[0_2px_0_#1e293b] xl:shadow-[0_3px_0_#1e293b]">
              {/* Turn & Active Neighbor */}
              <div className="flex flex-col items-start min-w-0">
                <span className="text-[8px] xl:text-[10px] font-bold uppercase tracking-wider text-slate-500 leading-none whitespace-nowrap">
                  T{hud.turnNumber}
                  {hud.mirrorMode ? ' · MIRROR' : ''}
                  {hud.worldSeed ? ` · ${hud.worldSeed}` : ''}
                  {roomCode ? ` · ${roomCode}` : ''}
                </span>
                <span
                  className="font-display text-[11px] xl:text-sm font-extrabold leading-tight truncate max-w-[100px] sm:max-w-[140px] xl:max-w-none"
                  style={{ color: TEAM_META[hud.activeTeam].primary }}
                >
                  {hud.activeNeighborName}
                </span>
              </div>

              <div className="h-5 xl:h-6 w-px bg-slate-300 shrink-0" aria-hidden="true" />

              {/* Active Signature Weapon + Pre-Fire Ability Cue + W.M.D. Toggle */}
              <div
                data-testid="active-weapon-card"
                aria-label={`Active weapon: ${activeWeaponSpec.name} (${hud.activeNeighborName})`}
                className={`flex items-center gap-1 xl:gap-1.5 shrink-0 ${
                  isSuperWmdShot
                    ? 'px-1.5 py-0.5 rounded-lg bg-amber-100 border border-amber-500'
                    : ''
                }`}
              >
                <div
                  className={`w-5 h-5 xl:w-7 xl:h-7 rounded-md xl:rounded-lg flex items-center justify-center shrink-0 ${
                    isSuperWmdShot ? 'bg-amber-500' : 'bg-[#1e293b]'
                  }`}
                >
                  <WeaponIcon weapon={hud.selectedWeapon} className="w-3.5 h-3.5 xl:w-5 xl:h-5 shrink-0" />
                </div>
                <div className="flex flex-col items-start leading-none">
                  <span className="font-display text-[11px] xl:text-sm font-extrabold text-slate-900 leading-tight whitespace-nowrap">
                    <span className="xl:hidden">{activeWeaponSpec.shortName}</span>
                    <span className="hidden xl:inline">{activeWeaponSpec.name}</span>
                  </span>
                  <span
                    className="hidden sm:inline font-mono-num text-[8px] xl:text-[9px] font-extrabold uppercase tracking-tight leading-none mt-0.5"
                    style={{ color: activeWeaponSpec.accentColor }}
                  >
                    {WEAPON_CUE_BADGE[hud.selectedWeapon]}
                  </span>
                </div>

                {/* W.M.D. Armed Toggle Pill */}
                {pendingWmd &&
                  (canToggleWmd ? (
                    <button
                      type="button"
                      data-testid="wmd-toggle-btn"
                      title={
                        isSuperWmdShot
                          ? `Switch back to ${WEAPONS[signatureWeapon].name}`
                          : `Arm W.M.D.: ${WEAPONS[pendingWmd].name}`
                      }
                      onClick={(e) => {
                        e.currentTarget.blur();
                        handleWmdToggle();
                      }}
                      className={`px-1.5 py-0.5 rounded-md border font-mono-num text-[8px] xl:text-[9px] font-black tracking-tight leading-none cursor-pointer transition-colors ${FOCUS_RING} ${
                        isSuperWmdShot
                          ? 'bg-amber-500 hover:bg-amber-400 text-[#0f172a] border-[#0f172a]'
                          : 'bg-[#0f172a] hover:bg-slate-800 text-amber-300 border-amber-400 animate-pulse'
                      }`}
                    >
                      {isSuperWmdShot ? 'W.M.D. ON' : 'ARM W.M.D.'}
                    </button>
                  ) : isSuperWmdShot ? (
                    <span className="px-1 py-0.5 rounded bg-amber-500 text-[#0f172a] font-mono-num text-[8px] xl:text-[9px] font-black tracking-tight leading-none">
                      W.M.D.
                    </span>
                  ) : null)}

                <button
                  type="button"
                  aria-label="Weapon info"
                  aria-expanded={showWeaponTip}
                  title={activeWeaponSpec.role}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setShowWeaponTip((v) => !v);
                  }}
                  className={`w-4 h-4 xl:w-5 xl:h-5 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${FOCUS_RING} ${
                    showWeaponTip
                      ? 'bg-[#1e293b] text-[#fff8eb]'
                      : 'bg-slate-200/90 hover:bg-slate-300 text-slate-700'
                  }`}
                >
                  <Info className="w-2.5 h-2.5 xl:w-3 xl:h-3" />
                </button>
              </div>

              <div className="h-5 xl:h-6 w-px bg-slate-300 shrink-0" aria-hidden="true" />

              {/* Visual Wind Bar Gauge */}
              <div className="flex flex-col items-center shrink-0 min-w-[46px] xl:min-w-[58px]">
                <span className="font-mono-num text-[10px] xl:text-xs font-extrabold text-slate-900 leading-tight whitespace-nowrap">
                  {windCalm ? 'CALM' : `${windDirLabel} ${windAbs.toFixed(1)}`}
                </span>
                <div
                  className="relative w-11 xl:w-14 h-1.5 rounded-full bg-slate-200 border border-slate-400/70 overflow-hidden mt-0.5"
                  aria-label={`Wind ${windCalm ? 'calm' : `${hud.wind > 0 ? 'right' : 'left'} ${windAbs.toFixed(1)}`}`}
                >
                  <div className="absolute inset-y-0 left-1/2 w-px bg-slate-500/70" />
                  {!windCalm && (
                    <div
                      className="absolute inset-y-0 rounded-full transition-all duration-300"
                      style={{
                        left: hud.wind > 0 ? '50%' : `${50 - windPct * 0.5}%`,
                        width: `${Math.max(8, windPct * 0.5)}%`,
                        backgroundColor: hud.wind > 0 ? '#f59e0b' : '#0ea5e9',
                      }}
                    />
                  )}
                </div>
              </div>

              <div className="h-5 xl:h-6 w-px bg-slate-300 shrink-0" aria-hidden="true" />

              {/* Turn Timer + Live Progress Bar */}
              <div className="flex flex-col items-center min-w-[28px] xl:min-w-[36px] shrink-0">
                <span
                  className={`font-mono-num text-[11px] xl:text-sm font-extrabold leading-tight ${
                    isTimerUrgent ? 'text-red-600 animate-pulse' : 'text-slate-900'
                  }`}
                >
                  {isUnlimitedTimer ? '∞' : `${hud.turnTimer}s`}
                </span>
                <div className="w-7 xl:w-9 h-1.5 rounded-full bg-slate-200 overflow-hidden mt-0.5">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isUnlimitedTimer
                        ? 'bg-emerald-500'
                        : isTimerUrgent
                          ? 'bg-red-600'
                          : timerRatio < 0.45
                            ? 'bg-amber-500'
                            : 'bg-slate-700'
                    }`}
                    style={{ width: `${Math.round(timerRatio * 100)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Compact Status Badges Row: Sudden Death, Overcharge, Active Anomaly, Neutral Structure */}
            {(hud.suddenDeathActive || isOvercharged || hud.activeAnomaly || (neutralSpec && hud.turnNumber <= 2)) && (
              <div className="flex flex-wrap items-center justify-center gap-1">
                {hud.suddenDeathActive && (
                  <div
                    data-testid="sudden-death-pill"
                    className="pointer-events-auto flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-700 text-white border-2 border-[#0f172a] shadow-xs text-[10px] font-black tracking-wide whitespace-nowrap animate-pulse"
                  >
                    <Skull className="w-3 h-3 shrink-0" />
                    <span>SUDDEN DEATH · LV {hud.suddenDeathLevel ?? 1}</span>
                  </div>
                )}

                {isOvercharged && (
                  <div
                    data-testid="overcharge-pill"
                    className="pointer-events-auto flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400 text-[#0f172a] border-2 border-[#0f172a] shadow-xs text-[10px] font-black tracking-wide whitespace-nowrap"
                  >
                    <Flame className="w-3 h-3 shrink-0 text-red-600" />
                    <span>OVERCHARGE +40%</span>
                  </div>
                )}

                {hud.activeAnomaly && (
                  <div
                    data-testid="active-anomaly-pill"
                    title={hud.activeAnomaly.tagline}
                    className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#0f172a]/90 text-white border-2 shadow-xs text-[10px] xl:text-xs font-extrabold tracking-wide whitespace-nowrap"
                    style={{ borderColor: hud.activeAnomaly.accentColor }}
                  >
                    <Sparkles className="w-3 h-3 shrink-0" style={{ color: hud.activeAnomaly.accentColor }} />
                    <span>{hud.activeAnomaly.name}</span>
                    <span className="font-mono-num opacity-80">· {hud.activeAnomaly.turnsLeft}T</span>
                  </div>
                )}

                {neutralSpec && hud.turnNumber <= 2 && (
                  <div className="pointer-events-auto hidden sm:flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#fff8eb]/95 text-slate-800 border border-[#1e293b] text-[10px] font-bold whitespace-nowrap">
                    <Sparkles className="w-2.5 h-2.5 text-amber-600 shrink-0" />
                    <span>Center: {neutralSpec.name}</span>
                  </div>
                )}
              </div>
            )}

            {/* Optional on-demand weapon tip popover — hidden by default */}
            {showWeaponTip && (
              <div
                role="tooltip"
                className="pointer-events-auto max-w-xs sm:max-w-md px-3 py-1.5 rounded-xl bg-[#1e293b]/95 text-[#fff8eb] border-2 border-[#fff8eb]/25 shadow-md text-[11px] sm:text-xs font-semibold text-center leading-snug"
              >
                <span className="font-extrabold text-amber-300">{activeWeaponSpec.name}:</span>{' '}
                {activeWeaponSpec.role}
              </div>
            )}

            {mode === 'online' && localTeam && (
              <span className="text-[11px] font-bold text-white hud-text-stroke-sm">
                You play for {TEAM_META[localTeam].name}
                {hud.activeTeam === localTeam && hud.phase === 'aiming' ? ' — Your Shot!' : ''}
              </span>
            )}
          </div>

          {/* Top-Right: Oak House Plaque + Square Utility Controls */}
          <div className="order-2 min-[820px]:order-3 flex items-start gap-1 xl:gap-2 shrink-0">
            <div
              className={`pointer-events-auto flex items-center gap-1 sm:gap-1.5 xl:gap-2.5 px-1.5 sm:px-2 xl:px-2.5 py-1 xl:py-1.5 rounded-xl border-2 xl:border-[2.5px] transition-all ${
                rightActive
                  ? 'bg-[#fff8eb] border-[#2563eb] ring-2 ring-[#2563eb]/35 shadow-[0_2px_0_#1d4094] xl:shadow-[0_3px_0_#1d4094]'
                  : 'bg-[#f6efe2]/85 border-[#1e293b]/80 shadow-[0_2px_0_#1e293b] opacity-90'
              }`}
            >
              <div className="flex items-center gap-0.5 xl:gap-1">
                {hud.rightNeighbors.map((n) => (
                  <VitalityPip
                    key={n.id}
                    name={n.name}
                    weaponLabel={WEAPONS[n.signatureWeapon].name}
                    isActive={n.id === hud.activeNeighborId}
                    hp={n.hp}
                    maxHp={n.maxHp}
                    alive={n.alive}
                    shieldHp={n.shieldHp}
                    teamColor={TEAM_META.right.primary}
                    selectable={canPickRight}
                    onClick={canPickRight ? () => onSelectNeighbor?.(n.id) : undefined}
                  />
                ))}
              </div>
              <div className="flex flex-col items-end">
                <div className="flex items-center gap-1">
                  {rightActive && (
                    <span className="px-1 py-0.5 rounded bg-[#2563eb] text-white font-display text-[7px] sm:text-[8px] font-black tracking-wide leading-none whitespace-nowrap">
                      {rightTurnBadge}
                    </span>
                  )}
                  <span className="font-display text-[11px] xl:text-sm font-extrabold text-[#2563eb] leading-tight whitespace-nowrap">
                    <span className="xl:hidden">Oak</span>
                    <span className="hidden xl:inline">{TEAM_META.right.name}</span>
                  </span>
                </div>
                <span className="font-mono-num text-[9px] xl:text-[10px] font-bold text-slate-600 leading-tight whitespace-nowrap">
                  <span className="hidden xl:inline">{hud.rightMapName} · </span>
                  {hud.rightIntegrityPct}%
                  {canPickRight && (
                    <span className="hidden sm:inline text-amber-700 font-extrabold"> · Pick</span>
                  )}
                </span>
              </div>
            </div>

            {/* Utility Icon Buttons: Mute [M], Pause [P], Restart [R] */}
            <div className="pointer-events-auto flex items-center gap-1 xl:gap-1.5">
              <button
                type="button"
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                title="Mute (M)"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                className={`w-7 h-7 xl:w-10 xl:h-10 rounded-lg xl:rounded-xl bg-[#fff8eb] hover:bg-[#f6e7cb] border-2 xl:border-[2.5px] border-[#1e293b] shadow-[0_2px_0_#1e293b] xl:shadow-[0_3px_0_#1e293b] flex items-center justify-center text-slate-900 cursor-pointer active:translate-y-0.5 ${FOCUS_RING}`}
              >
                {muted ? (
                  <VolumeX className="w-3.5 h-3.5 xl:w-4 xl:h-4" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 xl:w-4 xl:h-4" />
                )}
              </button>

              <button
                type="button"
                aria-label="Pause game"
                title="Pause (P / Esc)"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onPause();
                }}
                className={`w-7 h-7 xl:w-10 xl:h-10 rounded-lg xl:rounded-xl bg-[#fff8eb] hover:bg-[#f6e7cb] border-2 xl:border-[2.5px] border-[#1e293b] shadow-[0_2px_0_#1e293b] xl:shadow-[0_3px_0_#1e293b] flex items-center justify-center text-slate-900 cursor-pointer active:translate-y-0.5 ${FOCUS_RING}`}
              >
                <Pause className="w-3.5 h-3.5 xl:w-4 xl:h-4" />
              </button>

              {mode !== 'online' && (
                <button
                  type="button"
                  aria-label="Restart match"
                  title="Restart (R)"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onRestart();
                  }}
                  className={`w-7 h-7 xl:w-10 xl:h-10 rounded-lg xl:rounded-xl bg-[#fff8eb] hover:bg-[#f6e7cb] border-2 xl:border-[2.5px] border-[#1e293b] shadow-[0_2px_0_#1e293b] xl:shadow-[0_3px_0_#1e293b] flex items-center justify-center text-slate-900 cursor-pointer active:translate-y-0.5 ${FOCUS_RING}`}
                >
                  <RotateCcw className="w-3.5 h-3.5 xl:w-4 xl:h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Spring-Animated Top-Center Turn Callout Card (sits cleanly below top HUD, never blocks sky arcs) */}
        <div className="flex justify-center w-full pointer-events-none min-h-0">
          <AnimatePresence mode="wait">
            {hud.bannerText && (
              <motion.div
                key={`${hud.turnNumber}-${hud.bannerText}`}
                initial={{ opacity: 0, y: -14, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 420, damping: 28, mass: 0.7 }}
                className="flex items-center gap-2 px-3 sm:px-4 py-1 sm:py-1.5 rounded-2xl bg-[#0f172a]/92 text-white border-2 border-[#fff8eb]/80 shadow-[0_4px_12px_rgba(15,23,42,0.38)]"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0 ring-2 ring-white/50"
                  style={{ backgroundColor: TEAM_META[hud.activeTeam].primary }}
                />
                <div className="w-5 h-5 rounded-md bg-white/15 flex items-center justify-center shrink-0">
                  <WeaponIcon weapon={hud.selectedWeapon} className="w-4 h-4" />
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="font-display text-xs sm:text-sm xl:text-base font-extrabold tracking-tight whitespace-nowrap">
                    {hud.bannerText}
                  </span>
                  <span className="hidden sm:inline text-[11px] font-bold text-amber-300 whitespace-nowrap">
                    · {hud.activeNeighborName} ({activeWeaponSpec.shortName})
                  </span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* BOTTOM PERIMETER: Mid-Air Special Action / First-Turn Onboarding + Camera Focus Dock */}
      <div className="flex flex-col items-center gap-1.5 w-full pointer-events-none">
        {/* Bottom-Center: Mid-Air Special Ability Button OR First-Turn Onboarding Toast */}
        <AnimatePresence>
          {canTapAbility && abilityWeaponSpec.abilityHint && (
            <motion.button
              key="ability-btn"
              type="button"
              initial={{ opacity: 0, y: 16, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 460, damping: 26 }}
              onClick={(e) => {
                e.currentTarget.blur();
                onTriggerAbility();
              }}
              className={`pointer-events-auto flex items-center gap-2 font-display px-4 sm:px-5 py-2 sm:py-2.5 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-[#0f172a] font-extrabold text-xs sm:text-sm xl:text-base border-[2.5px] border-[#0f172a] shadow-[0_4px_0_#0f172a] cursor-pointer active:translate-y-0.5 ${FOCUS_RING}`}
            >
              <Zap className="w-4 h-4 fill-current shrink-0" />
              <span>{abilityWeaponSpec.abilityHint}</span>
              {abilityChargesLeft != null && abilityChargesLeft > 0 && (
                <span className="flex items-center gap-1 ml-1 px-1.5 py-0.5 rounded-md bg-[#0f172a] text-amber-300 font-mono-num text-[10px] font-extrabold">
                  <span className="flex items-center gap-0.5" aria-hidden="true">
                    {Array.from({ length: Math.min(5, abilityChargesLeft) }).map((_, idx) => (
                      <span key={idx} className="w-1.5 h-1.5 rounded-full bg-sky-400" />
                    ))}
                  </span>
                  <span>{abilityChargesLeft} left</span>
                </span>
              )}
            </motion.button>
          )}

          {showFirstTurnHint && (
            <motion.div
              key="onboarding-toast"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0f172a]/90 text-[#fff8eb] border-2 border-amber-400/80 shadow-md text-[11px] sm:text-xs font-bold"
            >
              <span>
                {isTouchDevice
                  ? 'Drag anywhere to pull slingshot · Release to fire · Tap mid-air for specials'
                  : 'Drag anywhere to pull slingshot · Release to fire · F/E/O Camera · Space Special'}
              </span>
              <button
                type="button"
                aria-label="Dismiss tip"
                onClick={handleDismissOnboarding}
                className={`w-5 h-5 rounded-md bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0 ${FOCUS_RING}`}
              >
                <X className="w-3 h-3" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Bottom-Right: Camera Focus Presets + Pan + Zoom Stepper + Optional Mobile Touch Pad Toggle */}
        <div className="flex items-end justify-end w-full pointer-events-none">
          <div
            data-testid="zoom-controls"
            className="pointer-events-auto flex items-center gap-1 p-1 rounded-xl bg-[#fff8eb] border-2 xl:border-[2.5px] border-[#1e293b] shadow-[0_2px_0_#1e293b] xl:shadow-[0_3px_0_#1e293b]"
          >
            {/* 1-Click Camera Focus Presets: Shooter (F), Enemy (E), Full Map (O) */}
            <button
              type="button"
              aria-label="Focus active shooter"
              title="Focus Shooter (F)"
              onClick={(e) => {
                e.currentTarget.blur();
                handleFocus('shooter');
              }}
              className={`h-7 xl:h-8 px-1.5 xl:px-2 rounded-lg bg-[#f6efe2] hover:bg-[#f6e7cb] text-slate-900 flex items-center gap-1 text-[10px] xl:text-xs font-display font-extrabold cursor-pointer active:translate-y-0.5 ${FOCUS_RING}`}
            >
              <Crosshair className="w-3.5 h-3.5 text-[#d9483b] shrink-0" />
              <span className="hidden sm:inline">Shooter</span>
            </button>

            <button
              type="button"
              aria-label="Inspect enemy house"
              title="Inspect Enemy House (E)"
              onClick={(e) => {
                e.currentTarget.blur();
                handleFocus('enemy');
              }}
              className={`h-7 xl:h-8 px-1.5 xl:px-2 rounded-lg bg-[#f6efe2] hover:bg-[#f6e7cb] text-slate-900 flex items-center gap-1 text-[10px] xl:text-xs font-display font-extrabold cursor-pointer active:translate-y-0.5 ${FOCUS_RING}`}
            >
              <Target className="w-3.5 h-3.5 text-[#2563eb] shrink-0" />
              <span className="hidden sm:inline">Enemy</span>
            </button>

            <button
              type="button"
              aria-label="Overview full map"
              title="Full Map Overview (O)"
              onClick={(e) => {
                e.currentTarget.blur();
                handleFocus('overview');
              }}
              className={`h-7 xl:h-8 px-1.5 xl:px-2 rounded-lg bg-[#f6efe2] hover:bg-[#f6e7cb] text-slate-900 flex items-center gap-1 text-[10px] xl:text-xs font-display font-extrabold cursor-pointer active:translate-y-0.5 ${FOCUS_RING}`}
            >
              <MapIcon className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span className="hidden sm:inline">Map</span>
            </button>

            <div className="h-5 w-px bg-slate-300 mx-0.5" aria-hidden="true" />

            {/* Pan Hand Mode (H) — always discoverable */}
            <button
              type="button"
              aria-label={panMode ? 'Switch back to slingshot aim' : 'Pan camera mode'}
              aria-pressed={panMode}
              title={
                panMode
                  ? 'Pan Mode ON (H) · Click to Aim'
                  : 'Pan Camera (H) · or Right-Drag / Shift-Drag'
              }
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePanMode();
              }}
              className={`h-7 xl:h-8 px-1.5 xl:px-2 rounded-lg border-2 border-[#1e293b] flex items-center gap-1 text-[10px] xl:text-xs font-display font-extrabold cursor-pointer active:translate-y-0.5 transition-colors ${FOCUS_RING} ${
                panMode
                  ? 'bg-[#f59e0b] text-[#0f172a]'
                  : 'bg-[#f6efe2] hover:bg-[#f6e7cb] text-slate-800'
              }`}
            >
              <Hand className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">{panMode ? 'Panning' : 'Pan'}</span>
            </button>

            <button
              type="button"
              aria-label="Zoom out"
              title="Zoom Out (-)"
              disabled={!isZoomedIn}
              onClick={(e) => {
                e.currentTarget.blur();
                onZoomOut();
              }}
              className={`w-7 h-7 xl:w-8 xl:h-8 rounded-lg bg-[#f6efe2] hover:bg-[#f6e7cb] disabled:opacity-40 disabled:pointer-events-none text-slate-900 flex items-center justify-center cursor-pointer active:translate-y-0.5 ${FOCUS_RING}`}
            >
              <ZoomOut className="w-3.5 h-3.5 xl:w-4 xl:h-4" />
            </button>

            <button
              type="button"
              data-testid="zoom-readout"
              aria-label={isZoomedIn ? 'Reset zoom to fit arena' : 'Zoom in close-up'}
              title={isZoomedIn ? 'Reset to Full View (0 or Z)' : 'Quick Close-Up (Z)'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleZoom();
              }}
              className={`h-7 xl:h-8 min-w-[42px] xl:min-w-[48px] px-1.5 rounded-lg font-mono-num text-[10px] xl:text-xs font-extrabold cursor-pointer active:translate-y-0.5 transition-colors ${FOCUS_RING} ${
                isZoomedIn
                  ? 'bg-[#1e293b] text-[#fff8eb] hover:bg-slate-800'
                  : 'bg-[#f6efe2] text-slate-900 hover:bg-[#f6e7cb]'
              }`}
            >
              {zoomMult.toFixed(1)}x
            </button>

            <button
              type="button"
              aria-label="Zoom in"
              title="Zoom In (+ or Scroll)"
              disabled={isMaxZoom}
              onClick={(e) => {
                e.currentTarget.blur();
                onZoomIn();
              }}
              className={`w-7 h-7 xl:w-8 xl:h-8 rounded-lg bg-[#f6efe2] hover:bg-[#f6e7cb] disabled:opacity-40 disabled:pointer-events-none text-slate-900 flex items-center justify-center cursor-pointer active:translate-y-0.5 ${FOCUS_RING}`}
            >
              <ZoomIn className="w-3.5 h-3.5 xl:w-4 xl:h-4" />
            </button>

            {/* Optional Mobile Touch Controller Toggle */}
            {onTogglePhoneController && (
              <button
                type="button"
                aria-label={phoneControllerOpen ? 'Hide touch controller' : 'Show touch controller'}
                aria-pressed={phoneControllerOpen}
                title="Touch Controller Pad"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTogglePhoneController();
                }}
                className={`h-7 xl:h-8 px-1.5 rounded-lg border-2 border-[#1e293b] flex items-center gap-1 text-[10px] font-display font-extrabold cursor-pointer active:translate-y-0.5 transition-colors ${FOCUS_RING} ${
                  isTouchDevice ? '' : 'md:hidden'
                } ${
                  phoneControllerOpen
                    ? 'bg-[#2563eb] text-white'
                    : 'bg-[#f6efe2] hover:bg-[#f6e7cb] text-slate-800'
                }`}
              >
                <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
