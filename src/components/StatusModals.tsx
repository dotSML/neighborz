import { TEAM_META } from '../game/constants';
import type { GameMode, MatchStats, TeamId } from '../game/types';

interface PauseModalProps {
  mode: GameMode;
  onResume: () => void;
  onRestart: () => void;
  onBackToTitle: () => void;
}

export function PauseModal({ mode, onResume, onRestart, onBackToTitle }: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
    >
      <div className="w-full max-w-sm rounded-2xl bg-[#fff8eb] border-[3px] border-[#1e293b] shadow-[0_8px_0_#1e293b] p-6 text-center">
        <h2 id="pause-title" className="font-display text-3xl font-extrabold text-slate-900">
          Paused
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Take a breather before tossing the next cow.
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="font-display w-full py-2.5 rounded-xl bg-[#d9483b] hover:bg-[#c53b2f] text-white font-bold text-base border-2 border-[#1e293b] shadow-[0_3px_0_#1e293b] cursor-pointer active:translate-y-0.5"
          >
            Resume
          </button>

          {mode !== 'online' && (
            <button
              type="button"
              onClick={onRestart}
              className="font-display w-full py-2.5 rounded-xl bg-[#f6e7cb] hover:bg-[#ebd5ae] text-slate-900 font-bold text-base border-2 border-[#1e293b] shadow-[0_3px_0_#1e293b] cursor-pointer active:translate-y-0.5"
            >
              Restart Match
            </button>
          )}

          <button
            type="button"
            onClick={onBackToTitle}
            className="font-display w-full py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 font-bold text-sm border-2 border-[#1e293b] cursor-pointer"
          >
            Back to Title
          </button>
        </div>
      </div>
    </div>
  );
}

interface GameOverModalProps {
  stats: MatchStats;
  mode: GameMode;
  localTeam: TeamId | null;
  isOnlineHost: boolean;
  onPlayAgain: () => void;
  onBackToTitle: () => void;
}

export function GameOverModal({
  stats,
  mode,
  localTeam,
  isOnlineHost,
  onPlayAgain,
  onBackToTitle,
}: GameOverModalProps) {
  const winnerMeta = TEAM_META[stats.winner];
  const playerWon =
    mode === 'local_pvp'
      ? true
      : mode === 'solo_ai'
        ? stats.winner === 'left'
        : localTeam === stats.winner;

  const heading =
    mode === 'local_pvp'
      ? `${winnerMeta.name} Wins!`
      : playerWon
        ? 'Street Victory!'
        : `${winnerMeta.name} Wins`;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gameover-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#fff8eb] border-[3px] border-[#1e293b] shadow-[0_8px_0_#1e293b] p-6 text-center">
        <span
          className="font-display text-xs font-extrabold uppercase tracking-widest"
          style={{ color: winnerMeta.primary }}
        >
          {winnerMeta.name} Rules The Block
        </span>
        <h2 id="gameover-title" className="font-display text-3xl font-extrabold text-slate-900 mt-1">
          {heading}
        </h2>

        {/* 3 crisp tabular-nums mastery stat tiles */}
        <div className="grid grid-cols-3 gap-2.5 mt-5">
          <div className="p-3 rounded-xl bg-[#f6e7cb] border-2 border-[#d4b88c]">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-600">
              Turns
            </span>
            <span className="font-mono-num text-2xl font-extrabold text-slate-900">
              {stats.turnsPlayed}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-[#f6e7cb] border-2 border-[#d4b88c]">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-600">
              Maple Wrecked
            </span>
            <span className="font-mono-num text-2xl font-extrabold text-[#b9382c]">
              {stats.leftDestructionPct}%
            </span>
          </div>
          <div className="p-3 rounded-xl bg-[#f6e7cb] border-2 border-[#d4b88c]">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-600">
              Oak Wrecked
            </span>
            <span className="font-mono-num text-2xl font-extrabold text-[#2563eb]">
              {stats.rightDestructionPct}%
            </span>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-center gap-3">
          {(mode !== 'online' || isOnlineHost) && (
            <button
              type="button"
              data-start="true"
              onClick={onPlayAgain}
              className="font-display flex-1 py-2.5 px-5 rounded-xl bg-[#d9483b] hover:bg-[#c53b2f] text-white font-bold text-base border-2 border-[#1e293b] shadow-[0_3px_0_#1e293b] cursor-pointer active:translate-y-0.5"
            >
              Play Again
            </button>
          )}
          <button
            type="button"
            onClick={onBackToTitle}
            className="font-display flex-1 py-2.5 px-5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-base border-2 border-[#1e293b] cursor-pointer"
          >
            Title
          </button>
        </div>
      </div>
    </div>
  );
}
