import { memo, useEffect, useRef, useState } from 'react';
import type { NeighborPassiveId, WeaponId } from '../game/types';

export const NEIGHBOR_PASSIVE_META: Record<
  NeighborPassiveId,
  { label: string; shortLabel: string; desc: string; color: string }
> = {
  hard_hat: {
    label: 'Hard Hat',
    shortLabel: 'ARMOR',
    desc: '-40% falling debris crush damage',
    color: '#eab308',
  },
  glass_cannon: {
    label: 'Glass Cannon',
    shortLabel: 'PWR+',
    desc: '+15% direct shot power, lower max HP',
    color: '#ef4444',
  },
  shield_tech: {
    label: 'Shield Tech',
    shortLabel: 'SHLD',
    desc: 'Starts with a 20 HP energy forcefield',
    color: '#0ea5e9',
  },
  medic_chef: {
    label: 'Medic Chef',
    shortLabel: 'HEAL',
    desc: 'Heals lowest-HP ally +8 HP on direct hits',
    color: '#10b981',
  },
};

export const TitleCrestSvg = memo(function TitleCrestSvg({
  className = 'w-full max-w-[540px] h-auto drop-shadow-[0_6px_0_rgba(24,32,42,0.42)]',
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 600 132" className={className} role="img" aria-label="The Neighbourhood">
      {/* Wooden neighborhood street-sign plaque with roof overhang */}
      <path
        d="M36 44 L300 10 L564 44 L552 52 L300 21 L48 52 Z"
        fill="#b9382c"
        stroke="#1e293b"
        strokeWidth="4.5"
        strokeLinejoin="round"
      />
      <rect
        x="24"
        y="46"
        width="552"
        height="72"
        rx="14"
        fill="#f6e7cb"
        stroke="#1e293b"
        strokeWidth="4.5"
      />
      <rect
        x="33"
        y="54"
        width="534"
        height="56"
        rx="9"
        fill="#fff8eb"
        stroke="#d49456"
        strokeWidth="2.5"
      />
      {/* Corner brass rivets */}
      <circle cx="46" cy="67" r="3.5" fill="#94a3b8" stroke="#1e293b" strokeWidth="1.5" />
      <circle cx="554" cy="67" r="3.5" fill="#94a3b8" stroke="#1e293b" strokeWidth="1.5" />
      <circle cx="46" cy="97" r="3.5" fill="#94a3b8" stroke="#1e293b" strokeWidth="1.5" />
      <circle cx="554" cy="97" r="3.5" fill="#94a3b8" stroke="#1e293b" strokeWidth="1.5" />

      {/* Left mini Maple house silhouette */}
      <path
        d="M68 96 V76 L82 66 L96 76 V96 Z"
        fill="#d9483b"
        stroke="#1e293b"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <rect x="78" y="83" width="8" height="13" fill="#fef08a" stroke="#1e293b" strokeWidth="1.8" />

      {/* Right mini Oak house silhouette */}
      <path
        d="M504 96 V76 L518 66 L532 76 V96 Z"
        fill="#2563eb"
        stroke="#1e293b"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <rect x="514" y="83" width="8" height="13" fill="#bae6fd" stroke="#1e293b" strokeWidth="1.8" />

      {/* Title lettering with generous breathing room */}
      <text
        x="300"
        y="92"
        textAnchor="middle"
        fill="#1e293b"
        fontFamily="'Bricolage Grotesque', system-ui, sans-serif"
        fontWeight="800"
        fontSize="31"
        letterSpacing="0.4"
      >
        THE NEIGHBOURHOOD
      </text>
    </svg>
  );
});

