import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Gamepad2, Zap } from 'lucide-react';
import { MAX_PULL_DISTANCE, MIN_PULL_DISTANCE, TEAM_META, WEAPONS } from '../game/constants';
import type { HudSnapshot, TeamId, Vec2, WeaponId } from '../game/types';
import { WeaponIcon } from './GameIcons';

export function triggerHaptic(pattern: number | number[]): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore restricted haptic contexts
    }
  }
}

export interface PhoneControllerOverlayProps {
  hud: HudSnapshot;
  canControl: boolean;
  canTriggerAbility: boolean;
  localTeam: TeamId | null;
  abilityChargesLeft?: number | null;
  onAimChange: (pull: Vec2 | null) => void;
  onFireShot: (pull: Vec2) => void;
  onTriggerAbility: () => void;
  onSelectNeighbor?: (neighborId: string) => void;
  onExitController: () => void;
}

/**
 * AirConsole-style high-contrast smartphone controller cockpit:
 * - High-contrast Maple (Red) / Oak (Blue) team identity
 * - Ergonomic collapsible slingshot touch pad with synchronous pullRef + haptic stretch notches
 * - Unmistakable full-width TRIGGER ABILITY button using activeProjectileWeapon (W.M.D.-safe)
 * - Pick-Your-Neighbor selector strip when turnOrder === 'pick'
 */
