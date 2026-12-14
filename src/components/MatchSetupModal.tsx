import { useEffect } from 'react';
import { SlidersHorizontal, Sparkles, Swords, Trophy, Users, Wind, X } from 'lucide-react';
import { CLASSIC_PARTY_MAP_IDS, HOUSE_MAP_ORDER } from '../game/houseBlueprints';
import type {
  AiDifficulty,
  MatchRulesConfig,
  PowerUpsMode,
  SquadArchetypePreset,
  TemplateMapId,
  TurnOrderMode,
  WindMode,
  WorldMode,
} from '../game/types';

export const DEFAULT_QUICK_MATCH_RULES: MatchRulesConfig = {
  teamSizeLeft: 4,
  teamSizeRight: 4,
  turnTimeLimit: 26,
  windMode: 'gentle',
  turnOrder: 'pick',
  powerUpsMode: 'standard',
  suddenDeathTurn: 12,
  aiDifficulty: 'normal',
  bonusWeapons: true,
  magnetBombEnabled: true,
  squadPreset: 'balanced',
  seriesBestOf: 1,
};

export const DEFAULT_MATCH_RULES: MatchRulesConfig = DEFAULT_QUICK_MATCH_RULES;

export interface MatchSetupModalProps {
  rules: MatchRulesConfig;
  worldMode: WorldMode;
  mirrorMode: boolean;
  enabledMaps: TemplateMapId[];
  onChangeRules: (next: MatchRulesConfig) => void;
  onApplyMapPreset: (preset: 'classic' | 'symmetrical' | 'all_templates' | 'procedural') => void;
  onStartSolo: () => void;
  onStartLocalPvp: () => void;
  onClose: () => void;
}

const TEAM_PRESETS: Array<{ label: string; left: number; right: number }> = [
  { label: '1v1', left: 1, right: 1 },
  { label: '2v2', left: 2, right: 2 },
  { label: '3v3', left: 3, right: 3 },
  { label: '4v4', left: 4, right: 4 },
  { label: '1v3', left: 1, right: 3 },
  { label: '6v6', left: 6, right: 6 },
];

const SQUAD_ARCHETYPE_OPTIONS: Array<{
  id: SquadArchetypePreset;
  label: string;
  desc: string;
}> = [
  { id: 'balanced', label: 'Balanced Draft', desc: 'All-rounders & support' },
  { id: 'classic_core', label: 'Classic Core', desc: 'Bowling, bomb, anvil & cow' },
  { id: 'trickshot', label: 'Trickshot', desc: 'Snipers, boomerang & splits' },
  { id: 'demolition', label: 'Demolition', desc: 'Heavy explosives & burrowers' },
  { id: 'random_draft', label: 'Random Draft', desc: 'Wild fresh weapons' },
];

