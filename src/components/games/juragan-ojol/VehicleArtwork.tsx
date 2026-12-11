'use client';

export type VehicleArtId =
  | 'hondo-beot'
  | 'yamaho-nmaxi'
  | 'daihatsi-aylo'
  | 'toyoda-avanzo'
  | 'wuling-cloud'
  | 'byd-m6'
  | 'toyoda-zenix'
  | 'toyoda-alphard';

interface VehicleArtworkProps {
  artId: string;
  brand: string;
  compact?: boolean;
}

const ART_STYLES: Record<
  string,
  {
    bgFrom: string;
    bgTo: string;
    bodyColor: string;
    accentColor: string;
    glassColor: string;
    isMotor?: boolean;
    isLuxury?: boolean;
    isEv?: boolean;
  }
> = {
  'hondo-beot': {
    bgFrom: '#0E3A40',
    bgTo: '#071C20',
    bodyColor: '#EF4444',
    accentColor: '#FCA5A5',
    glassColor: '#1E293B',
    isMotor: true,
  },
  'yamaho-nmaxi': {
    bgFrom: '#10374A',
    bgTo: '#081B26',
    bodyColor: '#1E293B',
    accentColor: '#38BDF8',
    glassColor: '#0F172A',
    isMotor: true,
  },
  'daihatsi-aylo': {
    bgFrom: '#3B2810',
    bgTo: '#1A1207',
    bodyColor: '#F59E0B',
    accentColor: '#FDE68A',
    glassColor: '#0F172A',
  },
  'toyoda-avanzo': {
    bgFrom: '#1B2A38',
    bgTo: '#0B131B',
    bodyColor: '#CBD5E1',
    accentColor: '#64F7B8',
    glassColor: '#0F172A',
  },
  'wuling-cloud': {
    bgFrom: '#123A42',
    bgTo: '#071B20',
    bodyColor: '#7DD3FC',
    accentColor: '#38BDF8',
    glassColor: '#0B192C',
    isEv: true,
  },
  'byd-m6': {
    bgFrom: '#0F3D36',
    bgTo: '#061D1A',
    bodyColor: '#34D399',
    accentColor: '#6EE7B7',
    glassColor: '#06201E',
    isEv: true,
  },
  'toyoda-zenix': {
    bgFrom: '#1E293B',
    bgTo: '#0B1120',
    bodyColor: '#F8FAFC',
    accentColor: '#38BDF8',
    glassColor: '#0F172A',
    isEv: true,
  },
  'toyoda-alphard': {
    bgFrom: '#3A2A12',
    bgTo: '#161006',
    bodyColor: '#18181B',
    accentColor: '#FBBF24',
    glassColor: '#09090B',
    isLuxury: true,
  },
};