export function PhoneControllerOverlay({
  hud,
  canControl,
  canTriggerAbility,
  localTeam,
  abilityChargesLeft,
  onAimChange,
  onFireShot,
  onTriggerAbility,
  onSelectNeighbor,
  onExitController,
}: PhoneControllerOverlayProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const pullRef = useRef<Vec2>({ x: 0, y: 0 });
  const lastNotchRef = useRef(0);
  const [pull, setPull] = useState<Vec2>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const onAimChangeRef = useRef(onAimChange);
  onAimChangeRef.current = onAimChange;

  // Cancel any in-flight pad drag immediately if control is lost or the turn/active shooter switches
  useEffect(() => {
    if (dragStartRef.current !== null) {
      dragStartRef.current = null;
      pullRef.current = { x: 0, y: 0 };
      setDragging(false);
      setPull({ x: 0, y: 0 });
      onAimChangeRef.current(null);
    }
  }, [canControl, hud.turnNumber, hud.activeNeighborId]);

  const displayTeam: TeamId = localTeam ?? hud.activeTeam;
  const meta = TEAM_META[displayTeam];
  const activeWeaponId: WeaponId =
    canTriggerAbility && hud.activeProjectileWeapon ? hud.activeProjectileWeapon : hud.selectedWeapon;
  const weaponSpec = WEAPONS[activeWeaponId];
  const myNeighbors = displayTeam === 'left' ? hud.leftNeighbors : hud.rightNeighbors;
  const canPickNeighbor = canControl && hud.turnOrder === 'pick' && Boolean(onSelectNeighbor);

  const pullMag = Math.hypot(pull.x, pull.y);
  const powerPct = Math.round(Math.min(1, pullMag / MAX_PULL_DISTANCE) * 100);
  const launchAngleDeg =
    pullMag >= MIN_PULL_DISTANCE
      ? Math.round((Math.atan2(pull.y, Math.abs(pull.x) || 1) * 180) / Math.PI)
      : 0;

  const resetPull = (notifyCancel: boolean) => {
    dragStartRef.current = null;
    pullRef.current = { x: 0, y: 0 };
    setDragging(false);
    setPull({ x: 0, y: 0 });
    if (notifyCancel) {
      onAimChange(null);
    }
  };

  const handlePadDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canControl) return;
    const pad = padRef.current;
    if (!pad) return;
    pad.setPointerCapture(e.pointerId);
    dragStartRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    pullRef.current = { x: 0, y: 0 };
    lastNotchRef.current = 0;
    setDragging(true);
    setPull({ x: 0, y: 0 });
    triggerHaptic(10);
  };

  const handlePadMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    if (!start || start.id !== e.pointerId) return;
    const scale = 1.65;
    let dx = (e.clientX - start.x) * scale;
    let dy = (e.clientY - start.y) * scale;
    const mag = Math.hypot(dx, dy);
    if (mag > MAX_PULL_DISTANCE) {
      dx = (dx / mag) * MAX_PULL_DISTANCE;
      dy = (dy / mag) * MAX_PULL_DISTANCE;
    }
    const nextPull: Vec2 = { x: dx, y: dy };
    pullRef.current = nextPull;
    setPull(nextPull);
    onAimChange(nextPull);

    const notch = Math.floor((Math.min(mag, MAX_PULL_DISTANCE) / MAX_PULL_DISTANCE) * 4);
    if (notch > lastNotchRef.current) {
      lastNotchRef.current = notch;
      triggerHaptic(8);
    }
  };

  const handlePadUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    if (!start || start.id !== e.pointerId) return;
    const latestPull = pullRef.current;
    resetPull(false);

    if (Math.hypot(latestPull.x, latestPull.y) >= MIN_PULL_DISTANCE) {
      triggerHaptic(24);
      onFireShot(latestPull);
    } else {
      onAimChange(null);
    }
  };

  const handlePadCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    if (!start || start.id !== e.pointerId) return;
    // Cancelled gestures must NEVER fire a shot
    resetPull(true);
  };

  const showAbilityTrigger = canTriggerAbility && Boolean(weaponSpec.abilityHint);

  return (
    <div className="fixed inset-x-0 bottom-0 z-20 pointer-events-none flex flex-col items-center px-2.5 pb-2 safe-hud-insets">
      <div
        className="pointer-events-auto w-full max-w-sm rounded-2xl border-[2.5px] border-[#0f172a] shadow-[0_5px_0_#0f172a] overflow-hidden"
        style={{ backgroundColor: '#fff8eb' }}
      >
        {/* Compact High-Contrast Team Header Strip */}
        <div
          className="flex items-center justify-between gap-2 px-3 py-1.5 text-white border-b-2 border-[#0f172a]"
          style={{ backgroundColor: meta.primary }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <Gamepad2 className="w-4 h-4 shrink-0" />
            <span className="font-display text-xs sm:text-sm font-extrabold truncate">
              {meta.shortName} · {hud.activeNeighborName}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              aria-label={collapsed ? 'Expand touch pad' : 'Collapse touch pad'}
              onClick={() => setCollapsed((v) => !v)}
              className="w-6 h-6 rounded-lg bg-[#0f172a]/55 hover:bg-[#0f172a]/85 text-white flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={onExitController}
              className="px-2 py-0.5 rounded-lg bg-[#0f172a]/80 hover:bg-[#0f172a] text-white text-[11px] font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              Hide
            </button>
          </div>
        </div>

        {/* Always show TRIGGER ABILITY even if pad is collapsed! */}
        {collapsed && !showAbilityTrigger ? null : (
          <div className="p-2.5 flex flex-col gap-2">
            {!collapsed && (
              <>
                {/* Compact Weapon Tip Badge */}
                <div className="flex items-center gap-2 px-2 py-1 rounded-xl bg-[#f6e7cb] border-2 border-[#1e293b]/70">
                  <div className="w-7 h-7 rounded-lg bg-[#1e293b] flex items-center justify-center shrink-0">
                    <WeaponIcon weapon={activeWeaponId} className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-display text-xs font-extrabold text-slate-900 leading-tight">
                      {weaponSpec.name}
                    </div>
                    <div className="text-[10px] font-semibold text-slate-700 leading-snug truncate">
                      {weaponSpec.role}
                    </div>
                  </div>
                </div>

                {/* Pick-Your-Neighbor Strip (when Pick mode is enabled) */}
                {canPickNeighbor && (
                  <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                    {myNeighbors
                      .filter((n) => n.alive)
                      .map((n) => {
                        const active = n.id === hud.activeNeighborId;
                        return (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              triggerHaptic(12);
                              onSelectNeighbor?.(n.id);
                            }}
                            className={`flex items-center gap-1 px-2 py-1 rounded-lg border-2 text-[11px] font-bold whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                              active
                                ? 'bg-amber-400 text-[#0f172a] border-[#0f172a]'
                                : 'bg-white text-slate-800 border-slate-400'
                            }`}
                          >
                            <WeaponIcon weapon={n.signatureWeapon} className="w-3.5 h-3.5" />
                            <span>{n.name.split(' ')[0]}</span>
                          </button>
                        );
                      })}
                  </div>
                )}
              </>
            )}

            {/* HUGE UNMISTAKABLE TRIGGER ABILITY BUTTON during Flight OR Compact Slingshot Pad during Aiming */}
            {showAbilityTrigger ? (
              <button
                type="button"
                data-testid="phone-trigger-ability-btn"
                onClick={() => {
                  triggerHaptic([18, 12, 26]);
                  onTriggerAbility();
                }}
                className="w-full py-3.5 px-4 rounded-xl bg-[#f59e0b] hover:bg-[#d97706] active:translate-y-0.5 text-[#0f172a] border-[2.5px] border-[#0f172a] shadow-[0_4px_0_#0f172a] flex flex-col items-center justify-center gap-0.5 cursor-pointer animate-pulse focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
              >
                <div className="flex items-center gap-2 font-display text-lg font-black tracking-tight">
                  <Zap className="w-5 h-5 fill-current" />
                  TRIGGER ABILITY!
                  {abilityChargesLeft != null && abilityChargesLeft > 1 && (
                    <span className="px-1.5 py-0.5 rounded-md bg-[#0f172a] text-amber-300 font-mono-num text-xs">
                      {abilityChargesLeft}×
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-extrabold uppercase tracking-wider opacity-90">
                  {weaponSpec.abilityHint}
                </span>
              </button>
            ) : (
              <div
                ref={padRef}
                onPointerDown={handlePadDown}
                onPointerMove={handlePadMove}
                onPointerUp={handlePadUp}
                onPointerCancel={handlePadCancel}
                className={`relative h-24 sm:h-28 rounded-xl border-[2.5px] border-[#0f172a] touch-none select-none flex flex-col items-center justify-center transition-colors ${
                  canControl
                    ? dragging
                      ? 'bg-amber-100 cursor-grabbing'
                      : 'bg-white cursor-grab'
                    : 'bg-slate-200 opacity-75'
                }`}
              >
                {canControl ? (
                  dragging ? (
                    <>
                      <span className="font-mono-num text-xl font-black text-slate-900">
                        {powerPct}% · {launchAngleDeg}°
                      </span>
                      <span className="text-[11px] font-bold text-slate-600 mt-0.5">
                        Release to Fire {weaponSpec.shortName}!
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="font-display text-sm sm:text-base font-extrabold text-slate-900">
                        Pull Back &amp; Release Here
                      </span>
                      <span className="text-[10px] font-semibold text-slate-500 mt-0.5">
                        Slingshot Touch Pad · Haptics Enabled
                      </span>
                    </>
                  )
                ) : (
                  <span className="font-display text-xs sm:text-sm font-bold text-slate-600">
                    {hud.phase === 'flying' || hud.phase === 'settling'
                      ? 'Projectile in Action...'
                      : `Waiting for ${TEAM_META[hud.activeTeam].name}...`}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
