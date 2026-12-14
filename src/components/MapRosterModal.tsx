import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Copy, Dices, Eye, FlipHorizontal2, RotateCcw, Sparkles, Star, X } from 'lucide-react';
import {
  CLASSIC_PARTY_MAP_IDS,
  EPIC_TEMPLATE_MAP_IDS,
  HOUSE_MAP_ORDER,
  HOUSE_MAPS,
} from '../game/houseBlueprints';
import {
  FEATURED_WORLD_SEEDS,
  WORLD_BIOMES,
  generateProceduralHouseSpec,
  normalizeWorldSeed,
  selectProceduralBiome,
} from '../game/proceduralWorld';
import { renderHouseMapThumbnail } from '../game/renderer';
import type { HouseMapId, TeamId, TemplateMapId, WorldBiomeId, WorldMode } from '../game/types';

export interface MapRosterModalProps {
  worldMode: WorldMode;
  worldSeed: string;
  previewSeed: string;
  mirrorMode: boolean;
  enabledMaps: TemplateMapId[];
  onChangeWorldMode: (mode: WorldMode) => void;
  onChangeWorldSeed: (seed: string) => void;
  onRandomizeSeed: () => void;
  onToggleMirrorMode: (next: boolean) => void;
  onToggleMap: (mapId: TemplateMapId) => void;
  onEnableAll: () => void;
  onPreviewMap?: (mapId: TemplateMapId) => void;
  onPreviewProcedural?: (seed: string) => void;
  onClose: () => void;
}

/**
 * Lazily renders a pixel-accurate 1:1 miniature thumbnail of any handcrafted template OR seeded procedural house
 * using IntersectionObserver so opening the 20-map roster never causes a synchronous frame spike.
 */
export function MapBlueprintSvg({
  mapId,
  proceduralSeed,
  biomeId = 'suburban',
  team = 'left',
  className = 'w-full h-32',
}: {
  mapId: HouseMapId;
  proceduralSeed?: string | null;
  biomeId?: WorldBiomeId;
  team?: TeamId;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: '160px' }
    );
    io.observe(canvas);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let lastW = Math.round(canvas.clientWidth);
    let lastH = Math.round(canvas.clientHeight);
    renderHouseMapThumbnail(canvas, mapId, proceduralSeed, biomeId, team);

    const ro = new ResizeObserver(() => {
      const nextW = Math.round(canvas.clientWidth);
      const nextH = Math.round(canvas.clientHeight);
      if (nextW === lastW && nextH === lastH) return;
      lastW = nextW;
      lastH = nextH;
      renderHouseMapThumbnail(canvas, mapId, proceduralSeed, biomeId, team);
    });
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [visible, mapId, proceduralSeed, biomeId, team]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`block ${className} ${visible ? '' : 'bg-gradient-to-b from-[#7ac9f7] to-[#cfefff]'}`}
    />
  );
}

const WORLD_MODE_OPTIONS: Array<{ id: WorldMode; label: string; desc: string }> = [
  {
    id: 'templates',
    label: `Templates (${HOUSE_MAP_ORDER.length})`,
    desc: '4 Classic Party fortresses + 16 Epic landmarks (cathedrals, sky islands, 18-story spires).',
  },
  {
    id: 'procedural',
    label: 'Procedural (Seeded)',
    desc: 'Gothic basilicas, Beaux-Arts chateaus, Art-Deco towers, natural valleys & 12 biomes.',
  },
  {
    id: 'mixed',
    label: 'Mixed Street',
    desc: 'Blends all 20 handcrafted maps with seeded procedural worlds & landscapes.',
  },
];