export const WeaponIcon = memo(function WeaponIcon({
  weapon,
  className = 'w-6 h-6',
}: {
  weapon: WeaponId;
  className?: string;
}) {
  switch (weapon) {
    case 'cow':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M5 7 L3 4 L8 6 Z" fill="#fef08a" stroke="#0f172a" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M19 7 L21 4 L16 6 Z" fill="#fef08a" stroke="#0f172a" strokeWidth="1.6" strokeLinejoin="round" />
          <circle cx="12" cy="12" r="8" fill="#ffffff" stroke="#0f172a" strokeWidth="1.8" />
          <ellipse cx="8.5" cy="9" rx="2.6" ry="2" fill="#1e293b" />
          <ellipse cx="15.5" cy="10.5" rx="2" ry="1.6" fill="#1e293b" />
          <ellipse cx="12" cy="15.2" rx="4.5" ry="2.8" fill="#fda4af" stroke="#0f172a" strokeWidth="1.4" />
          <circle cx="10.3" cy="15" r="0.9" fill="#0f172a" />
          <circle cx="13.7" cy="15" r="0.9" fill="#0f172a" />
        </svg>
      );
    case 'sniper':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.2" fill="rgba(239,68,68,0.14)" stroke="#dc2626" strokeWidth="1.8" />
          <line x1="12" y1="1.8" x2="12" y2="6.2" stroke="#0f172a" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="12" y1="17.8" x2="12" y2="22.2" stroke="#0f172a" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="1.8" y1="12" x2="6.2" y2="12" stroke="#0f172a" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="17.8" y1="12" x2="22.2" y2="12" stroke="#0f172a" strokeWidth="1.8" strokeLinecap="round" />
          <path
            d="M7 13.4 L13.5 13.4 L17.6 12 L13.5 10.6 L7 10.6 Z"
            fill="#f59e0b"
            stroke="#0f172a"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="1.5" fill="#ef4444" />
        </svg>
      );
    case 'bird':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="11" cy="13" r="7" fill="#475569" stroke="#0f172a" strokeWidth="1.8" />
          <path d="M17.5 11.5 L22 13 L17.5 15 Z" fill="#f97316" stroke="#0f172a" strokeWidth="1.4" strokeLinejoin="round" />
          <rect x="4.5" y="8.6" width="13" height="2.4" fill="#ef4444" />
          <ellipse cx="9.5" cy="14" rx="4" ry="2.2" fill="#cbd5e1" stroke="#0f172a" strokeWidth="1.2" />
          <circle cx="14.2" cy="11.5" r="1.3" fill="#ffffff" />
          <circle cx="14.5" cy="11.5" r="0.7" fill="#0f172a" />
        </svg>
      );
    case 'cannon':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M13 6 Q16 2 19 4" fill="none" stroke="#d97706" strokeWidth="2" strokeLinecap="round" />
          <circle cx="19.5" cy="4.2" r="2.2" fill="#facc15" />
          <circle cx="11" cy="14" r="7.5" fill="#1e293b" stroke="#020617" strokeWidth="1.8" />
          <path d="M7.5 16.5 A5 5 0 0 0 15.5 13" fill="none" stroke="#f97316" strokeWidth="2" strokeLinecap="round" />
          <circle cx="8.5" cy="11.5" r="2" fill="#ffffff" opacity="0.38" />
        </svg>
      );
    case 'boulder':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <polygon
            points="7,4 16,3.5 21,9.5 19.5,17.5 12.5,20.5 5,18 3,10.5"
            fill="#94a3b8"
            stroke="#0f172a"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <polygon points="7,4 15.5,4 13,10.5 5.5,10" fill="#cbd5e1" />
          <path d="M9 11 L13 13.5 L11.5 18" fill="none" stroke="#475569" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'babzooka':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M4 15 L2 19 L7.5 16.5 Z" fill="#dc2626" stroke="#0f172a" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M7.5 9.5 L4 6 L9.5 8 Z" fill="#dc2626" stroke="#0f172a" strokeWidth="1.4" strokeLinejoin="round" />
          <rect
            x="5.5"
            y="9"
            width="11"
            height="6"
            rx="1.8"
            transform="rotate(-24 11 12)"
            fill="#4d7c0f"
            stroke="#0f172a"
            strokeWidth="1.7"
          />
          <path
            d="M15.2 6.8 L21.5 7.2 L17.6 12.2 Z"
            fill="#f97316"
            stroke="#0f172a"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'firework':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <line x1="14" y1="15" x2="14" y2="22" stroke="#b45309" strokeWidth="2" strokeLinecap="round" />
          <rect x="8.5" y="9" width="7" height="10" rx="1.5" fill="#ffffff" stroke="#0f172a" strokeWidth="1.6" />
          <rect x="9" y="11.5" width="6" height="2.4" fill="#ef4444" />
          <rect x="9" y="15.2" width="6" height="2" fill="#ef4444" />
          <path d="M7 9.5 L12 2.2 L17 9.5 Z" fill="#ec4899" stroke="#0f172a" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      );
    case 'mole':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          {/* Burrowing Mole with yellow miner helmet & steel drill snout */}
          <ellipse cx="9.5" cy="14" rx="6.8" ry="5.6" fill="#78350f" stroke="#0f172a" strokeWidth="1.7" />
          <path d="M4.2 10.5 A5.5 5 0 0 1 14.5 10.5 Z" fill="#facc15" stroke="#0f172a" strokeWidth="1.5" strokeLinejoin="round" />
          <circle cx="9.5" cy="8.2" r="1.4" fill="#fef08a" stroke="#0f172a" strokeWidth="1" />
          <path d="M15 10.4 L22.2 13.8 L15 17.2 Z" fill="#cbd5e1" stroke="#0f172a" strokeWidth="1.6" strokeLinejoin="round" />
          <line x1="17" y1="11.4" x2="17" y2="16.2" stroke="#475569" strokeWidth="1.3" />
          <line x1="19.3" y1="12.5" x2="19.3" y2="15.1" stroke="#475569" strokeWidth="1.3" />
          <circle cx="11.8" cy="13" r="1.3" fill="#ffffff" />
          <circle cx="12.2" cy="13" r="0.7" fill="#0f172a" />
        </svg>
      );
    case 'boomerang':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          {/* Curved aerodynamic emerald & gold wrecking boomerang */}
          <path
            d="M4.2 8.2 C7.8 3.6 15.8 4.2 19.6 8.2 C21.2 9.9 20.8 17.2 17.4 19.8 C15.8 20.9 13.8 19.8 14.2 17.8 C15.2 14.2 14.8 11.4 12.6 10.2 C10.4 9.0 7.8 10.2 5.8 11.2 C4.1 11.9 3.0 9.7 4.2 8.2 Z"
            fill="#10b981"
            stroke="#0f172a"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M6.8 8.3 L9.4 6.6" stroke="#fde047" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M15.8 15.8 L18.2 14.2" stroke="#fde047" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      );
    case 'magnet':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          {/* U-shaped Magnet Vortex bomb with glowing poles & energy arcs */}
          <path
            d="M6.5 6.5 V13.2 A5.5 5.5 0 0 0 17.5 13.2 V6.5"
            fill="none"
            stroke="#0f172a"
            strokeWidth="6.4"
            strokeLinecap="butt"
          />
          <path
            d="M6.5 6.5 V13.2 A5.5 5.5 0 0 0 17.5 13.2 V6.5"
            fill="none"
            stroke="#a855f7"
            strokeWidth="3.6"
            strokeLinecap="butt"
          />
          <rect x="4.2" y="4.2" width="4.6" height="3.6" rx="0.8" fill="#e2e8f0" stroke="#0f172a" strokeWidth="1.4" />
          <rect x="15.2" y="4.2" width="4.6" height="3.6" rx="0.8" fill="#e2e8f0" stroke="#0f172a" strokeWidth="1.4" />
          <path d="M10.2 3.2 L12 5.4 L13.8 3.2" fill="none" stroke="#38bdf8" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="12" cy="9.2" r="1.4" fill="#fde047" />
        </svg>
      );
    case 'banana':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M4.5 9.5 Q12 22 20 8.5 Q12.5 14 4.5 9.5 Z"
            fill="#facc15"
            stroke="#0f172a"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="4.5" cy="9.5" r="1.4" fill="#713f12" />
          <circle cx="20" cy="8.5" r="1.3" fill="#713f12" />
        </svg>
      );
    case 'holy':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect x="10.6" y="2.2" width="2.8" height="6.8" fill="#fde047" stroke="#0f172a" strokeWidth="1.3" />
          <rect x="8" y="4.2" width="8" height="2.4" fill="#fde047" stroke="#0f172a" strokeWidth="1.3" />
          <circle cx="12" cy="14.5" r="6.8" fill="#eab308" stroke="#0f172a" strokeWidth="1.8" />
          <rect x="5.4" y="13.2" width="13.2" height="2.8" fill="#dc2626" stroke="#0f172a" strokeWidth="1.2" />
        </svg>
      );
    case 'donkey':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <ellipse cx="14.5" cy="5.5" rx="1.6" ry="3.5" fill="#94a3b8" stroke="#0f172a" strokeWidth="1.4" />
          <ellipse cx="17.8" cy="5.5" rx="1.6" ry="3.5" fill="#94a3b8" stroke="#0f172a" strokeWidth="1.4" />
          <rect x="4.5" y="15" width="3.5" height="6" rx="1" fill="#94a3b8" stroke="#0f172a" strokeWidth="1.4" />
          <rect x="14.5" y="15" width="3.5" height="6" rx="1" fill="#94a3b8" stroke="#0f172a" strokeWidth="1.4" />
          <rect x="3.5" y="10" width="15" height="7" rx="2.5" fill="#cbd5e1" stroke="#0f172a" strokeWidth="1.6" />
          <rect x="13" y="7.5" width="7.5" height="6" rx="1.8" fill="#cbd5e1" stroke="#0f172a" strokeWidth="1.6" />
          <circle cx="18" cy="10" r="0.9" fill="#0f172a" />
        </svg>
      );
  }
});

