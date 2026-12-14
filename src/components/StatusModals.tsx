import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  CalendarDays,
  Camera,
  Check,
  Crown,
  Flame,
  Keyboard,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Star,
  Swords,
  Trophy,
  Volume2,
} from 'lucide-react';
import { TEAM_META } from '../game/constants';
import type { GameMode, MatchStats, TeamId } from '../game/types';

export interface PauseModalProps {
  mode: GameMode;
  volume?: number;
  autoCamEnabled?: boolean;
  reducedShake?: boolean;
  onVolumeChange?: (volume: number) => void;
  onToggleAutoCam?: () => void;
  onToggleReducedShake?: () => void;
  onResume: () => void;
  onRestart: () => void;
  onBackToTitle: () => void;
}

const CONTROLS_CHEATSHEET: Array<{ keys: string; label: string }> = [
  { keys: 'Drag / WASD / Arrows', label: 'Aim & pull slingshot' },
  { keys: 'Release / Space', label: 'Fire & mid-air special' },
  { keys: '1–6 / [ ]', label: 'Pick Neighbor' },
  { keys: 'Q / B', label: 'Room-Hop / Brace' },
  { keys: 'X', label: 'Arm W.M.D.' },
  { keys: 'F / E / O', label: 'Focus Shooter / Enemy / Map' },
  { keys: 'Hold Tab / V', label: 'Peek Full Map' },
  { keys: 'H / Right-Drag', label: 'Pan zoomed camera' },
  { keys: 'Scroll / + - / 0', label: 'Zoom in, out & reset' },
];