export function MapRosterModal({
  worldMode,
  worldSeed,
  previewSeed,
  mirrorMode,
  enabledMaps,
  onChangeWorldMode,
  onChangeWorldSeed,
  onRandomizeSeed,
  onToggleMirrorMode,
  onToggleMap,
  onEnableAll,
  onPreviewMap,
  onPreviewProcedural,
  onClose,
}: MapRosterModalProps) {
  const [copiedSeed, setCopiedSeed] = useState(false);
  const [previewingLabel, setPreviewingLabel] = useState<string | null>(null);
  const enabledSet = new Set(enabledMaps);
  const allEnabled = enabledMaps.length === HOUSE_MAP_ORDER.length;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        if (previewingLabel) {
          setPreviewingLabel(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, previewingLabel]);

  const cleanInputSeed = normalizeWorldSeed(worldSeed);
  const effectivePreviewSeed = cleanInputSeed || previewSeed || 'SKY-4829';

  const proceduralPreview = useMemo(() => {
    const leftSeed = `${effectivePreviewSeed}-A`;
    const rightSeed = mirrorMode ? leftSeed : `${effectivePreviewSeed}-B`;
    const biomeId = selectProceduralBiome(effectivePreviewSeed);
    const biome = WORLD_BIOMES[biomeId];
    const leftSpec = generateProceduralHouseSpec(leftSeed, 'left');
    const rightSpec = generateProceduralHouseSpec(rightSeed, 'left');
    return { leftSeed, rightSeed, biomeId, biome, leftSpec, rightSpec };
  }, [effectivePreviewSeed, mirrorMode]);

  const handleCopySeed = () => {
    navigator.clipboard?.writeText(effectivePreviewSeed).catch(() => {});
    setCopiedSeed(true);
    window.setTimeout(() => setCopiedSeed(false), 1600);
  };

  const triggerMapPreview = (mapId: TemplateMapId) => {
    if (!onPreviewMap) return;
    onPreviewMap(mapId);
    setPreviewingLabel(HOUSE_MAPS[mapId].name);
  };

  const triggerProceduralPreview = () => {
    if (!onPreviewProcedural) return;
    onPreviewProcedural(effectivePreviewSeed);
    setPreviewingLabel(`Seed ${effectivePreviewSeed}`);
  };

  // Collapsed floating street-preview pill so the player sees 100% of the live street unobstructed!
  if (previewingLabel) {
    return (
      <div className="fixed inset-x-0 top-0 z-30 pointer-events-none flex justify-center p-3 safe-hud-insets">
        <div className="pointer-events-auto flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-[#fff8eb] border-[2.5px] border-[#1e293b] shadow-[0_5px_0_#1e293b] text-slate-900">
          <Eye className="w-4 h-4 text-[#d9483b] shrink-0" />
          <span className="font-display text-xs sm:text-sm font-extrabold whitespace-nowrap">
            Previewing {previewingLabel}
          </span>
          <button
            type="button"
            onClick={() => setPreviewingLabel(null)}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white border-2 border-[#1e293b] font-display text-xs font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Worlds
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 rounded-lg bg-[#d9483b] hover:bg-[#c53b2f] text-white border-2 border-[#1e293b] font-display text-xs font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            Done
          </button>
        </div>
      </div>
    );
  }

  const renderMapCard = (mapId: TemplateMapId, featured = false) => {
    const spec = HOUSE_MAPS[mapId];
    const isEnabled = enabledSet.has(mapId);
    const isLastEnabled = isEnabled && enabledMaps.length <= 1;

    return (
      <div
        key={mapId}
        className={`flex flex-col justify-between rounded-xl border-2 p-2.5 transition-all ${
          isEnabled
            ? featured
              ? 'bg-white border-[#d9483b] shadow-[0_3px_0_#96281e]'
              : 'bg-white border-[#1e293b] shadow-[0_3px_0_#1e293b]'
            : 'bg-[#f3ead8] border-[#c9b491] opacity-65'
        }`}
      >
        <div>
          <div className="rounded-lg border-2 border-[#1e293b]/20 mb-2 overflow-hidden bg-[#9bd6f5]">
            <MapBlueprintSvg mapId={mapId} className="w-full h-32" />
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <h4 className="font-display text-sm font-extrabold text-slate-900 leading-tight">
              {spec.name}
            </h4>
            <span className="font-mono-num text-[11px] font-bold text-slate-600 whitespace-nowrap shrink-0">
              {spec.stories}
            </span>
          </div>
          <p className="text-[11px] font-medium text-slate-600 mt-1 leading-snug">
            {spec.tagline}
          </p>
        </div>

        <div className="flex items-center gap-1.5 mt-3 pt-2.5 border-t border-slate-200">
          <button
            type="button"
            aria-pressed={isEnabled}
            aria-label={`${isEnabled ? 'Disable' : 'Enable'} ${spec.name}`}
            disabled={isLastEnabled}
            title={isLastEnabled ? 'At least one template must remain enabled' : undefined}
            onClick={() => onToggleMap(mapId)}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg border-2 font-bold text-xs transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
              isEnabled
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-[#1e293b]'
                : 'bg-[#e7dcc7] hover:bg-[#dfd0b4] text-slate-700 border-slate-500'
            }`}
          >
            {isEnabled && <Check className="w-3.5 h-3.5" />}
            {isEnabled ? 'In Roster' : 'Excluded'}
          </button>

          {onPreviewMap && (
            <button
              type="button"
              aria-label={`Preview ${spec.name} on street`}
              title={`Preview ${spec.name} on street`}
              onClick={() => triggerMapPreview(mapId)}
              className="p-1.5 rounded-lg bg-[#fff8eb] hover:bg-amber-100 border-2 border-[#1e293b] text-slate-800 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/60 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="map-roster-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92dvh] flex flex-col rounded-2xl bg-[#fff8eb] border-[3px] border-[#1e293b] shadow-[0_8px_0_#1e293b] text-slate-900 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b-2 border-[#e6d5b8] shrink-0">
          <div>
            <h2 id="map-roster-title" className="font-display text-2xl font-extrabold text-slate-900">
              Worlds, Templates &amp; Seeds
            </h2>
            <p className="text-xs font-medium text-slate-600 mt-0.5">
              Choose from 4 fast-paced Classic Party fortresses, 16 Epic architectural landmarks, or infinite seeded worlds.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close worlds and seeds"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-[#f6e7cb] hover:bg-[#ebd5ae] border-2 border-[#1e293b] flex items-center justify-center cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-5 overflow-y-auto flex flex-col gap-4">
          {/* 1. World Mode Switcher */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5" role="radiogroup" aria-label="World generation mode">
            {WORLD_MODE_OPTIONS.map((opt) => {
              const selected = worldMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onChangeWorldMode(opt.id)}
                  className={`text-left p-3 rounded-xl border-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    selected
                      ? 'bg-[#2563eb] text-white border-[#1e293b] shadow-[0_3px_0_#1e293b]'
                      : 'bg-white text-slate-900 border-[#1e293b]/70 hover:bg-amber-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-extrabold">{opt.label}</span>
                    {selected && <Check className="w-4 h-4 shrink-0" />}
                  </div>
                  <p className={`text-[11px] font-medium mt-0.5 leading-snug ${selected ? 'text-sky-100' : 'text-slate-600'}`}>
                    {opt.desc}
                  </p>
                </button>
              );
            })}
          </div>

          {/* 2. Procedural Seed Studio (visible in Procedural & Mixed modes) */}
          {worldMode !== 'templates' && (
            <div className="rounded-xl bg-[#f6e7cb] border-2 border-[#1e293b] p-3.5 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#d9483b] shrink-0" />
                  <h3 className="font-display text-base font-extrabold text-slate-900">
                    Procedural World Seed
                  </h3>
                  <span className="px-2 py-0.5 rounded-md bg-white border border-[#1e293b]/40 font-mono-num text-[11px] font-bold text-slate-800">
                    {proceduralPreview.biome.name}
                  </span>
                </div>

                {onPreviewProcedural && (
                  <button
                    type="button"
                    onClick={triggerProceduralPreview}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white hover:bg-amber-50 border-2 border-[#1e293b] font-bold text-xs text-slate-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Preview on Street
                  </button>
                )}
              </div>

              {/* Seed Input + Roll / Copy / Clear Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  aria-label="World seed"
                  maxLength={20}
                  value={worldSeed}
                  onChange={(e) => onChangeWorldSeed(e.target.value)}
                  placeholder="Leave blank for fresh random seed each match"
                  className="flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-white border-2 border-[#1e293b] font-mono-num font-bold text-sm uppercase tracking-wider text-slate-900 placeholder:normal-case placeholder:font-sans placeholder:font-medium placeholder:tracking-normal placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
                <button
                  type="button"
                  onClick={onRandomizeSeed}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#d9483b] hover:bg-[#c53b2f] text-white border-2 border-[#1e293b] shadow-[0_2px_0_#1e293b] font-display font-bold text-xs cursor-pointer active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                >
                  <Dices className="w-4 h-4" />
                  Roll Seed
                </button>
                <button
                  type="button"
                  onClick={handleCopySeed}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-amber-50 text-slate-900 border-2 border-[#1e293b] font-bold text-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                >
                  {copiedSeed ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedSeed ? 'Copied' : 'Copy'}
                </button>
                {worldSeed.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={() => onChangeWorldSeed('')}
                    className="px-2.5 py-2 rounded-xl bg-white/80 hover:bg-white text-slate-700 border-2 border-slate-500 font-bold text-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  >
                    Auto Random
                  </button>
                )}
              </div>

              {/* 6 Featured World Seeds */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 mr-1">
                  Featured Seeds:
                </span>
                {FEATURED_WORLD_SEEDS.map((item) => {
                  const active = cleanInputSeed === item.seed;
                  return (
                    <button
                      key={item.seed}
                      type="button"
                      onClick={() => onChangeWorldSeed(item.seed)}
                      className={`px-2.5 py-1 rounded-lg border-2 font-mono-num text-[11px] font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                        active
                          ? 'bg-[#2563eb] text-white border-[#1e293b]'
                          : 'bg-white hover:bg-amber-50 text-slate-800 border-[#1e293b]/50'
                      }`}
                    >
                      {item.seed} · {item.label}
                    </button>
                  );
                })}
              </div>

              {/* Live 1:1 Procedural Preview Pair for Active Seed */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl bg-white border-2 border-[#1e293b] p-2">
                  <div className="rounded-lg overflow-hidden border border-[#1e293b]/20 bg-[#9bd6f5]">
                    <MapBlueprintSvg
                      mapId="procedural"
                      proceduralSeed={proceduralPreview.leftSeed}
                      biomeId={proceduralPreview.biomeId}
                      team="left"
                      className="w-full h-32"
                    />
                  </div>
                  <div className="flex items-baseline justify-between gap-2 mt-1.5 px-0.5">
                    <span className="font-display text-xs font-extrabold text-[#b9382c] truncate">
                      Maple · {proceduralPreview.leftSpec.name}
                    </span>
                    <span className="font-mono-num text-[10px] font-bold text-slate-500 shrink-0">
                      {effectivePreviewSeed}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl bg-white border-2 border-[#1e293b] p-2">
                  <div className="rounded-lg overflow-hidden border border-[#1e293b]/20 bg-[#9bd6f5]">
                    <MapBlueprintSvg
                      mapId="procedural"
                      proceduralSeed={proceduralPreview.rightSeed}
                      biomeId={proceduralPreview.biomeId}
                      team="right"
                      className="w-full h-32"
                    />
                  </div>
                  <div className="flex items-baseline justify-between gap-2 mt-1.5 px-0.5">
                    <span className="font-display text-xs font-extrabold text-[#2563eb] truncate">
                      Oak · {proceduralPreview.rightSpec.name}
                    </span>
                    <span className="font-mono-num text-[10px] font-bold text-slate-500 shrink-0">
                      {mirrorMode ? 'MIRROR TWIN' : effectivePreviewSeed}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 3. Mirror Mode Toggle Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[#f6e7cb] border-2 border-[#1e293b]">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white border-2 border-[#1e293b] flex items-center justify-center shrink-0 text-[#2563eb]">
                <FlipHorizontal2 className="w-5 h-5" />
              </div>
              <div>
                <span className="font-display text-base font-extrabold text-slate-900 block leading-tight">
                  Mirror Mode
                </span>
                <p className="text-xs font-medium text-slate-700 mt-0.5">
                  {mirrorMode
                    ? 'ON — Both Maple House & Oak House spawn the exact same mirrored design.'
                    : 'OFF — Each side spawns a distinct fortress (handcrafted or seeded procedural).'}
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={mirrorMode}
              aria-label="Toggle Mirror Mode"
              onClick={() => onToggleMirrorMode(!mirrorMode)}
              className={`font-display px-4 py-2 rounded-xl border-2 border-[#1e293b] font-extrabold text-xs tracking-wide transition-colors cursor-pointer shrink-0 shadow-[0_2px_0_#1e293b] active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                mirrorMode
                  ? 'bg-[#2563eb] text-white hover:bg-[#1d4ed8]'
                  : 'bg-white text-slate-800 hover:bg-amber-50'
              }`}
            >
              {mirrorMode ? 'MIRROR: ON' : 'MIRROR: OFF'}
            </button>
          </div>

          {/* 4. Featured Classic Party Fortresses (4) */}
          <div className={worldMode === 'procedural' ? 'opacity-65' : ''}>
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
              <h3 className="font-display text-base font-extrabold text-slate-900 flex items-center gap-1.5">
                <Star className="w-4 h-4 text-amber-500 fill-amber-400 shrink-0" />
                Classic Party Fortresses ({CLASSIC_PARTY_MAP_IDS.length})
              </h3>
              <span className="text-[11px] font-semibold text-slate-600">
                Tight destructible 2–4 story houses tuned for punchy collapses &amp; tactical angles
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {CLASSIC_PARTY_MAP_IDS.map((mapId) => renderMapCard(mapId, true))}
            </div>
          </div>

          {/* 5. Epic Handcrafted Architectural Landmarks (16) */}
          <div className={worldMode === 'procedural' ? 'opacity-65' : ''}>
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
              <h3 className="font-display text-base font-extrabold text-slate-900">
                Epic Architectural Landmarks ({EPIC_TEMPLATE_MAP_IDS.length})
              </h3>
              <span className="text-[11px] font-semibold text-slate-600">
                {worldMode === 'procedural'
                  ? 'Switch to Templates or Mixed to include handcrafted maps'
                  : 'Toggle any map off to exclude it from random rolls'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {EPIC_TEMPLATE_MAP_IDS.map((mapId) => renderMapCard(mapId, false))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-[#f6e7cb] border-t-2 border-[#e6d5b8] shrink-0">
          <span className="font-mono-num text-xs font-bold text-slate-700">
            {worldMode === 'procedural'
              ? `Procedural Mode · Seed ${cleanInputSeed || 'Auto-Random'}`
              : worldMode === 'mixed'
                ? `Mixed Mode · ${enabledMaps.length}/${HOUSE_MAP_ORDER.length} Maps + Procedural (${cleanInputSeed || 'Auto'})`
                : `Templates Mode · ${enabledMaps.length}/${HOUSE_MAP_ORDER.length} active`}
          </span>

          <div className="flex items-center gap-2">
            {!allEnabled && worldMode !== 'procedural' && (
              <button
                type="button"
                onClick={onEnableAll}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-amber-50 border-2 border-[#1e293b] font-bold text-xs text-slate-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Enable All ({HOUSE_MAP_ORDER.length})
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="font-display px-5 py-2 rounded-xl bg-[#d9483b] hover:bg-[#c53b2f] text-white font-bold text-sm border-2 border-[#1e293b] shadow-[0_3px_0_#1e293b] cursor-pointer active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