export interface VitalityPipProps {
  neighborId?: string;
  hp: number;
  maxHp: number;
  alive: boolean;
  teamColor: string;
  name: string;
  weaponLabel?: string;
  isActive?: boolean;
  shieldHp?: number;
  cooldownTurns?: number;
  bracedTurns?: number;
  lastStandActive?: boolean;
  passiveId?: NeighborPassiveId;
  weapon?: WeaponId;
  compactWeaponBadge?: boolean;
  onClick?: () => void;
  onSelectId?: (neighborId: string) => void;
  selectable?: boolean;
}

export const VitalityPip = memo(function VitalityPip({
  neighborId,
  hp,
  maxHp,
  alive,
  teamColor,
  name,
  weaponLabel,
  isActive = false,
  shieldHp = 0,
  cooldownTurns = 0,
  bracedTurns = 0,
  lastStandActive = false,
  passiveId,
  weapon,
  compactWeaponBadge = false,
  onClick,
  onSelectId,
  selectable = false,
}: VitalityPipProps) {
  const prevHpRef = useRef(hp);
  const damageTimerRef = useRef<number | null>(null);
  const [damageDelta, setDamageDelta] = useState<number | null>(null);

  useEffect(() => {
    return () => {
      if (damageTimerRef.current !== null) window.clearTimeout(damageTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const prev = prevHpRef.current;
    prevHpRef.current = hp;
    if (hp < prev) {
      if (damageTimerRef.current !== null) window.clearTimeout(damageTimerRef.current);
      setDamageDelta(Math.round(prev - hp));
      damageTimerRef.current = window.setTimeout(() => {
        damageTimerRef.current = null;
        setDamageDelta(null);
      }, 650);
    } else if (hp > prev) {
      if (damageTimerRef.current !== null) {
        window.clearTimeout(damageTimerRef.current);
        damageTimerRef.current = null;
      }
      setDamageDelta(null);
    }
  }, [hp]);

  const ratio = alive ? Math.max(0, Math.min(1, hp / Math.max(1, maxHp))) : 0;
  const state = !alive ? 'empty' : ratio > 0.6 ? 'full' : 'cracked';
  const hasShield = alive && shieldHp > 0;
  const isBraced = alive && bracedTurns > 0;
  const isCoolingDown = alive && cooldownTurns > 0;
  const isLastStand = alive && lastStandActive;
  const isFlashing = damageDelta !== null;
  const hpBarColor = ratio > 0.55 ? '#16a34a' : ratio > 0.28 ? '#f59e0b' : '#dc2626';
  const passiveMeta = passiveId ? NEIGHBOR_PASSIVE_META[passiveId] : null;

  const titleParts = [
    weaponLabel ? `${name} (${weaponLabel})` : name,
    alive ? `${Math.round(hp)}/${maxHp} HP` : 'KO',
  ];
  if (hasShield) titleParts.push(`Shield +${Math.round(shieldHp)}`);
  if (isBraced) titleParts.push(`Braced (${bracedTurns}T · -50% DMG)`);
  if (isLastStand) titleParts.push('LAST STAND (+20% Power & Aura)');
  if (passiveMeta) titleParts.push(`${passiveMeta.label}: ${passiveMeta.desc}`);
  if (isCoolingDown) titleParts.push(`RELOAD (${cooldownTurns}T)`);
  else if (selectable && alive) titleParts.push('Click to select shooter');
  const titleText = titleParts.join(' · ');

  const pipBody = (
    <>
      <div className="relative flex items-center justify-center">
        <svg
          viewBox="0 0 24 24"
          className={`w-3.5 h-3.5 sm:w-4 sm:h-4 xl:w-5 xl:h-5 transition-transform ${
            isFlashing ? 'scale-125' : ''
          }`}
          aria-hidden="true"
        >
          {(hasShield || isBraced) && (
            <circle
              cx="12"
              cy="12"
              r="10.8"
              fill={isBraced ? 'rgba(14, 165, 233, 0.28)' : 'rgba(56, 189, 248, 0.22)'}
              stroke={isBraced ? '#38bdf8' : '#0ea5e9'}
              strokeWidth={isBraced ? '2.4' : '2.1'}
              strokeDasharray={isBraced ? '4 2' : undefined}
            />
          )}
          {state === 'empty' ? (
            <>
              <circle cx="12" cy="12" r="8.8" fill="rgba(15, 23, 42, 0.35)" stroke="#334155" strokeWidth="2" />
              <path
                d="M8.5 8.5 L15.5 15.5 M15.5 8.5 L8.5 15.5"
                stroke="#94a3b8"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
            </>
          ) : (
            <>
              <circle
                cx="12"
                cy="12"
                r="8.8"
                fill={isFlashing ? '#ef4444' : teamColor}
                stroke={isLastStand ? '#fde047' : hasShield || isBraced ? '#bae6fd' : '#0f172a'}
                strokeWidth="2.2"
              />
              <path
                d="M7.5 9.2 A5.5 5.5 0 0 1 14 6.5"
                fill="none"
                stroke="rgba(255,255,255,0.62)"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              {state === 'cracked' && (
                <path
                  d="M11 4.5 L13 10 L9.5 13.5 L13.5 19"
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
              )}
              {isBraced && (
                <path
                  d="M12 7 L15.5 9 V12.5 C15.5 14.8 13.8 16.4 12 17.2 C10.2 16.4 8.5 14.8 8.5 12.5 V9 Z"
                  fill="rgba(224, 242, 254, 0.85)"
                  stroke="#0369a1"
                  strokeWidth="1.2"
                />
              )}
            </>
          )}
        </svg>

        {compactWeaponBadge && weapon && alive && (
          <span className="pointer-events-none absolute -bottom-1 -right-1 w-3 h-3 rounded-full bg-[#0f172a] border border-white flex items-center justify-center">
            <WeaponIcon weapon={weapon} className="w-2.5 h-2.5" />
          </span>
        )}

        {isCoolingDown && (
          <span
            aria-label="Reloading"
            className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-full bg-slate-950/60 text-amber-200 font-mono-num text-[7px] font-black leading-none"
          >
            {cooldownTurns}
          </span>
        )}

        {damageDelta !== null && (
          <span className="pointer-events-none absolute -top-3.5 left-1/2 -translate-x-1/2 px-1 rounded bg-red-600 text-white font-mono-num text-[8px] font-black leading-tight shadow-sm whitespace-nowrap">
            -{damageDelta}
          </span>
        )}
      </div>

      {/* Always-visible compact HP bar at all viewport widths */}
      <div className="w-4 sm:w-5 xl:w-6 h-1 rounded-full bg-slate-900/25 overflow-hidden">
        {alive && (
          <div
            className="h-full rounded-full transition-[width] duration-200"
            style={{
              width: `${Math.max(8, Math.round(ratio * 100))}%`,
              backgroundColor: isBraced || hasShield ? '#0ea5e9' : hpBarColor,
            }}
          />
        )}
      </div>

      <span className="hidden xl:inline font-mono-num text-[8.5px] font-bold text-slate-900 leading-none">
        {!alive ? 'KO' : isCoolingDown ? 'RELOAD' : `${Math.round(hp)}`}
      </span>
    </>
  );

  const baseClass = `relative flex flex-col items-center gap-0.5 rounded-md xl:rounded-lg px-0.5 py-0.5 transition-[transform,background-color] ${
    isCoolingDown ? 'opacity-55 grayscale-[35%]' : ''
  } ${
    isFlashing
      ? 'ring-2 ring-red-500 bg-red-100/90'
      : isLastStand
        ? 'ring-2 ring-orange-500 bg-amber-100/95 shadow-xs'
        : isActive && alive
          ? 'ring-2 ring-amber-400 bg-amber-100/90 scale-105 shadow-xs'
          : isBraced || hasShield
            ? 'ring-1 ring-sky-400/90 bg-sky-50/75'
            : ''
  }`;

  const canHandleSelect = Boolean(onClick || (onSelectId && neighborId));

  if (selectable && alive && canHandleSelect) {
    return (
      <button
        type="button"
        disabled={isCoolingDown}
        aria-label={`Select ${name} (${weaponLabel ?? 'neighbor'}, ${Math.round(hp)} HP${isCoolingDown ? ', reloading' : ''})`}
        aria-pressed={isActive}
        title={titleText}
        onClick={(e) => {
          e.currentTarget.blur();
          if (isCoolingDown) return;
          if (onClick) onClick();
          else if (onSelectId && neighborId) onSelectId(neighborId);
        }}
        className={`${baseClass} ${
          isCoolingDown
            ? 'cursor-not-allowed'
            : 'cursor-pointer hover:bg-amber-100/80 hover:scale-105 active:scale-95'
        } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563eb]`}
      >
        {pipBody}
      </button>
    );
  }

  return (
    <div className={baseClass} title={titleText} aria-label={`${name} ${alive ? `${Math.round(hp)} HP` : 'KO'}`}>
      {pipBody}
    </div>
  );
});