export function PauseModal({
  mode,
  volume = 0.85,
  autoCamEnabled = true,
  reducedShake = false,
  onVolumeChange,
  onToggleAutoCam,
  onToggleReducedShake,
  onResume,
  onRestart,
  onBackToTitle,
}: PauseModalProps) {
  const volumePct = Math.round(Math.max(0, Math.min(1, volume)) * 100);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/55 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
      onClick={onResume}
    >
      <div
        className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-2xl bg-[#fff8eb] border-[3px] border-[#1e293b] shadow-[0_8px_0_#1e293b] p-5 sm:p-6 text-center text-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="pause-title" className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
          Paused
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
          Take a breather before tossing the next cow.
        </p>

        {/* Audio & Camera Quick Settings */}
        {(onVolumeChange || onToggleAutoCam || onToggleReducedShake) && (
          <div className="mt-4 p-3 rounded-xl bg-[#f6e7cb] border-2 border-[#d4b88c] flex flex-col gap-2.5 text-left">
            {onVolumeChange && (
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <span className="flex items-center gap-1.5">
                    <Volume2 className="w-3.5 h-3.5 text-[#d9483b]" />
                    Master Volume
                  </span>
                  <span className="font-mono-num text-[11px] font-extrabold text-slate-700">{volumePct}%</span>
                </div>
                <input
                  type="range"
                  aria-label="Master Volume"
                  min={0}
                  max={100}
                  step={5}
                  value={volumePct}
                  onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
                  className="w-full accent-[#d9483b] cursor-pointer"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              {onToggleAutoCam && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoCamEnabled}
                  onClick={onToggleAutoCam}
                  className={`flex-1 flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg border-2 text-xs font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    autoCamEnabled
                      ? 'bg-[#2563eb] text-white border-[#1e293b]'
                      : 'bg-white text-slate-700 border-slate-400'
                  }`}
                >
                  <span className="flex items-center gap-1">
                    <Camera className="w-3.5 h-3.5 shrink-0" />
                    Auto-Cam
                  </span>
                  <span className="font-mono-num text-[10px] font-black">{autoCamEnabled ? 'ON' : 'OFF'}</span>
                </button>
              )}

              {onToggleReducedShake && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={reducedShake}
                  onClick={onToggleReducedShake}
                  className={`flex-1 flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg border-2 text-xs font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    reducedShake
                      ? 'bg-emerald-600 text-white border-[#1e293b]'
                      : 'bg-white text-slate-700 border-slate-400'
                  }`}
                >
                  <span className="flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    Calm Shake
                  </span>
                  <span className="font-mono-num text-[10px] font-black">{reducedShake ? 'ON' : 'OFF'}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Compact Controls Cheatsheet */}
        <div className="mt-3.5 p-3 rounded-xl bg-white border-2 border-[#1e293b]/20 text-left">
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-2">
            <Keyboard className="w-3.5 h-3.5" />
            Controls Cheatsheet
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1">
            {CONTROLS_CHEATSHEET.map((item) => (
              <div key={item.keys} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-mono-num font-bold text-slate-900 bg-[#f6e7cb] px-1.5 py-0.5 rounded border border-[#d4b88c] whitespace-nowrap">
                  {item.keys}
                </span>
                <span className="text-slate-600 font-medium text-right truncate">{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className="font-display w-full py-2.5 rounded-xl bg-[#d9483b] hover:bg-[#c53b2f] text-white font-bold text-base border-2 border-[#1e293b] shadow-[0_3px_0_#1e293b] cursor-pointer active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            Resume
          </button>

          {mode !== 'online' && (
            <button
              type="button"
              onClick={onRestart}
              className="font-display w-full py-2.5 rounded-xl bg-[#f6e7cb] hover:bg-[#ebd5ae] text-slate-900 font-bold text-base border-2 border-[#1e293b] shadow-[0_3px_0_#1e293b] cursor-pointer active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              Restart Match
            </button>
          )}

          <button
            type="button"
            onClick={onBackToTitle}
            className="font-display w-full py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-800 font-bold text-sm border-2 border-[#1e293b] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            Back to Title
          </button>
        </div>
      </div>
    </div>
  );
}

export interface GauntletResultSummary {
  stageTitle: string;
  starsEarned: number;
  hasNextStage: boolean;
  onNextStage?: () => void;
}

export interface DailyResultSummary {
  dateKey: string;
  bestTurns: number | null;
  streak: number;
  onShareSeed?: () => void;
}

export interface SeriesResultSummary {
  round: number;
  leftWins: number;
  rightWins: number;
  isSeriesOver: boolean;
  onNextRound?: () => void;
}

export interface GameOverModalProps {
  stats: MatchStats;
  mode: GameMode;
  localTeam: TeamId | null;
  isOnlineHost: boolean;
  gauntletResult?: GauntletResultSummary | null;
  dailyResult?: DailyResultSummary | null;
  seriesResult?: SeriesResultSummary | null;
  onPlayAgain: () => void;
  onOpenMatchSetup?: () => void;
  onBackToTitle: () => void;
}

export function GameOverModal({
  stats,
  mode,
  localTeam,
  isOnlineHost,
  gauntletResult,
  dailyResult,
  seriesResult,
  onPlayAgain,
  onOpenMatchSetup,
  onBackToTitle,
}: GameOverModalProps) {
  const [sharedCopied, setSharedCopied] = useState(false);

  useEffect(() => {
    if (!sharedCopied) return;
    const t = window.setTimeout(() => setSharedCopied(false), 1800);
    return () => window.clearTimeout(t);
  }, [sharedCopied]);

  const winnerMeta = TEAM_META[stats.winner];
  const playerWon =
    mode === 'local_pvp'
      ? true
      : mode === 'solo_ai'
        ? stats.winner === 'left'
        : localTeam === stats.winner;

  const isSeriesOver = seriesResult?.isSeriesOver ?? false;
  const isMidSeries = Boolean(seriesResult && !seriesResult.isSeriesOver);
  const canContinueControl = mode !== 'online' || isOnlineHost;
  const showNextStageCta = Boolean(
    gauntletResult && gauntletResult.hasNextStage && gauntletResult.onNextStage && gauntletResult.starsEarned > 0
  );
  const showNextRoundCta = Boolean(isMidSeries && seriesResult?.onNextRound && canContinueControl);

  const heading = isSeriesOver
    ? `${winnerMeta.name} Takes the Series!`
    : isMidSeries
      ? `Round ${seriesResult!.round} to ${winnerMeta.name}!`
      : mode === 'local_pvp'
        ? `${winnerMeta.name} Wins!`
        : playerWon
          ? 'Street Victory!'
          : `${winnerMeta.name} Wins`;

  const leftAccuracy =
    stats.leftShots > 0 ? Math.min(100, Math.round((stats.leftHits / stats.leftShots) * 100)) : 0;
  const rightAccuracy =
    stats.rightShots > 0 ? Math.min(100, Math.round((stats.rightHits / stats.rightShots) * 100)) : 0;
  const awards = stats.awards ?? [];

  const handleShareDaily = () => {
    if (!dailyResult?.onShareSeed) return;
    dailyResult.onShareSeed();
    setSharedCopied(true);
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/60 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gameover-title"
    >
      <div className="w-full max-w-lg max-h-[92dvh] flex flex-col rounded-2xl bg-[#fff8eb] border-[3px] border-[#1e293b] shadow-[0_8px_0_#1e293b] text-center text-slate-900 overflow-hidden">
        {/* Team-Colored Victory Header Banner */}
        <div
          className="px-5 py-4 text-white border-b-[3px] border-[#1e293b] flex flex-col items-center shrink-0"
          style={{ backgroundColor: winnerMeta.primary }}
        >
          <div className="w-10 h-10 rounded-full bg-amber-300 text-[#0f172a] border-2 border-[#1e293b] flex items-center justify-center shadow-[0_2px_0_#1e293b] mb-1.5">
            {isSeriesOver ? <Crown className="w-5 h-5" /> : <Trophy className="w-5 h-5" />}
          </div>
          <span className="font-display text-[11px] font-extrabold uppercase tracking-widest opacity-90">
            {isSeriesOver
              ? `Series Champion · ${stats.turnsPlayed} ${stats.turnsPlayed === 1 ? 'Turn' : 'Turns'}`
              : `${winnerMeta.name} Rules The Block · ${stats.turnsPlayed} ${stats.turnsPlayed === 1 ? 'Turn' : 'Turns'}`}
          </span>
          <h2 id="gameover-title" className="font-display text-2xl sm:text-3xl font-extrabold leading-tight mt-0.5">
            {heading}
          </h2>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto flex flex-col gap-4">
          {/* Best-of-3 Series Scoreboard Panel */}
          {seriesResult && (
            <div
              data-testid="gameover-series-panel"
              className="p-3 rounded-xl bg-amber-50 border-2 border-[#1e293b] shadow-[0_2px_0_rgba(30,41,59,0.2)] flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Swords className="w-3.5 h-3.5 text-[#d9483b]" />
                  Best of 3 · Round {seriesResult.round}
                </span>
                {seriesResult.isSeriesOver ? (
                  <span className="px-2 py-0.5 rounded-full bg-amber-400 text-[#0f172a] border border-[#1e293b] font-display text-[10px] font-black uppercase">
                    Series Complete
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-[#2563eb] text-white border border-[#1e293b] font-display text-[10px] font-black uppercase">
                    Mutator Draft Next
                  </span>
                )}
              </div>

              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 bg-white rounded-lg border border-[#d4b88c] px-3 py-2">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-display text-xs font-extrabold text-[#b9382c]">Maple</span>
                  <div className="flex items-center gap-1">
                    {[0, 1].map((pip) => (
                      <span
                        key={pip}
                        className={`w-3.5 h-3.5 rounded-full border-2 border-[#1e293b] ${
                          pip < seriesResult.leftWins ? 'bg-[#d9483b]' : 'bg-slate-200'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <span className="font-mono-num text-base font-black text-slate-900 px-1">
                  {seriesResult.leftWins} – {seriesResult.rightWins}
                </span>
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1">
                    {[0, 1].map((pip) => (
                      <span
                        key={pip}
                        className={`w-3.5 h-3.5 rounded-full border-2 border-[#1e293b] ${
                          pip < seriesResult.rightWins ? 'bg-[#2563eb]' : 'bg-slate-200'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="font-display text-xs font-extrabold text-[#2563eb]">Oak</span>
                </div>
              </div>
            </div>
          )}

          {/* Gauntlet Stage Star Result Panel */}
          {gauntletResult && (
            <div
              data-testid="gameover-gauntlet-panel"
              className="p-3.5 rounded-xl bg-amber-50/95 border-2 border-[#1e293b] shadow-[0_2px_0_rgba(30,41,59,0.2)] flex flex-col items-center gap-2"
            >
              <span className="font-display text-[11px] font-extrabold uppercase tracking-wider text-amber-800">
                Street Gauntlet · {gauntletResult.stageTitle}
              </span>
              <div className="flex items-center justify-center gap-2" aria-label={`${gauntletResult.starsEarned} of 3 stars earned`}>
                {[1, 2, 3].map((idx) => {
                  const earned = idx <= gauntletResult.starsEarned;
                  return (
                    <Star
                      key={idx}
                      className={`w-8 h-8 transition-transform ${
                        earned
                          ? 'fill-amber-400 text-[#1e293b] drop-shadow-[0_2px_0_#1e293b] scale-105'
                          : 'fill-slate-200 text-slate-400'
                      }`}
                    />
                  );
                })}
              </div>
              <span className="text-xs font-bold text-slate-700">
                {gauntletResult.starsEarned === 3
                  ? '3-Star Neighborhood Mastery!'
                  : gauntletResult.starsEarned > 0
                    ? `Stage Cleared (${gauntletResult.starsEarned}/3 Stars)`
                    : 'Defeat the rival house to unlock the next stage'}
              </span>
            </div>
          )}

          {/* Daily Block Result & Share Panel */}
          {dailyResult && (
            <div
              data-testid="gameover-daily-panel"
              className="p-3 rounded-xl bg-emerald-50/90 border-2 border-emerald-700/70 flex flex-wrap items-center justify-between gap-2.5 text-left"
            >
              <div className="flex flex-col gap-0.5">
                <span className="font-display text-xs font-extrabold text-emerald-900 flex items-center gap-1.5">
                  <CalendarDays className="w-3.5 h-3.5 text-emerald-700" />
                  Daily Block · {dailyResult.dateKey}
                </span>
                <div className="flex items-center gap-2.5 text-[11px] font-bold text-emerald-800">
                  <span className="font-mono-num">
                    Best: {dailyResult.bestTurns !== null ? `${dailyResult.bestTurns} Turns` : '—'}
                  </span>
                  <span className="inline-flex items-center gap-0.5 font-mono-num text-amber-800">
                    <Flame className="w-3.5 h-3.5 fill-orange-500 text-orange-600" />
                    Streak: {dailyResult.streak}
                  </span>
                </div>
              </div>
              {dailyResult.onShareSeed && (
                <button
                  type="button"
                  onClick={handleShareDaily}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 border-[#1e293b] shadow-[0_2px_0_#1e293b] font-display text-xs font-extrabold cursor-pointer active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                    sharedCopied
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white hover:bg-emerald-100 text-slate-900'
                  }`}
                >
                  {sharedCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Share2 className="w-3.5 h-3.5 text-emerald-700" />
                      Share Daily Seed
                    </>
                  )}
                </button>
              )}
            </div>
          )}

          {/* Full Side-by-Side Match Stats Comparison */}
          <div className="grid grid-cols-2 gap-2.5 text-left">
            {/* Maple House Summary */}
            <div
              className={`p-3 rounded-xl border-2 ${
                stats.winner === 'left'
                  ? 'bg-red-50/90 border-[#d9483b]'
                  : 'bg-[#f6e7cb]/80 border-[#d4b88c]'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-display text-sm font-extrabold text-[#b9382c]">Maple House</span>
                {stats.winner === 'left' && (
                  <span className="px-1.5 py-0.5 rounded bg-[#d9483b] text-white font-display text-[9px] font-black">
                    WINNER
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="p-1.5 rounded-lg bg-white/90 border border-[#d4b88c]">
                  <span className="block text-[9px] font-bold uppercase text-slate-500">Alive</span>
                  <span className="font-mono-num text-base font-extrabold text-slate-900">
                    {stats.leftSurvivors}
                  </span>
                </div>
                <div className="p-1.5 rounded-lg bg-white/90 border border-[#d4b88c]">
                  <span className="block text-[9px] font-bold uppercase text-slate-500">Acc</span>
                  <span
                    className="font-mono-num text-base font-extrabold text-slate-900"
                    title={`${stats.leftHits}/${stats.leftShots} shots hit`}
                  >
                    {leftAccuracy}%
                  </span>
                </div>
                <div className="p-1.5 rounded-lg bg-white/90 border border-[#d4b88c]">
                  <span className="block text-[9px] font-bold uppercase text-slate-500">Wrecked</span>
                  <span className="font-mono-num text-base font-extrabold text-[#b9382c]">
                    {stats.leftDestructionPct}%
                  </span>
                </div>
              </div>
            </div>

            {/* Oak House Summary */}
            <div
              className={`p-3 rounded-xl border-2 ${
                stats.winner === 'right'
                  ? 'bg-sky-50/90 border-[#2563eb]'
                  : 'bg-[#f6e7cb]/80 border-[#d4b88c]'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-display text-sm font-extrabold text-[#2563eb]">Oak House</span>
                {stats.winner === 'right' && (
                  <span className="px-1.5 py-0.5 rounded bg-[#2563eb] text-white font-display text-[9px] font-black">
                    WINNER
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="p-1.5 rounded-lg bg-white/90 border border-[#d4b88c]">
                  <span className="block text-[9px] font-bold uppercase text-slate-500">Alive</span>
                  <span className="font-mono-num text-base font-extrabold text-slate-900">
                    {stats.rightSurvivors}
                  </span>
                </div>
                <div className="p-1.5 rounded-lg bg-white/90 border border-[#d4b88c]">
                  <span className="block text-[9px] font-bold uppercase text-slate-500">Acc</span>
                  <span
                    className="font-mono-num text-base font-extrabold text-slate-900"
                    title={`${stats.rightHits}/${stats.rightShots} shots hit`}
                  >
                    {rightAccuracy}%
                  </span>
                </div>
                <div className="p-1.5 rounded-lg bg-white/90 border border-[#d4b88c]">
                  <span className="block text-[9px] font-bold uppercase text-slate-500">Wrecked</span>
                  <span className="font-mono-num text-base font-extrabold text-[#2563eb]">
                    {stats.rightDestructionPct}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Post-Match Party Awards */}
          {awards.length > 0 && (
            <div className="text-left">
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-2">
                <Award className="w-3.5 h-3.5 text-amber-600" />
                Neighborhood Awards
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {awards.map((award) => (
                  <div
                    key={award.id}
                    className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white border-2 border-[#1e293b]/80 shadow-[0_2px_0_rgba(30,41,59,0.2)]"
                  >
                    <span
                      className="w-2.5 self-stretch rounded-full shrink-0"
                      style={{ backgroundColor: award.accentColor }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-display text-xs font-extrabold text-slate-900 truncate">
                          {award.title}
                        </span>
                        <span
                          className="font-display text-[10px] font-black whitespace-nowrap shrink-0"
                          style={{ color: TEAM_META[award.team].primary }}
                        >
                          {award.recipient}
                        </span>
                      </div>
                      <p className="text-[11px] font-medium text-slate-600 leading-snug mt-0.5">
                        {award.detail}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Non-host online rematch status pill */}
          {mode === 'online' && !isOnlineHost && (
            <div className="px-3 py-2 rounded-xl bg-[#f6e7cb] border-2 border-[#d4b88c] text-xs font-bold text-slate-700">
              {isMidSeries ? 'Waiting for host to start next round...' : 'Waiting for host to start rematch...'}
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {showNextRoundCta && (
              <button
                type="button"
                data-start="true"
                onClick={seriesResult!.onNextRound}
                className="font-display flex-1 min-w-[180px] flex items-center justify-center gap-1.5 py-2.5 px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0f172a] font-extrabold text-base border-2 border-[#1e293b] shadow-[0_3px_0_#1e293b] cursor-pointer active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                Next Round + Mutator Draft
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            )}

            {showNextStageCta && (
              <button
                type="button"
                data-start="true"
                onClick={gauntletResult!.onNextStage}
                className="font-display flex-1 min-w-[140px] flex items-center justify-center gap-1.5 py-2.5 px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0f172a] font-extrabold text-base border-2 border-[#1e293b] shadow-[0_3px_0_#1e293b] cursor-pointer active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                Next Stage
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            )}

            {canContinueControl && !showNextRoundCta && (
              <button
                type="button"
                data-start={!showNextStageCta ? 'true' : undefined}
                onClick={onPlayAgain}
                className={`font-display flex-1 min-w-[120px] py-2.5 px-5 rounded-xl font-bold text-base border-2 border-[#1e293b] shadow-[0_3px_0_#1e293b] cursor-pointer active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                  showNextStageCta
                    ? 'bg-[#f6e7cb] hover:bg-[#ebd5ae] text-slate-900'
                    : 'bg-[#d9483b] hover:bg-[#c53b2f] text-white'
                }`}
              >
                {gauntletResult
                  ? gauntletResult.starsEarned > 0
                    ? 'Replay Stage'
                    : 'Retry Stage'
                  : isSeriesOver
                    ? 'New Series'
                    : 'Play Again'}
              </button>
            )}

            {mode !== 'online' && onOpenMatchSetup && !gauntletResult && !dailyResult && !showNextRoundCta && (
              <button
                type="button"
                onClick={onOpenMatchSetup}
                className="font-display flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-[#f6e7cb] hover:bg-[#ebd5ae] text-slate-900 font-bold text-sm border-2 border-[#1e293b] shadow-[0_3px_0_#1e293b] cursor-pointer active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <SlidersHorizontal className="w-4 h-4 shrink-0" />
                Match Rules
              </button>
            )}

            <button
              type="button"
              onClick={onBackToTitle}
              className="font-display flex-1 min-w-[100px] py-2.5 px-5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-base border-2 border-[#1e293b] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              Title
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
