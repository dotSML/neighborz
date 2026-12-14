import { useEffect } from 'react';
import { Bot, Crown, Lock, Play, RotateCcw, Star, Swords, Trophy, X } from 'lucide-react';
import { HOUSE_MAPS } from '../game/houseBlueprints';
import type { AiPersonalityId, GauntletStageRecord, GauntletStageSpec } from '../game/types';

export interface GauntletModalProps {
  stages: GauntletStageSpec[];
  progress: Record<string, GauntletStageRecord>;
  onSelectStage: (stage: GauntletStageSpec) => void;
  onClose: () => void;
}

const AI_PERSONALITY_STYLE: Record<
  AiPersonalityId,
  { label: string; bg: string; text: string }
> = {
  demolitionist: { label: 'DEMOLITIONIST', bg: 'bg-orange-100', text: 'text-orange-800' },
  trickshot: { label: 'TRICKSHOT', bg: 'bg-violet-100', text: 'text-violet-800' },
  pyromaniac: { label: 'PYROMANIAC', bg: 'bg-red-100', text: 'text-red-800' },
  sharpshooter: { label: 'SHARPSHOOTER', bg: 'bg-sky-100', text: 'text-sky-800' },
};

export function GauntletModal({
  stages,
  progress,
  onSelectStage,
  onClose,
}: GauntletModalProps) {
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

  const maxStars = stages.length * 3;
  const totalStars = stages.reduce((sum, stage) => {
    const rec = progress[stage.id];
    return sum + Math.max(0, Math.min(3, rec?.stars ?? 0));
  }, 0);
  const completedCount = stages.filter((s) => progress[s.id]?.completed).length;
  const progressPct = maxStars > 0 ? Math.round((totalStars / maxStars) * 100) : 0;

  // Identify the first unlocked, not-yet-completed stage as "NEXT UP"
  const nextStageId = (() => {
    for (let i = 0; i < stages.length; i++) {
      const stage = stages[i];
      const rec = progress[stage.id];
      const prevCompleted = i === 0 || Boolean(progress[stages[i - 1].id]?.completed);
      const unlocked = i === 0 || prevCompleted || Boolean(rec?.completed) || (rec?.stars ?? 0) > 0;
      if (unlocked && !rec?.completed) return stage.id;
    }
    return null;
  })();

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/60 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gauntlet-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92dvh] flex flex-col rounded-2xl bg-[#fff8eb] border-[3px] border-[#1e293b] shadow-[0_8px_0_#1e293b] text-slate-900 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pinned Header */}
        <div className="px-5 py-3.5 border-b-2 border-[#e6d5b8] bg-[#f6e7cb] shrink-0 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-amber-400 text-[#0f172a] border-2 border-[#1e293b] shadow-[0_2px_0_#1e293b] flex items-center justify-center shrink-0">
                <Trophy className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2
                  id="gauntlet-modal-title"
                  className="font-display text-xl sm:text-2xl font-extrabold leading-tight truncate"
                >
                  Street Gauntlet
                </h2>
                <p className="text-xs font-medium text-slate-600">
                  Battle rival blocks in order, adapt to AI specialists, and master all {maxStars} stars.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div
                data-testid="gauntlet-star-total"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#fff8eb] border-2 border-[#1e293b] shadow-[0_2px_0_#1e293b]"
              >
                <Star className="w-4 h-4 fill-amber-400 text-[#1e293b] shrink-0" />
                <span className="font-mono-num text-sm font-black text-slate-900">
                  {totalStars}/{maxStars}
                </span>
              </div>
              <button
                type="button"
                aria-label="Close Street Gauntlet"
                onClick={onClose}
                className="w-9 h-9 rounded-xl bg-[#fff8eb] hover:bg-amber-100 border-2 border-[#1e293b] flex items-center justify-center cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Mastery Progress Bar */}
          <div className="flex items-center gap-2.5">
            <div className="flex-1 h-2.5 rounded-full bg-white border-2 border-[#1e293b] overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-400 to-orange-500 transition-[width] duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="font-mono-num text-[11px] font-extrabold text-slate-700 whitespace-nowrap">
              {completedCount}/{stages.length} Cleared
            </span>
          </div>
        </div>

        {/* Scrollable Stage Grid */}
        <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3">
          {stages.map((stage, index) => {
            const rec = progress[stage.id];
            const stars = Math.max(0, Math.min(3, rec?.stars ?? 0));
            const completed = Boolean(rec?.completed);
            const prevCompleted = index === 0 || Boolean(progress[stages[index - 1].id]?.completed);
            const unlocked = index === 0 || prevCompleted || completed || stars > 0;
            const isNextUp = stage.id === nextStageId;
            const personality = AI_PERSONALITY_STYLE[stage.aiPersonality];
            const leftMapLabel = HOUSE_MAPS[stage.leftMapId]?.name ?? stage.leftMapId;
            const rightMapLabel = HOUSE_MAPS[stage.rightMapId]?.name ?? stage.rightMapId;

            return (
              <div
                key={stage.id}
                data-testid={`gauntlet-stage-${stage.stageNumber}`}
                className={`relative rounded-2xl border-2 p-3.5 flex flex-col justify-between gap-2.5 transition-all ${
                  !unlocked
                    ? 'bg-slate-100/90 border-slate-300 text-slate-500'
                    : isNextUp
                      ? 'bg-white border-[#d9483b] ring-2 ring-[#d9483b]/30 shadow-[0_4px_0_#1e293b]'
                      : completed
                        ? 'bg-white border-[#1e293b] shadow-[0_3px_0_#1e293b]'
                        : 'bg-[#fffcf5] border-[#1e293b]/80 shadow-[0_3px_0_rgba(30,41,59,0.45)]'
                }`}
              >
                {/* Top badges row */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`font-mono-num text-[10px] font-black px-2 py-0.5 rounded-md border ${
                          unlocked
                            ? 'bg-[#1e293b] text-amber-300 border-[#1e293b]'
                            : 'bg-slate-300 text-slate-600 border-slate-400'
                        }`}
                      >
                        STAGE {stage.stageNumber}
                      </span>
                      <span className="font-display text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-[#f6e7cb] text-slate-800 border border-[#d4b88c]">
                        {stage.badge}
                      </span>
                      {isNextUp && (
                        <span className="font-display text-[9px] font-black uppercase px-1.5 py-0.5 rounded-md bg-[#d9483b] text-white">
                          NEXT UP
                        </span>
                      )}
                    </div>

                    {stage.bossTag && (
                      <span className="inline-flex items-center gap-1 font-display text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-purple-600 text-white border border-[#1e293b]">
                        <Crown className="w-3 h-3 text-amber-300 shrink-0" />
                        {stage.bossTag}
                      </span>
                    )}
                  </div>

                  {/* Title & Subtitle */}
                  <div>
                    <h3 className="font-display text-base font-extrabold leading-tight text-slate-900">
                      {stage.title}
                    </h3>
                    <p className="text-[11px] font-medium text-slate-600 leading-snug mt-0.5">
                      {stage.subtitle}
                    </p>
                  </div>

                  {/* Tactical Spec Chips */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="inline-flex items-center gap-1 font-mono-num text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-300">
                      <Swords className="w-3 h-3 text-[#d9483b]" />
                      {stage.rules.teamSizeLeft}v{stage.rules.teamSizeRight}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-display text-[10px] font-extrabold px-2 py-0.5 rounded-md border border-slate-300 ${personality.bg} ${personality.text}`}
                    >
                      <Bot className="w-3 h-3" />
                      {personality.label}
                    </span>
                    <span className="text-[10px] font-bold text-slate-600 truncate max-w-full">
                      {leftMapLabel} vs {rightMapLabel}
                    </span>
                  </div>
                </div>

                {/* Bottom Stars + Play CTA */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#e6d5b8]/80">
                  <div className="flex items-center gap-1.5">
                    <div
                      className="flex items-center gap-0.5"
                      aria-label={`${stars} of 3 stars`}
                    >
                      {[1, 2, 3].map((idx) => (
                        <Star
                          key={idx}
                          className={`w-4 h-4 ${
                            idx <= stars
                              ? 'fill-amber-400 text-[#1e293b]'
                              : unlocked
                                ? 'fill-slate-100 text-slate-300'
                                : 'fill-slate-200 text-slate-300'
                          }`}
                        />
                      ))}
                    </div>
                    {typeof rec?.bestTurns === 'number' && (
                      <span className="font-mono-num text-[10px] font-extrabold text-slate-600">
                        Best {rec.bestTurns}T
                      </span>
                    )}
                  </div>

                  {unlocked ? (
                    <button
                      type="button"
                      onClick={() => onSelectStage(stage)}
                      className={`font-display flex items-center gap-1 px-3 py-1.5 rounded-xl border-2 border-[#1e293b] shadow-[0_2px_0_#1e293b] text-xs font-extrabold cursor-pointer active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                        completed
                          ? 'bg-[#f6e7cb] hover:bg-[#ebd5ae] text-slate-900'
                          : 'bg-[#d9483b] hover:bg-[#c53b2f] text-white'
                      }`}
                    >
                      {completed ? (
                        <>
                          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                          Replay
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 shrink-0 fill-current" />
                          Play
                        </>
                      )}
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200 text-slate-500 border border-slate-300 font-display text-[11px] font-bold">
                      <Lock className="w-3 h-3 shrink-0" />
                      Clear Stage {stage.stageNumber - 1}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
