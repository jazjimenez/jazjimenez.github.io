// Hand-drawn two-tone risograph / Y2K print-OS app icons.
// Colours come from CSS custom properties (--ico-ink, --ico-paper, --ico-tint) set on .desktop,
// so every icon flips cleanly between Day (cobalt ink on white paper) and Night (cream on blueprint navy).

export type IconKind = 'folder' | 'about' | 'pdf' | 'credentials' | 'tagabaybay' | 'terminal' | 'films' | 'contact' | 'doc' | 'room'

const SPARKLE = 'M50 0C54 34 66 46 100 50C66 54 54 66 50 100C46 66 34 54 0 50C34 46 46 34 50 0Z'
const INK = 'var(--ico-ink, #3034b8)'
const PAPER = 'var(--ico-paper, #ffffff)'
const TINT = 'var(--ico-tint, #d8daf6)'

export function AppIcon({ kind, size = 48 }: { kind: IconKind; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="app-icon">
      {ICONS[kind]}
    </svg>
  )
}

/** Framed print tile with a crisp hard offset ink shadow. */
const frameTile = (filled = false) => (
  <>
    <rect x="9" y="9" width="49" height="49" rx="7" fill={INK} />
    <rect x="5" y="5" width="49" height="49" rx="7" fill={filled ? INK : PAPER} stroke={INK} strokeWidth="2.8" />
  </>
)