export function VehicleArtwork({ artId, brand, compact = false }: VehicleArtworkProps) {
  const cfg = ART_STYLES[artId] ?? ART_STYLES['toyoda-avanzo'];

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-white/10 ${compact ? 'h-16 w-24 shrink-0' : 'h-24 w-full'}`}
      style={{ background: `linear-gradient(135deg, ${cfg.bgFrom}, ${cfg.bgTo})` }}
    >
      {/* Badge Brand & EV/VIP */}
      <div className="absolute top-1.5 left-2 z-10 flex items-center gap-1">
        <span className="rounded bg-black/50 px-1.5 py-0.5 text-[9px] font-black tracking-wider text-white uppercase backdrop-blur">
          {brand}
        </span>
        {cfg.isEv && (
          <span className="rounded bg-emerald-400/20 px-1.5 py-0.5 text-[8px] font-extrabold text-emerald-300">
            EV / HYBRID
          </span>
        )}
        {cfg.isLuxury && (
          <span className="rounded bg-amber-400/25 px-1.5 py-0.5 text-[8px] font-extrabold text-amber-300">
            VIP EXECUTIVE
          </span>
        )}
      </div>

      {/* Studio SVG Render */}
      <svg viewBox="0 0 240 100" className="h-full w-full">
        {/* Studio spotlight & floor shadow */}
        <ellipse cx="120" cy="84" rx="88" ry="7" fill="rgba(0,0,0,0.55)" />
        <line x1="20" y1="84" x2="220" y2="84" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />

        {cfg.isMotor ? (
          <g>
            {/* Roda Belakang & Depan */}
            <circle cx="76" cy="70" r="14" fill="#111827" stroke="#64748B" strokeWidth="3" />
            <circle cx="76" cy="70" r="6" fill="#94A3B8" />
            <circle cx="164" cy="70" r="14" fill="#111827" stroke="#64748B" strokeWidth="3" />
            <circle cx="164" cy="70" r="6" fill="#94A3B8" />
            {/* Bodi Skuter */}
            <path
              d="M66 56 L92 48 L112 58 L138 56 L146 34 L158 34 L162 58 L148 68 L84 68 Z"
              fill={cfg.bodyColor}
            />
            {/* Jok & Stang */}
            <path d="M76 47 Q96 42 114 48 L110 53 L74 53 Z" fill="#0F172A" />
            <rect x="139" y="25" width="14" height="5" rx="2.5" fill="#CBD5E1" />
            {/* Lampu Depan LED */}
            <polygon points="158,42 166,45 162,52 155,50" fill="#FEF08A" />
            <path d="M90 56 L132 56" stroke={cfg.accentColor} strokeWidth="2.5" strokeLinecap="round" />
          </g>
        ) : cfg.isLuxury ? (
          <g>
            {/* Bodi MPV Boxy Luxury (Alphard) */}
            <path
              d="M36 68 L36 36 Q38 26 50 26 L168 26 Q182 26 192 42 L206 48 Q210 52 210 68 Z"
              fill={cfg.bodyColor}
            />
            {/* Kaca Kabin Luas */}
            <path
              d="M46 31 L164 31 L182 44 L46 44 Z"
              fill={cfg.glassColor}
              stroke="#52525B"
              strokeWidth="1"
            />
            {/* Pilar & Trim Chrome Emas */}
            <line x1="92" y1="30" x2="92" y2="66" stroke="#3F3F46" strokeWidth="2" />
            <line x1="142" y1="30" x2="142" y2="66" stroke="#3F3F46" strokeWidth="2" />
            <line x1="42" y1="54" x2="204" y2="54" stroke={cfg.accentColor} strokeWidth="2.5" />
            {/* Headlight & Taillight */}
            <rect x="196" y="47" width="12" height="5" rx="2" fill="#FEF08A" />
            <rect x="36" y="45" width="6" height="8" rx="1.5" fill="#EF4444" />
            {/* Roda Velg Alloy */}
            <circle cx="72" cy="70" r="13" fill="#09090B" stroke="#D4D4D8" strokeWidth="2.5" />
            <circle cx="72" cy="70" r="6" fill="#FBBF24" />
            <circle cx="172" cy="70" r="13" fill="#09090B" stroke="#D4D4D8" strokeWidth="2.5" />
            <circle cx="172" cy="70" r="6" fill="#FBBF24" />
          </g>
        ) : (
          <g>
            {/* Bodi Aerodinamis MPV / EV (BYD M6, Wuling Cloud, Zenix, Avanzo, Aylo) */}
            <path
              d="M38 68 L42 46 Q52 28 82 28 L148 28 Q174 28 190 45 L206 50 Q210 55 208 68 Z"
              fill={cfg.bodyColor}
            />
            {/* Kaca Jendela */}
            <path
              d="M62 33 L146 33 L176 45 L56 45 Z"
              fill={cfg.glassColor}
              stroke="rgba(255,255,255,0.2)"
              strokeWidth="1"
            />
            {/* Pilar Pintu & Garis Karakter */}
            <line x1="112" y1="32" x2="112" y2="65" stroke="rgba(15,23,42,0.45)" strokeWidth="2" />
            <path d="M54 55 Q125 52 194 56" stroke={cfg.accentColor} strokeWidth="2" fill="none" />
            {/* Lampu LED DRL */}
            <path d="M192 48 L206 51 L202 55 L190 52 Z" fill="#E0F2FE" />
            <rect x="39" y="47" width="7" height="6" rx="2" fill="#F87171" />
            {/* Roda */}
            <circle cx="74" cy="70" r="13" fill="#0F172A" stroke="#94A3B8" strokeWidth="2.5" />
            <circle cx="74" cy="70" r="5.5" fill="#E2E8F0" />
            <circle cx="172" cy="70" r="13" fill="#0F172A" stroke="#94A3B8" strokeWidth="2.5" />
            <circle cx="172" cy="70" r="5.5" fill="#E2E8F0" />
          </g>
        )}
      </svg>
    </div>
  );
}