export function MatchSetupModal({
  rules,
  worldMode,
  mirrorMode,
  enabledMaps,
  onChangeRules,
  onApplyMapPreset,
  onStartSolo,
  onStartLocalPvp,
  onClose,
}: MatchSetupModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const patch = (partial: Partial<MatchRulesConfig>) => {
    onChangeRules({ ...rules, ...partial });
  };

  const isClassicPack =
    worldMode === 'templates' &&
    enabledMaps.length === CLASSIC_PARTY_MAP_IDS.length &&
    CLASSIC_PARTY_MAP_IDS.every((id) => enabledMaps.includes(id));

  const activeSquadPreset: SquadArchetypePreset = rules.squadPreset ?? 'balanced';
  const activeSeriesBestOf: 1 | 3 = rules.seriesBestOf === 3 ? 3 : 1;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/60 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="match-setup-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-2xl bg-[#fff8eb] border-[3px] border-[#1e293b] shadow-[0_8px_0_#1e293b] text-slate-900 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b-2 border-[#e6d5b8] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#d9483b] text-white border-2 border-[#1e293b] flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h2 id="match-setup-title" className="font-display text-xl sm:text-2xl font-extrabold leading-tight">
                Match Lobby &amp; Rules
              </h2>
              <p className="text-xs font-medium text-slate-600">
                Customize squads (1v1–6v6), wind, power-ups, turn order, bonus weapons &amp; AI skill.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close match setup"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-[#f6e7cb] hover:bg-[#ebd5ae] border-2 border-[#1e293b] flex items-center justify-center cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex flex-col gap-4">
          {/* 1. Team Sizes */}
          <div className="p-3.5 rounded-xl bg-[#f6e7cb] border-2 border-[#d4b88c] flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-display text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <Swords className="w-4 h-4 text-[#d9483b]" />
                Squad Sizes (Uneven Supported)
              </span>
              <div className="flex flex-wrap gap-1">
                {TEAM_PRESETS.map((p) => {
                  const active = rules.teamSizeLeft === p.left && rules.teamSizeRight === p.right;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => patch({ teamSizeLeft: p.left, teamSizeRight: p.right })}
                      className={`px-2.5 py-1 rounded-lg border-2 font-mono-num text-xs font-extrabold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                        active
                          ? 'bg-[#2563eb] text-white border-[#1e293b]'
                          : 'bg-white text-slate-800 border-[#1e293b]/50 hover:bg-amber-50'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white border-2 border-[#1e293b]">
                <span className="font-display text-xs font-extrabold text-[#b9382c]">Maple House</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Decrease Maple team size"
                    onClick={() => patch({ teamSizeLeft: Math.max(1, rules.teamSizeLeft - 1) })}
                    className="w-7 h-7 rounded-lg bg-[#f6e7cb] hover:bg-[#ebd5ae] border-2 border-[#1e293b] font-extrabold text-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  >
                    −
                  </button>
                  <span className="font-mono-num text-sm font-extrabold w-5 text-center">
                    {rules.teamSizeLeft}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase Maple team size"
                    onClick={() => patch({ teamSizeLeft: Math.min(6, rules.teamSizeLeft + 1) })}
                    className="w-7 h-7 rounded-lg bg-[#f6e7cb] hover:bg-[#ebd5ae] border-2 border-[#1e293b] font-extrabold text-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white border-2 border-[#1e293b]">
                <span className="font-display text-xs font-extrabold text-[#2563eb]">Oak House</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Decrease Oak team size"
                    onClick={() => patch({ teamSizeRight: Math.max(1, rules.teamSizeRight - 1) })}
                    className="w-7 h-7 rounded-lg bg-[#f6e7cb] hover:bg-[#ebd5ae] border-2 border-[#1e293b] font-extrabold text-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  >
                    −
                  </button>
                  <span className="font-mono-num text-sm font-extrabold w-5 text-center">
                    {rules.teamSizeRight}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase Oak team size"
                    onClick={() => patch({ teamSizeRight: Math.min(6, rules.teamSizeRight + 1) })}
                    className="w-7 h-7 rounded-lg bg-[#f6e7cb] hover:bg-[#ebd5ae] border-2 border-[#1e293b] font-extrabold text-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
            {/* Squad Archetype Preset */}
            <div className="pt-1 border-t border-[#d4b88c]/80 flex flex-col gap-1.5">
              <span className="font-display text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#2563eb]" />
                Squad Archetype Preset
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                {SQUAD_ARCHETYPE_OPTIONS.map((opt) => {
                  const active = activeSquadPreset === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => patch({ squadPreset: opt.id })}
                      title={opt.desc}
                      className={`px-2 py-1.5 rounded-xl border-2 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                        active
                          ? 'bg-[#2563eb] text-white border-[#1e293b] shadow-[0_2px_0_#1e293b]'
                          : 'bg-white text-slate-800 border-[#1e293b]/45 hover:bg-amber-50'
                      }`}
                    >
                      <span className="block font-display text-[11px] font-extrabold leading-tight">
                        {opt.label}
                      </span>
                      <span
                        className={`block text-[9px] font-semibold leading-tight mt-0.5 ${
                          active ? 'text-sky-100' : 'text-slate-500'
                        }`}
                      >
                        {opt.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 1b. Series Format */}
          <div className="p-3 rounded-xl bg-white border-2 border-[#1e293b]/80 flex flex-col gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-amber-500" />
              Series Format
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  {
                    value: 1 as const,
                    label: 'Single Match',
                    sub: 'One-off backyard brawl',
                  },
                  {
                    value: 3 as const,
                    label: 'Best of 3 + Mutator Draft',
                    sub: 'Trailing house drafts a street mutator each round',
                  },
                ]
              ).map((opt) => {
                const active = activeSeriesBestOf === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => patch({ seriesBestOf: opt.value })}
                    className={`px-3 py-2 rounded-xl border-2 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                      active
                        ? 'bg-amber-400 text-[#0f172a] border-[#1e293b] shadow-[0_2px_0_#1e293b]'
                        : 'bg-[#f6e7cb]/55 text-slate-800 border-slate-300 hover:bg-amber-50'
                    }`}
                  >
                    <span className="block font-display text-xs font-extrabold leading-tight">
                      {opt.label}
                    </span>
                    <span
                      className={`block text-[10px] font-semibold leading-snug mt-0.5 ${
                        active ? 'text-slate-800' : 'text-slate-500'
                      }`}
                    >
                      {opt.sub}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Quick Map Pack Preset */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600">Map Pack Preset</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { id: 'classic' as const, label: 'Classic Party (4)', active: isClassicPack && !mirrorMode },
                { id: 'symmetrical' as const, label: 'Random Symmetrical', active: worldMode === 'procedural' && mirrorMode },
                {
                  id: 'all_templates' as const,
                  label: `All ${HOUSE_MAP_ORDER.length} Maps`,
                  active: worldMode === 'templates' && enabledMaps.length === HOUSE_MAP_ORDER.length,
                },
                { id: 'procedural' as const, label: 'Procedural Mixed', active: worldMode === 'mixed' },
              ].map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onApplyMapPreset(preset.id)}
                  className={`px-2.5 py-2 rounded-xl border-2 font-display text-xs font-extrabold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    preset.active
                      ? 'bg-[#2563eb] text-white border-[#1e293b] shadow-[0_2px_0_#1e293b]'
                      : 'bg-white text-slate-800 border-[#1e293b]/50 hover:bg-amber-50'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* 3. Rule Toggles Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Turn Timer */}
            <div className="p-3 rounded-xl bg-white border-2 border-[#1e293b]/80 flex flex-col gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Turn Timer</span>
              <div className="grid grid-cols-4 gap-1.5">
                {([0, 15, 26, 30] as const).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => patch({ turnTimeLimit: sec })}
                    className={`py-1.5 rounded-lg border-2 font-mono-num text-xs font-extrabold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                      rules.turnTimeLimit === sec
                        ? 'bg-[#d9483b] text-white border-[#1e293b]'
                        : 'bg-[#f6e7cb]/60 text-slate-800 border-slate-300'
                    }`}
                  >
                    {sec === 0 ? 'OFF' : `${sec}s`}
                  </button>
                ))}
              </div>
            </div>

            {/* Wind Mode */}
            <div className="p-3 rounded-xl bg-white border-2 border-[#1e293b]/80 flex flex-col gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <Wind className="w-3.5 h-3.5" />
                Wind
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(['off', 'gentle', 'chaotic'] as WindMode[]).map((wm) => (
                  <button
                    key={wm}
                    type="button"
                    onClick={() => patch({ windMode: wm })}
                    className={`py-1.5 rounded-lg border-2 font-display text-xs font-extrabold capitalize cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                      rules.windMode === wm
                        ? 'bg-[#2563eb] text-white border-[#1e293b]'
                        : 'bg-[#f6e7cb]/60 text-slate-800 border-slate-300'
                    }`}
                  >
                    {wm}
                  </button>
                ))}
              </div>
            </div>

            {/* Turn Order */}
            <div className="p-3 rounded-xl bg-white border-2 border-[#1e293b]/80 flex flex-col gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Turn Order</span>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'fixed', label: 'Classic Fixed' },
                    { id: 'pick', label: 'Pick Neighbor' },
                  ] as Array<{ id: TurnOrderMode; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => patch({ turnOrder: opt.id })}
                    className={`py-1.5 rounded-lg border-2 font-display text-xs font-extrabold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                      rules.turnOrder === opt.id
                        ? 'bg-[#2563eb] text-white border-[#1e293b]'
                        : 'bg-[#f6e7cb]/60 text-slate-800 border-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Power-Ups */}
            <div className="p-3 rounded-xl bg-white border-2 border-[#1e293b]/80 flex flex-col gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                Power-Ups
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(['standard', 'chaotic', 'off'] as PowerUpsMode[]).map((pm) => (
                  <button
                    key={pm}
                    type="button"
                    onClick={() => patch({ powerUpsMode: pm })}
                    className={`py-1.5 rounded-lg border-2 font-display text-xs font-extrabold capitalize cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                      rules.powerUpsMode === pm
                        ? 'bg-amber-500 text-[#0f172a] border-[#1e293b]'
                        : 'bg-[#f6e7cb]/60 text-slate-800 border-slate-300'
                    }`}
                  >
                    {pm}
                  </button>
                ))}
              </div>
            </div>

            {/* Sudden Death */}
            <div className="p-3 rounded-xl bg-white border-2 border-[#1e293b]/80 flex flex-col gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Sudden Death</span>
              <div className="grid grid-cols-3 gap-1.5">
                {([0, 12, 16] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => patch({ suddenDeathTurn: t })}
                    className={`py-1.5 rounded-lg border-2 font-mono-num text-xs font-extrabold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                      rules.suddenDeathTurn === t
                        ? 'bg-red-600 text-white border-[#1e293b]'
                        : 'bg-[#f6e7cb]/60 text-slate-800 border-slate-300'
                    }`}
                  >
                    {t === 0 ? 'OFF' : `T${t}`}
                  </button>
                ))}
              </div>
            </div>

            {/* AI Difficulty */}
            <div className="p-3 rounded-xl bg-white border-2 border-[#1e293b]/80 flex flex-col gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">AI Difficulty</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(['casual', 'normal', 'ruthless'] as AiDifficulty[]).map((diff) => (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => patch({ aiDifficulty: diff })}
                    className={`py-1.5 rounded-lg border-2 font-display text-xs font-extrabold capitalize cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                      rules.aiDifficulty === diff
                        ? 'bg-emerald-600 text-white border-[#1e293b]'
                        : 'bg-[#f6e7cb]/60 text-slate-800 border-slate-300'
                    }`}
                  >
                    {diff}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 4. Bonus Arsenal Toggles */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[#f6e7cb] border-2 border-[#d4b88c]">
            <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={rules.bonusWeapons}
                onChange={(e) => patch({ bonusWeapons: e.target.checked })}
                className="w-4 h-4 accent-[#d9483b]"
              />
              Expanded Arsenal (Firework, Boomerang &amp; Burrowing Mole)
            </label>

            <label
              className={`flex items-center gap-2 text-xs font-bold cursor-pointer ${
                rules.bonusWeapons ? 'text-slate-800' : 'text-slate-400'
              }`}
            >
              <input
                type="checkbox"
                disabled={!rules.bonusWeapons}
                checked={rules.magnetBombEnabled}
                onChange={(e) => patch({ magnetBombEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#9333ea]"
              />
              Magnet Vortex Bomb
            </label>
          </div>
        </div>

        {/* Footer Launch Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-5 py-3.5 bg-[#f6e7cb] border-t-2 border-[#e6d5b8] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white hover:bg-amber-50 border-2 border-[#1e293b] font-bold text-xs text-slate-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            Save &amp; Close
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onStartLocalPvp}
              className="font-display px-4 py-2 rounded-xl bg-[#fff8eb] hover:bg-amber-100 text-slate-900 font-bold text-sm border-2 border-[#1e293b] shadow-[0_3px_0_#1e293b] cursor-pointer active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              Pass &amp; Play
            </button>
            <button
              type="button"
              onClick={onStartSolo}
              className="font-display px-5 py-2 rounded-xl bg-[#d9483b] hover:bg-[#c53b2f] text-white font-bold text-sm border-2 border-[#1e293b] shadow-[0_3px_0_#1e293b] cursor-pointer active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              Launch vs AI
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
