import { useState } from 'react';
import { Check, Copy, Dices, FlipHorizontal2, Users, X } from 'lucide-react';
import { TEAM_META } from '../game/constants';
import { HOUSE_MAP_ORDER, HOUSE_MAPS } from '../game/houseBlueprints';
import { generateRandomSeed } from '../game/proceduralWorld';
import type { RoomState, TeamId, TemplateMapId, WorldMode } from '../game/types';

interface OnlineLobbyModalProps {
  room: RoomState | null;
  playerId: string | null;
  connected: boolean;
  error: string | null;
  initialJoinCode: string;
  onCreateRoom: (name: string) => void;
  onJoinRoom: (code: string, name: string) => void;
  onSwitchTeam: (team: TeamId) => void;
  onToggleBots: (fillWithBots: boolean) => void;
  onUpdateMapSettings: (
    mirrorMode: boolean,
    enabledMaps: TemplateMapId[],
    worldMode: WorldMode,
    worldSeed: string
  ) => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
  onClose: () => void;
}

export function OnlineLobbyModal({
  room,
  playerId,
  connected,
  error,
  initialJoinCode,
  onCreateRoom,
  onJoinRoom,
  onSwitchTeam,
  onToggleBots,
  onUpdateMapSettings,
  onStartMatch,
  onLeaveRoom,
  onClose,
}: OnlineLobbyModalProps) {
  const [name, setName] = useState('Neighbour');
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [copied, setCopied] = useState(false);

  const me = room?.players.find((p) => p.id === playerId) ?? null;
  const isHost = Boolean(room && playerId && room.hostId === playerId);
  const leftPlayers = room?.players.filter((p) => p.team === 'left') ?? [];
  const rightPlayers = room?.players.filter((p) => p.team === 'right') ?? [];

  const handleCopyInvite = () => {
    if (!room) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${room.code}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="online-lobby-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#fff8eb] border-[3px] border-[#1e293b] shadow-[0_8px_0_#1e293b] p-6 text-slate-900">
        <div className="flex items-center justify-between gap-4 pb-4 border-b-2 border-[#e6d5b8]">
          <div>
            <h2 id="online-lobby-title" className="font-display text-2xl font-extrabold text-slate-900">
              Online Multiplayer Room
            </h2>
            <p className="text-xs font-medium text-slate-600 mt-0.5">
              Play directly on each browser — no main TV screen required.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close online lobby"
            onClick={() => {
              if (room) onLeaveRoom();
              onClose();
            }}
            className="w-9 h-9 rounded-xl bg-[#f6e7cb] hover:bg-[#ebd5ae] border-2 border-[#1e293b] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="mt-4 px-3.5 py-2.5 rounded-xl bg-red-100 border-2 border-red-400 text-red-900 text-sm font-semibold">
            {error}
          </div>
        )}

        {!room ? (
          <div className="mt-5 flex flex-col gap-5">
            <div>
              <label htmlFor="player-name-input" className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                Your Name
              </label>
              <input
                id="player-name-input"
                type="text"
                maxLength={18}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter display name"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border-2 border-[#1e293b] font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col justify-between gap-3 p-4 rounded-xl bg-[#f6e7cb] border-2 border-[#d4b88c]">
                <div>
                  <h3 className="font-display text-base font-extrabold text-slate-900">Host New Street</h3>
                  <p className="text-xs text-slate-700 mt-1">
                    Create a 4-letter room code and share the link with friends.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!connected}
                  onClick={() => onCreateRoom(name)}
                  className="font-display w-full py-2.5 px-4 rounded-xl bg-[#d9483b] hover:bg-[#c53b2f] text-white font-bold text-sm border-2 border-[#1e293b] shadow-[0_3px_0_#1e293b] cursor-pointer active:translate-y-0.5 disabled:opacity-50"
                >
                  {connected ? 'Create Room' : 'Connecting...'}
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (joinCode.trim().length > 0) {
                    onJoinRoom(joinCode, name);
                  }
                }}
                className="flex flex-col justify-between gap-3 p-4 rounded-xl bg-[#f6e7cb] border-2 border-[#d4b88c]"
              >
                <div>
                  <label htmlFor="room-code-input" className="font-display block text-base font-extrabold text-slate-900">
                    Join by Code
                  </label>
                  <input
                    id="room-code-input"
                    type="text"
                    maxLength={4}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="ABCD"
                    className="font-mono-num uppercase tracking-widest text-center mt-2 w-full px-3 py-2 rounded-xl bg-white border-2 border-[#1e293b] font-bold text-base text-slate-900"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!connected || joinCode.trim().length < 4}
                  className="font-display w-full py-2.5 px-4 rounded-xl bg-[#2563eb] hover:bg-[#1d4ed8] text-white font-bold text-sm border-2 border-[#1e293b] shadow-[0_3px_0_#1e293b] cursor-pointer active:translate-y-0.5 disabled:opacity-50"
                >
                  Join Room
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div className="mt-5 flex flex-col gap-4">
            {/* Room Code Bar + Copy Link */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[#f6e7cb] border-2 border-[#1e293b]">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
                  Room Code
                </span>
                <span className="font-mono-num text-2xl font-extrabold tracking-widest text-slate-900">
                  {room.code}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopyInvite}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-amber-50 border-2 border-[#1e293b] font-bold text-xs text-slate-900 cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Invite Copied!' : 'Copy Invite Link'}
              </button>
            </div>

            {/* Two House Rosters */}
            <div className="grid grid-cols-2 gap-3">
              {(['left', 'right'] as const).map((team) => {
                const list = team === 'left' ? leftPlayers : rightPlayers;
                const meta = TEAM_META[team];
                const isMyTeam = me?.team === team;

                return (
                  <div
                    key={team}
                    className="flex flex-col gap-2 p-3.5 rounded-xl bg-white border-2 border-[#1e293b]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display font-extrabold text-sm" style={{ color: meta.primary }}>
                        {meta.name}
                      </span>
                      <span className="font-mono-num text-xs font-bold text-slate-500">
                        {list.length} {list.length === 1 ? 'player' : 'players'}
                      </span>
                    </div>

                    <ul className="min-h-[60px] flex flex-col gap-1.5 text-sm">
                      {list.length === 0 ? (
                        <li className="text-xs italic text-slate-400">
                          {room.fillWithBots ? 'Rival AI Neighbours' : 'Empty House'}
                        </li>
                      ) : (
                        list.map((p) => (
                          <li key={p.id} className="flex items-center justify-between text-xs font-bold text-slate-800">
                            <span className="truncate">
                              {p.name} {p.id === playerId ? '(You)' : ''}
                            </span>
                            {p.isHost && <span className="text-[10px] text-amber-700 font-bold">HOST</span>}
                          </li>
                        ))
                      )}
                    </ul>

                    <button
                      type="button"
                      disabled={isMyTeam}
                      onClick={() => onSwitchTeam(team)}
                      className="w-full py-1.5 rounded-lg text-xs font-bold border-2 border-[#1e293b] bg-[#f6e7cb] hover:bg-[#ebd5ae] disabled:opacity-45 cursor-pointer disabled:cursor-default"
                    >
                      {isMyTeam ? 'Your House' : `Join ${meta.shortName}`}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Room World Mode, Seed & House Map Controls */}
            <div className="p-3.5 rounded-xl bg-[#f6e7cb] border-2 border-[#d4b88c] flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {(['templates', 'procedural', 'mixed'] as const).map((wm) => (
                    <button
                      key={wm}
                      type="button"
                      disabled={!isHost}
                      onClick={() => onUpdateMapSettings(room.mirrorMode, room.enabledMaps, wm, room.worldSeed)}
                      className={`px-2 py-1 rounded-lg border-2 font-display text-[11px] font-extrabold capitalize cursor-pointer disabled:cursor-default ${
                        room.worldMode === wm
                          ? 'bg-[#2563eb] text-white border-[#1e293b]'
                          : 'bg-white text-slate-700 border-[#1e293b]/40'
                      }`}
                    >
                      {wm}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={room.mirrorMode}
                  disabled={!isHost}
                  onClick={() =>
                    onUpdateMapSettings(!room.mirrorMode, room.enabledMaps, room.worldMode, room.worldSeed)
                  }
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border-2 border-[#1e293b] font-display text-[11px] font-extrabold cursor-pointer disabled:opacity-70 disabled:cursor-default ${
                    room.mirrorMode ? 'bg-[#2563eb] text-white' : 'bg-white text-slate-800'
                  }`}
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                  Mirror: {room.mirrorMode ? 'ON' : 'OFF'}
                </button>
              </div>

              {room.worldMode !== 'templates' && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    aria-label="Room world seed"
                    maxLength={20}
                    disabled={!isHost}
                    value={room.worldSeed}
                    onChange={(e) =>
                      onUpdateMapSettings(room.mirrorMode, room.enabledMaps, room.worldMode, e.target.value)
                    }
                    placeholder="Random seed each match"
                    className="flex-1 px-2.5 py-1 rounded-lg bg-white border-2 border-[#1e293b] font-mono-num text-xs font-bold uppercase text-slate-900 disabled:opacity-70"
                  />
                  {isHost && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateMapSettings(
                          room.mirrorMode,
                          room.enabledMaps,
                          room.worldMode,
                          generateRandomSeed()
                        )
                      }
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#d9483b] text-white border-2 border-[#1e293b] font-bold text-[11px] cursor-pointer"
                    >
                      <Dices className="w-3.5 h-3.5" />
                      Roll
                    </button>
                  )}
                </div>
              )}

              {room.worldMode !== 'procedural' && (
                <div className="flex flex-wrap gap-1.5">
                  {HOUSE_MAP_ORDER.map((mapId) => {
                    const active = room.enabledMaps.includes(mapId);
                    const isLast = active && room.enabledMaps.length <= 1;
                    return (
                      <button
                        key={mapId}
                        type="button"
                        aria-pressed={active}
                        disabled={!isHost || isLast}
                        onClick={() => {
                          const next = active
                            ? room.enabledMaps.filter((id) => id !== mapId)
                            : [...room.enabledMaps, mapId];
                          onUpdateMapSettings(room.mirrorMode, next, room.worldMode, room.worldSeed);
                        }}
                        className={`px-2.5 py-1 rounded-lg border-2 text-[11px] font-bold transition-colors cursor-pointer disabled:cursor-default ${
                          active
                            ? 'bg-emerald-600 text-white border-[#1e293b]'
                            : 'bg-white/70 text-slate-500 border-slate-400 line-through'
                        }`}
                      >
                        {HOUSE_MAPS[mapId].name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Bot Fill Toggle & Start Button */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t-2 border-[#e6d5b8]">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={room.fillWithBots}
                  disabled={!isHost}
                  onChange={(e) => onToggleBots(e.target.checked)}
                  className="w-4 h-4 accent-[#2563eb]"
                />
                Fill empty house with Rival AI
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="px-3.5 py-2 rounded-xl bg-[#f6e7cb] hover:bg-[#ebd5ae] border-2 border-[#1e293b] font-bold text-xs text-slate-900 cursor-pointer"
                >
                  Leave
                </button>

                {isHost ? (
                  <button
                    type="button"
                    onClick={onStartMatch}
                    className="font-display flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#d9483b] hover:bg-[#c53b2f] text-white font-bold text-sm border-2 border-[#1e293b] shadow-[0_3px_0_#1e293b] cursor-pointer active:translate-y-0.5"
                  >
                    <Users className="w-4 h-4" />
                    Start Match
                  </button>
                ) : (
                  <span className="text-xs font-bold text-slate-600">Waiting for host to start...</span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
