import { CalendarDays, Dices, Flame, FlipHorizontal2, Map, SlidersHorizontal, Star, Trophy } from 'lucide-react';
import { HOUSE_MAP_ORDER } from '../game/houseBlueprints';
import type { WorldMode } from '../game/types';
import { TitleCrestSvg } from './GameIcons';
import { PWAInstallButton } from './PWAInstallButton';

export interface TitleOverlayProps {
  worldMode: WorldMode;
  worldSeed: string;
  mirrorMode: boolean;
  enabledMapCount: number;
  rulesSummary?: string;
  gauntletStars?: number;
  gauntletMaxStars?: number;
  dailyLabel?: string;
  dailyStreak?: number;
  onToggleMirrorMode: () => void;
  onOpenMaps: () => void;
  onOpenMatchSetup?: () => void;
  onOpenGauntlet?: () => void;
  onStartDaily?: () => void;
  onRollSeed: () => void;
  onQuickMatch: () => void;
  onPassAndPlay: () => void;
  onOpenOnline: () => void;
}

export function TitleOverlay({
  worldMode,
  worldSeed,
  mirrorMode,
  enabledMapCount,
  rulesSummary,
  gauntletStars,
  gauntletMaxStars,
  dailyLabel,
  dailyStreak,
  onToggleMirrorMode,
  onOpenMaps,
  onOpenMatchSetup,
  onOpenGauntlet,
  onStartDaily,
  onRollSeed,
  onQuickMatch,
  onPassAndPlay,
  onOpenOnline,
}: TitleOverlayProps) {
  const worldsLabel =
    worldMode === 'procedural'
      ? `Procedural · ${worldSeed ? worldSeed : 'Random Seed'}`
      : worldMode === 'mixed'
        ? `Worlds: Mixed${worldSeed ? ` · ${worldSeed}` : ''}`
        : `Maps (${enabledMapCount}/${HOUSE_MAP_ORDER.length})`;

  const showGauntletStars = typeof gauntletMaxStars === 'number' && gauntletMaxStars > 0;
  const earnedStars = gauntletStars ?? 0;
  const streakCount = dailyStreak ?? 0;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between items-center safe-hud-insets">
      {/* Upper-center calm sky negative space: Emblem + mode actions + compact setup strip */}
      <div className="pointer-events-auto flex flex-col items-center gap-2 sm:gap-2.5 [@media(max-height:560px)]:gap-1.5 [@media(max-height:460px)]:gap-1 mt-0.5 sm:mt-2 [@media(max-height:460px)]:mt-0 w-full max-w-3xl">
        <TitleCrestSvg className="w-full max-w-[460px] sm:max-w-[540px] [@media(max-height:560px)]:max-w-[350px] [@media(max-height:460px)]:max-w-[260px] h-auto drop-shadow-[0_6px_0_rgba(24,32,42,0.42)]" />

        {/* Primary Play Actions */}
        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5 [@media(max-height:460px)]:gap-1.5">
          <button
            type="button"
            data-start="true"
            onClick={onQuickMatch}
            className="font-display px-5 sm:px-7 py-2 sm:py-3 [@media(max-height:560px)]:py-2 [@media(max-height:460px)]:px-4 [@media(max-height:460px)]:py-1.5 rounded-xl bg-[#d9483b] hover:bg-[#c53b2f] active:translate-y-0.5 text-white font-bold text-sm sm:text-lg [@media(max-height:460px)]:text-xs tracking-tight border-[3px] [@media(max-height:460px)]:border-2 border-[#1e293b] shadow-[0_4px_0_#1e293b] [@media(max-height:460px)]:shadow-[0_2px_0_#1e293b] transition-transform cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
          >
            Quick Match
          </button>

          <button
            type="button"
            onClick={onPassAndPlay}
            className="font-display px-4 sm:px-5 py-2 sm:py-3 [@media(max-height:560px)]:py-2 [@media(max-height:460px)]:px-3 [@media(max-height:460px)]:py-1.5 rounded-xl bg-[#fff8eb] hover:bg-[#f6e7cb] active:translate-y-0.5 text-[#1e293b] font-bold text-xs sm:text-base [@media(max-height:460px)]:text-xs tracking-tight border-[3px] [@media(max-height:460px)]:border-2 border-[#1e293b] shadow-[0_4px_0_#1e293b] [@media(max-height:460px)]:shadow-[0_2px_0_#1e293b] transition-transform cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
          >
            Pass &amp; Play
          </button>

          <button
            type="button"
            onClick={onOpenOnline}
            className="font-display px-4 sm:px-5 py-2 sm:py-3 [@media(max-height:560px)]:py-2 [@media(max-height:460px)]:px-3 [@media(max-height:460px)]:py-1.5 rounded-xl bg-[#2563eb] hover:bg-[#1d4ed8] active:translate-y-0.5 text-white font-bold text-xs sm:text-base [@media(max-height:460px)]:text-xs tracking-tight border-[3px] [@media(max-height:460px)]:border-2 border-[#1e293b] shadow-[0_4px_0_#1e293b] [@media(max-height:460px)]:shadow-[0_2px_0_#1e293b] transition-transform cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-300"
          >
            Online Room
          </button>
        </div>

        {/* Campaign & Daily Challenge Modes Row */}
        {(onOpenGauntlet || onStartDaily) && (
          <div className="flex flex-wrap items-center justify-center gap-2 [@media(max-height:460px)]:gap-1.5">
            {onOpenGauntlet && (
              <button
                type="button"
                data-testid="title-gauntlet-btn"
                onClick={onOpenGauntlet}
                className="flex items-center gap-1.5 px-3.5 sm:px-4 py-1.5 sm:py-2 [@media(max-height:560px)]:py-1.5 [@media(max-height:460px)]:px-2.5 [@media(max-height:460px)]:py-1 rounded-xl bg-amber-400 hover:bg-amber-300 active:translate-y-0.5 text-[#0f172a] border-[2.5px] [@media(max-height:460px)]:border-2 border-[#1e293b] shadow-[0_3px_0_#1e293b] [@media(max-height:460px)]:shadow-[0_2px_0_#1e293b] font-display text-xs sm:text-sm [@media(max-height:460px)]:text-[11px] font-extrabold transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-200"
              >
                <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-[#b45309]" />
                <span>Street Gauntlet</span>
                {showGauntletStars && (
                  <span className="inline-flex items-center gap-0.5 font-mono-num text-[10px] sm:text-[11px] font-black px-1.5 py-0.5 rounded-md bg-[#fff8eb] text-[#92400e] border border-[#1e293b]/40">
                    <Star className="w-3 h-3 fill-amber-500 text-amber-600 shrink-0" />
                    {earnedStars}/{gauntletMaxStars}
                  </span>
                )}
              </button>
            )}

            {onStartDaily && (
              <button
                type="button"
                data-testid="title-daily-btn"
                onClick={onStartDaily}
                className="flex items-center gap-1.5 px-3.5 sm:px-4 py-1.5 sm:py-2 [@media(max-height:560px)]:py-1.5 [@media(max-height:460px)]:px-2.5 [@media(max-height:460px)]:py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:translate-y-0.5 text-white border-[2.5px] [@media(max-height:460px)]:border-2 border-[#1e293b] shadow-[0_3px_0_#1e293b] [@media(max-height:460px)]:shadow-[0_2px_0_#1e293b] font-display text-xs sm:text-sm [@media(max-height:460px)]:text-[11px] font-extrabold transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300"
              >
                <CalendarDays className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-emerald-100" />
                <span>Daily Block</span>
                {dailyLabel && (
                  <span className="hidden sm:inline font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-emerald-800/75 text-emerald-50 border border-white/25">
                    {dailyLabel}
                  </span>
                )}
                {streakCount > 0 && (
                  <span
                    className="inline-flex items-center gap-0.5 font-mono-num text-[10px] font-black px-1.5 py-0.5 rounded-md bg-amber-300 text-[#0f172a] border border-[#1e293b]/60"
                    title={`${streakCount}-day Daily Block streak`}
                  >
                    <Flame className="w-3 h-3 fill-orange-500 text-orange-600 shrink-0" />
                    {streakCount}
                  </span>
                )}
              </button>
            )}
          </div>
        )}

        {/* Compact Match Rules, Worlds, Seeds, Mirror Mode & Full-Screen App Strip */}
        <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 [@media(max-height:460px)]:gap-1">
          {onOpenMatchSetup && (
            <button
              type="button"
              onClick={onOpenMatchSetup}
              className="flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 [@media(max-height:460px)]:px-2.5 [@media(max-height:460px)]:py-1 rounded-xl bg-[#fff8eb] hover:bg-[#f6e7cb] text-[#1e293b] border-[2.5px] [@media(max-height:460px)]:border-2 border-[#1e293b] shadow-[0_3px_0_#1e293b] [@media(max-height:460px)]:shadow-[0_2px_0_#1e293b] active:translate-y-0.5 font-display text-xs sm:text-sm [@media(max-height:460px)]:text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-[#d9483b]" />
              <span>Match Rules</span>
              {rulesSummary && (
                <span className="hidden sm:inline font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-[#f6e7cb] text-slate-700 border border-[#1e293b]/25">
                  {rulesSummary}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenMaps}
            className="flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 [@media(max-height:460px)]:px-2.5 [@media(max-height:460px)]:py-1 rounded-xl bg-[#fff8eb] hover:bg-[#f6e7cb] text-[#1e293b] border-[2.5px] [@media(max-height:460px)]:border-2 border-[#1e293b] shadow-[0_3px_0_#1e293b] [@media(max-height:460px)]:shadow-[0_2px_0_#1e293b] active:translate-y-0.5 font-display text-xs sm:text-sm [@media(max-height:460px)]:text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <Map className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-[#d9483b]" />
            {worldsLabel}
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={mirrorMode}
            onClick={onToggleMirrorMode}
            className={`flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 [@media(max-height:460px)]:px-2.5 [@media(max-height:460px)]:py-1 rounded-xl border-[2.5px] [@media(max-height:460px)]:border-2 border-[#1e293b] shadow-[0_3px_0_#1e293b] [@media(max-height:460px)]:shadow-[0_2px_0_#1e293b] active:translate-y-0.5 font-display text-xs sm:text-sm [@media(max-height:460px)]:text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
              mirrorMode
                ? 'bg-[#2563eb] text-white hover:bg-[#1d4ed8]'
                : 'bg-[#fff8eb] text-[#1e293b] hover:bg-[#f6e7cb]'
            }`}
          >
            <FlipHorizontal2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            Mirror: {mirrorMode ? 'ON' : 'OFF'}
          </button>

          {worldMode !== 'templates' && (
            <button
              type="button"
              onClick={onRollSeed}
              title="Roll a fresh procedural world seed live"
              className="flex items-center gap-1.5 px-3 py-1.5 [@media(max-height:460px)]:px-2.5 [@media(max-height:460px)]:py-1 rounded-xl bg-[#fff8eb] hover:bg-[#f6e7cb] text-[#1e293b] border-[2.5px] [@media(max-height:460px)]:border-2 border-[#1e293b] shadow-[0_3px_0_#1e293b] [@media(max-height:460px)]:shadow-[0_2px_0_#1e293b] active:translate-y-0.5 font-display text-xs sm:text-sm [@media(max-height:460px)]:text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <Dices className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-[#2563eb]" />
              Roll Seed
            </button>
          )}

          <PWAInstallButton />
        </div>
      </div>

      {/* Bottom safe margin: single flat borderless inline control hint */}
      <p className="text-center text-[10px] sm:text-sm [@media(max-height:460px)]:text-[10px] font-semibold text-white hud-text-stroke-sm tracking-wide px-2">
        Drag to Aim &amp; Fire · 1–6 Pick · Q/B Hop/Brace · F/E/O Camera · Space Special · P Pause
      </p>
    </div>
  );
}
