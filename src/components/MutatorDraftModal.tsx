import { useEffect } from 'react';
import {
  Flame,
  Gift,
  Moon,
  Orbit,
  Sparkles,
  Swords,
  Wind,
  Zap,
} from 'lucide-react';
import { TEAM_META } from '../game/constants';
import type { StreetMutatorId, StreetMutatorSpec, TeamId } from '../game/types';

export interface MutatorDraftModalProps {
  draftingTeam: TeamId;
  round: number;
  leftWins: number;
  rightWins: number;
  choices: StreetMutatorSpec[];
  activeMutators: StreetMutatorSpec[];
  onPickMutator: (id: StreetMutatorId) => void;
}

function MutatorGlyph({ spec, size = 'lg' }: { spec: StreetMutatorSpec; size?: 'sm' | 'lg' }) {
  const iconCls = size === 'sm' ? 'w-3.5 h-3.5' : 'w-6 h-6';
  const raw = spec.icon?.trim() ?? '';
  // If spec.icon is a visual emoji/symbol (non-alphanumeric), display it crisply
  const isVisualGlyph = raw.length > 0 && !/^[a-z0-9_-]+$/i.test(raw);
  if (isVisualGlyph) {
    return (
      <span className={size === 'sm' ? 'text-xs leading-none' : 'text-2xl leading-none'} aria-hidden="true">
        {raw}
      </span>
    );
  }

  switch (spec.id) {
    case 'moon_gravity':
      return <Moon className={iconCls} />;
    case 'glass_facades':
      return <Sparkles className={iconCls} />;
    case 'pinball_sky':
      return <Orbit className={iconCls} />;
    case 'gale_winds':
      return <Wind className={iconCls} />;
    case 'double_crates':
      return <Gift className={iconCls} />;
    case 'explosive_rooms':
      return <Flame className={iconCls} />;
    case 'fast_sudden_death':
      return <Zap className={iconCls} />;
    default:
      return <Sparkles className={iconCls} />;
  }
}

export function MutatorDraftModal({
  draftingTeam,
  round,
  leftWins,
  rightWins,
  choices,
  activeMutators,
  onPickMutator,
}: MutatorDraftModalProps) {
  const teamMeta = TEAM_META[draftingTeam];

  // Quick 1 / 2 / 3 keyboard drafting for snappy Best-of-3 pacing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const idx = e.key === '1' ? 0 : e.key === '2' ? 1 : e.key === '3' ? 2 : -1;
      if (idx >= 0 && idx < choices.length) {
        e.preventDefault();
        onPickMutator(choices[idx].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [choices, onPickMutator]);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/65 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mutator-draft-title"
    >
      <div className="w-full max-w-3xl max-h-[92dvh] flex flex-col rounded-2xl bg-[#fff8eb] border-[3px] border-[#1e293b] shadow-[0_8px_0_#1e293b] text-slate-900 overflow-hidden">
        {/* Team-Colored Series Draft Header */}
        <div
          className="px-5 py-4 text-white border-b-[3px] border-[#1e293b] shrink-0 flex flex-col items-center text-center gap-1.5"
          style={{ backgroundColor: teamMeta.primary }}
        >
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#0f172a]/30 border border-white/30 font-display text-[11px] font-extrabold uppercase tracking-wider">
              <Swords className="w-3.5 h-3.5 text-amber-300" />
              Best of 3 · Round {round}
            </span>
            <span className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-[#fff8eb] text-[#0f172a] border-2 border-[#1e293b] font-mono-num text-xs font-black shadow-[0_2px_0_#1e293b]">
              <span className="text-[#b9382c]">Maple {leftWins}</span>
              <span className="text-slate-400">–</span>
              <span className="text-[#2563eb]">{rightWins} Oak</span>
            </span>
          </div>

          <h2
            id="mutator-draft-title"
            className="font-display text-xl sm:text-2xl font-extrabold leading-tight"
          >
            {teamMeta.name} Picks Next Street Mutator!
          </h2>
          <p className="text-xs sm:text-sm font-medium text-white/90">
            Choose 1 rule twist to stack onto the street for Round {round}.
          </p>
        </div>

        {/* Scrollable Draft Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex flex-col gap-4">
          {/* Active Stacked Mutators Strip */}
          {activeMutators.length > 0 && (
            <div
              data-testid="active-mutators-strip"
              className="p-2.5 rounded-xl bg-[#f6e7cb] border-2 border-[#d4b88c] flex flex-wrap items-center gap-2"
            >
              <span className="font-display text-[11px] font-extrabold uppercase tracking-wider text-slate-700 mr-1">
                Active Street Rules:
              </span>
              {activeMutators.map((mut) => (
                <span
                  key={mut.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-white border-2 border-[#1e293b] font-display text-[11px] font-extrabold shadow-[0_1px_0_#1e293b]"
                  style={{ backgroundColor: mut.badgeColor }}
                  title={mut.tagline}
                >
                  <MutatorGlyph spec={mut} size="sm" />
                  <span>{mut.name}</span>
                </span>
              ))}
            </div>
          )}

          {/* 3 Interactive Mutator Draft Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {choices.map((choice, idx) => (
              <button
                key={choice.id}
                type="button"
                data-testid={`mutator-choice-${choice.id}`}
                onClick={() => onPickMutator(choice.id)}
                className="group relative flex flex-col justify-between text-left rounded-2xl bg-white hover:bg-[#fffcf5] border-[3px] border-[#1e293b] shadow-[0_5px_0_#1e293b] hover:-translate-y-1 active:translate-y-0.5 transition-all overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300"
              >
                {/* Accent color top band */}
                <div
                  className="w-full px-3.5 py-3 border-b-2 border-[#1e293b] flex items-center justify-between text-white"
                  style={{ backgroundColor: choice.badgeColor }}
                >
                  <div className="w-11 h-11 rounded-xl bg-[#0f172a]/25 border-2 border-white/50 flex items-center justify-center shadow-sm">
                    <MutatorGlyph spec={choice} size="lg" />
                  </div>
                  <span className="font-mono-num text-[11px] font-black px-2 py-0.5 rounded-md bg-[#0f172a]/35 border border-white/40">
                    [{idx + 1}]
                  </span>
                </div>

                {/* Card Copy */}
                <div className="p-3.5 flex-1 flex flex-col gap-1.5">
                  <h3 className="font-display text-base sm:text-lg font-extrabold text-slate-900 leading-tight group-hover:text-[#b9382c] transition-colors">
                    {choice.name}
                  </h3>
                  <p className="text-xs font-medium text-slate-600 leading-relaxed">
                    {choice.tagline}
                  </p>
                </div>

                {/* Tactile Select Footer */}
                <div className="px-3.5 pb-3.5 pt-1">
                  <span className="block w-full text-center font-display text-xs font-extrabold py-2 rounded-xl bg-[#f6e7cb] group-hover:bg-amber-400 text-[#0f172a] border-2 border-[#1e293b] shadow-[0_2px_0_#1e293b] transition-colors">
                    Draft Mutator
                  </span>
                </div>
              </button>
            ))}
          </div>

          <p className="text-center text-[11px] font-semibold text-slate-500">
            Click a card or press <span className="font-mono-num font-bold text-slate-700">1</span>–
            <span className="font-mono-num font-bold text-slate-700">{choices.length}</span> to lock in the street mutator.
          </p>
        </div>
      </div>
    </div>
  );
}
