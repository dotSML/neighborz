import { Dices, FlipHorizontal2, Map } from 'lucide-react';
import { HOUSE_MAP_ORDER } from '../game/houseBlueprints';
import type { WorldMode } from '../game/types';
import { TitleCrestSvg } from './GameIcons';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleOverlayProps {
  worldMode: WorldMode;
  worldSeed: string;
  mirrorMode: boolean;
  enabledMapCount: number;
  onToggleMirrorMode: () => void;
  onOpenMaps: () => void;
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
  onToggleMirrorMode,
  onOpenMaps,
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
        : `Templates (${enabledMapCount}/${HOUSE_MAP_ORDER.length})`;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between items-center safe-hud-insets">
      {/* Upper-center calm sky negative space: Emblem + 3 crisp mode actions + compact setup strip */}
      <div className="pointer-events-auto flex flex-col items-center gap-2.5 sm:gap-3.5 mt-0.5 sm:mt-2 w-full max-w-3xl">
        <TitleCrestSvg />

        <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onQuickMatch}
            className="font-display px-6 sm:px-7 py-2.5 sm:py-3 rounded-xl bg-[#d9483b] hover:bg-[#c53b2f] active:translate-y-0.5 text-white font-bold text-base sm:text-lg tracking-tight border-[3px] border-[#1e293b] shadow-[0_4px_0_#1e293b] transition-transform cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
          >
            Quick Match
          </button>

          <button
            type="button"
            onClick={onPassAndPlay}
            className="font-display px-4 sm:px-5 py-2.5 sm:py-3 rounded-xl bg-[#fff8eb] hover:bg-[#f6e7cb] active:translate-y-0.5 text-[#1e293b] font-bold text-sm sm:text-base tracking-tight border-[3px] border-[#1e293b] shadow-[0_4px_0_#1e293b] transition-transform cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
          >
            Pass &amp; Play
          </button>

          <button
            type="button"
            onClick={onOpenOnline}
            className="font-display px-4 sm:px-5 py-2.5 sm:py-3 rounded-xl bg-[#2563eb] hover:bg-[#1d4ed8] active:translate-y-0.5 text-white font-bold text-sm sm:text-base tracking-tight border-[3px] border-[#1e293b] shadow-[0_4px_0_#1e293b] transition-transform cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-300"
          >
            Online Room
          </button>
        </div>

        {/* Compact Worlds, Seeds, Mirror Mode & Full-Screen App Strip */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={mirrorMode}
            onClick={onToggleMirrorMode}
            className={`flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-xl border-[2.5px] border-[#1e293b] shadow-[0_3px_0_#1e293b] active:translate-y-0.5 font-display text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              mirrorMode
                ? 'bg-[#2563eb] text-white hover:bg-[#1d4ed8]'
                : 'bg-[#fff8eb] text-[#1e293b] hover:bg-[#f6e7cb]'
            }`}
          >
            <FlipHorizontal2 className="w-4 h-4 shrink-0" />
            Mirror Mode: {mirrorMode ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={onOpenMaps}
            className="flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-xl bg-[#fff8eb] hover:bg-[#f6e7cb] text-[#1e293b] border-[2.5px] border-[#1e293b] shadow-[0_3px_0_#1e293b] active:translate-y-0.5 font-display text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Map className="w-4 h-4 shrink-0 text-[#d9483b]" />
            {worldsLabel}
          </button>

          {worldMode !== 'templates' && (
            <button
              type="button"
              onClick={onRollSeed}
              title="Roll a fresh procedural world seed live"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#fff8eb] hover:bg-[#f6e7cb] text-[#1e293b] border-[2.5px] border-[#1e293b] shadow-[0_3px_0_#1e293b] active:translate-y-0.5 font-display text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Dices className="w-4 h-4 shrink-0 text-[#2563eb]" />
              Roll Seed
            </button>
          )}

          <PWAInstallButton />
        </div>
      </div>

      {/* Bottom safe margin: single flat borderless inline control hint */}
      <p className="text-center text-[11px] sm:text-sm font-semibold text-white hud-text-stroke-sm tracking-wide">
        Drag Anywhere to Aim &amp; Fire · Each Neighbor Has Their Own Weapon · Space Special · P Pause
      </p>
    </div>
  );
}
