import type { WeaponId } from '../game/types';

export function TitleCrestSvg() {
  return (
    <svg
      viewBox="0 0 600 132"
      className="w-full max-w-[540px] h-auto drop-shadow-[0_6px_0_rgba(24,32,42,0.42)]"
      role="img"
      aria-label="The Neighbourhood"
    >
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
      <path d="M68 96 V76 L82 66 L96 76 V96 Z" fill="#d9483b" stroke="#1e293b" strokeWidth="2.5" strokeLinejoin="round" />
      <rect x="78" y="83" width="8" height="13" fill="#fef08a" stroke="#1e293b" strokeWidth="1.8" />

      {/* Right mini Oak house silhouette */}
      <path d="M504 96 V76 L518 66 L532 76 V96 Z" fill="#2563eb" stroke="#1e293b" strokeWidth="2.5" strokeLinejoin="round" />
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
}

export function WeaponIcon({ weapon, className = 'w-6 h-6' }: { weapon: WeaponId; className?: string }) {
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
}

export function VitalityPip({
  hp,
  maxHp,
  alive,
  teamColor,
  name,
  weaponLabel,
  isActive = false,
}: {
  hp: number;
  maxHp: number;
  alive: boolean;
  teamColor: string;
  name: string;
  weaponLabel?: string;
  isActive?: boolean;
}) {
  const ratio = alive ? hp / Math.max(1, maxHp) : 0;
  const state = !alive ? 'empty' : ratio > 0.6 ? 'full' : 'cracked';
  const titleText = weaponLabel ? `${name} (${weaponLabel}): ${hp}/${maxHp} HP` : `${name}: ${hp}/${maxHp} HP`;

  return (
    <div
      className={`flex flex-col items-center gap-0.5 rounded-md xl:rounded-lg px-0.5 py-0.5 transition-transform ${
        isActive && alive ? 'ring-2 ring-amber-400 bg-amber-100/80 scale-105' : ''
      }`}
      title={titleText}
    >
      <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 xl:w-5 xl:h-5" aria-label={`${name} ${alive ? `${hp} HP` : 'KO'}`}>
        {state === 'empty' ? (
          <>
            <circle cx="12" cy="12" r="9" fill="rgba(15, 23, 42, 0.35)" stroke="#334155" strokeWidth="2" />
            <path d="M8.5 8.5 L15.5 15.5 M15.5 8.5 L8.5 15.5" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="12" cy="12" r="9" fill={teamColor} stroke="#0f172a" strokeWidth="2.2" />
            <path d="M7.5 9.2 A5.5 5.5 0 0 1 14 6.5" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.8" strokeLinecap="round" />
            {state === 'cracked' && (
              <path
                d="M11 4 L13 10 L9.5 13.5 L13.5 19.5"
                fill="none"
                stroke="#0f172a"
                strokeWidth="2"
                strokeLinejoin="round"
              />
            )}
          </>
        )}
      </svg>
      <span className="hidden xl:inline font-mono-num text-[9px] font-bold text-slate-900 leading-none">
        {alive ? `${Math.round(hp)}` : 'KO'}
      </span>
    </div>
  );
}