const ICONS: Record<IconKind, React.ReactNode> = {
  folder: (
    <>
      {/* hard offset shadow */}
      <path d="M9 21a4 4 0 0 1 4-4h13l4.5 5H55a4 4 0 0 1 4 4v26a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4z" fill={INK} />
      {/* back tab */}
      <path d="M5 17a4 4 0 0 1 4-4h13l4.5 5H51a4 4 0 0 1 4 4v5H5z" fill={INK} stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
      {/* front paper face */}
      <rect x="5" y="22" width="50" height="30" rx="4" fill={PAPER} stroke={INK} strokeWidth="2.8" />
      {/* retro horizontal print stripes + sparkle */}
      <line x1="11" y1="30" x2="36" y2="30" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
      <line x1="11" y1="36" x2="29" y2="36" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
      <rect x="11" y="42" width="16" height="4" rx="2" fill={TINT} />
      <path d={SPARKLE} transform="translate(38 33) scale(0.12)" fill={INK} />
    </>
  ),
  about: (
    <>
      {frameTile(false)}
      {/* crisp header band */}
      <rect x="10" y="10" width="39" height="9" rx="2" fill={TINT} />
      {/* minimalist bust silhouette */}
      <circle cx="29.5" cy="26" r="7.5" fill={INK} />
      <path d="M16.5 48c1.5-8.5 7-12 13-12s11.5 3.5 13 12z" fill={INK} />
      <path d={SPARKLE} transform="translate(39 11) scale(0.1)" fill={INK} />
    </>
  ),
  pdf: (
    <>
      {/* hard offset shadow */}
      <path d="M15 9h23l12 12v34a3 3 0 0 1-3 3H15a3 3 0 0 1-3-3V12a3 3 0 0 1 3-3z" fill={INK} />
      {/* paper page */}
      <path d="M11 5h23l12 12v34a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3z" fill={PAPER} stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
      <path d="M34 5v12h12" fill={TINT} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
      <line x1="14" y1="21" x2="29" y2="21" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
      <line x1="14" y1="27" x2="36" y2="27" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
      {/* solid ink PDF stamp */}
      <rect x="11" y="34" width="32" height="14" rx="2.5" fill={INK} />
      <text x="27" y="44.5" textAnchor="middle" fontSize="10.5" fontWeight="800" fill={PAPER} fontFamily="'JetBrains Mono', monospace">
        PDF
      </text>
    </>
  ),
  credentials: (
    <>
      {frameTile(false)}
      {/* framed certificate border */}
      <rect x="10" y="10" width="39" height="24" rx="2" fill={TINT} stroke={INK} strokeWidth="2" />
      <line x1="15" y1="17" x2="44" y2="17" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
      <line x1="19" y1="24" x2="40" y2="24" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      {/* ribbon rosette seal */}
      <path d="M25 40l-4 11 8.5-3.5L38 51l-4-11" fill={INK} />
      <circle cx="29.5" cy="36" r="8.5" fill={PAPER} stroke={INK} strokeWidth="2.6" />
      <path d={SPARKLE} transform="translate(24 30.5) scale(0.11)" fill={INK} />
    </>
  ),
  tagabaybay: (
    <>
      {frameTile(true)}
      <rect x="9.5" y="9.5" width="40" height="40" rx="4" fill="none" stroke={PAPER} strokeWidth="1.5" strokeDasharray="3 3" opacity="0.65" />
      <text x="29.5" y="40" textAnchor="middle" fontSize="29" fill={PAPER} fontFamily="'Noto Sans Tagalog', sans-serif">
        ᜊ
      </text>
      <path d={SPARKLE} transform="translate(38 11) scale(0.09)" fill={PAPER} />
    </>
  ),
  terminal: (
    <>
      {frameTile(true)}
      {/* retro titlebar strip */}
      <rect x="5" y="5" width="49" height="12" rx="5" fill={PAPER} stroke={INK} strokeWidth="2.6" />
      <line x1="18" y1="11" x2="47" y2="11" stroke={INK} strokeWidth="2" />
      <rect x="10" y="9" width="4.5" height="4.5" fill={INK} />
      {/* >_ prompt */}
      <path d="M15 27l8 6-8 6" stroke={PAPER} strokeWidth="3.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="27" y="37" width="15" height="4" rx="1.5" fill={PAPER} />
    </>
  ),
  films: (
    <>
      {frameTile(false)}
      <rect x="11" y="15" width="37" height="29" rx="2.5" fill={INK} />
      {[14, 22, 30, 38].map((x) => (
        <g key={x}>
          <rect x={x} y="17.5" width="4.5" height="3.2" rx="0.5" fill={PAPER} />
          <rect x={x} y="38.3" width="4.5" height="3.2" rx="0.5" fill={PAPER} />
        </g>
      ))}
      <path d="M25.5 24l10 5.5-10 5.5z" fill={PAPER} />
    </>
  ),
  contact: (
    <>
      {frameTile(false)}
      <rect x="11" y="17" width="37" height="26" rx="3" fill={TINT} stroke={INK} strokeWidth="2.6" />
      <path d="M12 18.5L29.5 32 47 18.5" stroke={INK} strokeWidth="2.6" fill="none" strokeLinejoin="round" />
      <path d="M12 41.5L23 31M47 41.5L36 31" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d={SPARKLE} transform="translate(38 9.5) scale(0.095)" fill={INK} />
    </>
  ),
  doc: (
    <>
      <path d="M15 9h23l12 12v34a3 3 0 0 1-3 3H15a3 3 0 0 1-3-3V12a3 3 0 0 1 3-3z" fill={INK} />
      <path d="M11 5h23l12 12v34a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3z" fill={PAPER} stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
      <path d="M34 5v12h12" fill={TINT} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
      <rect x="14" y="16" width="15" height="5" rx="1" fill={INK} />
      {[27, 34, 41, 47].map((y) => (
        <rect key={y} x="14" y={y} width={y === 47 ? 15 : 26} height="2.8" rx="1.4" fill={INK} opacity={y === 47 ? 0.55 : 0.85} />
      ))}
    </>
  ),
  room: (
    <>
      {frameTile(true)}
      {/* Kwarto four-point star emblem + subtle orbit ring */}
      <ellipse cx="29.5" cy="29.5" rx="20" ry="8" transform="rotate(-24 29.5 29.5)" fill="none" stroke={PAPER} strokeWidth="1.8" opacity="0.7" />
      <path d={SPARKLE} transform="translate(14.5 14.5) scale(0.3)" fill={PAPER} />
      <path d={SPARKLE} transform="translate(38 12) scale(0.09)" fill={PAPER} />
    </>
  ),
}
