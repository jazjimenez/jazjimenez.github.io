/**
 * Two-tone Y2K die-cut stickers in the site's cobalt halftone blue (#3034b8) and white (#ffffff).
 * Decorative only (aria-hidden) — paired with the printed poster on the landing page and tucked
 * into the left and right paper margins of the simple (CV) version.
 */

const SPARKLE_PATH = 'M50 0C54 34 66 46 100 50C66 54 54 66 50 100C46 66 34 54 0 50C34 46 46 34 50 0Z'

type StickerProps = {
  className?: string
}

/** 1. Y2K Wireframe Cyber Globe in a tilted die-cut oval with orbiting swoop & sparkle. */
export function GlobeSticker({ className = '', label = 'MNL · PH' }: StickerProps & { label?: string }) {
  return (
    <svg className={`y2k-sticker y2k-sticker--globe ${className}`} viewBox="0 0 180 120" aria-hidden focusable="false">
      {/* Die-cut white backing */}
      <ellipse cx="90" cy="60" rx="82" ry="50" className="st-cut" />
      {/* Outer cobalt frame */}
      <ellipse cx="90" cy="60" rx="76" ry="44" className="st-paper st-stroke-2" />
      <ellipse cx="90" cy="60" rx="70" ry="38" className="st-none st-stroke-thin" />
      {/* Wireframe globe */}
      <g transform="translate(49 60)">
        <circle r="25" className="st-paper st-stroke-2" />
        <ellipse rx="13" ry="25" className="st-none st-stroke-thin" />
        <ellipse rx="25" ry="10" className="st-none st-stroke-thin" />
        <line x1="-25" y1="0" x2="25" y2="0" className="st-stroke-thin" />
        <line x1="0" y1="-25" x2="0" y2="25" className="st-stroke-thin" />
        {/* Orbit ring */}
        <ellipse rx="33" ry="9" transform="rotate(-24)" className="st-none st-stroke-2" />
      </g>
      {/* Right cyber readout */}
      <text x="116" y="53" textAnchor="middle" className="st-mono st-mono--xs">
        WWW://14°N
      </text>
      <rect x="84" y="61" width="64" height="19" rx="9.5" className="st-fill" />
      <text x="116" y="74" textAnchor="middle" className="st-mono st-mono--inv">
        {label}
      </text>
      {/* Tiny corner sparkle */}
      <path d={SPARKLE_PATH} transform="translate(136 24) scale(0.15)" className="st-fill" />
    </svg>
  )
}

/** 2. Y2K Compact Disc (CD-R) sticker with spindle hole, data sheen wedges & slow spin. */
export function CdSticker({
  className = '',
  title = 'KWARTO.ISO',
  sub = '700MB · CD-R',
}: StickerProps & { title?: string; sub?: string }) {
  const uid = title.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'cd'
  return (
    <svg className={`y2k-sticker y2k-sticker--cd ${className}`} viewBox="0 0 150 150" aria-hidden focusable="false">
      <defs>
        <path id={`cd-top-${uid}`} d="M75 75 m-47 0 a47 47 0 1 1 94 0" />
        <path id={`cd-bot-${uid}`} d="M75 75 m-52 0 a52 52 0 1 0 104 0" />
      </defs>
      {/* Die-cut white border */}
      <circle cx="75" cy="75" r="70" className="st-cut" />
      {/* Disc body */}
      <circle cx="75" cy="75" r="64" className="st-fill" />
      {/* Specular Y2K reflection wedges (kept subtle enough for crisp disc lettering) */}
      <path d="M75 75 L34 25 A64 64 0 0 1 68 11 Z" className="st-paper" opacity="0.28" />
      <path d="M75 75 L118 124 A64 64 0 0 1 84 139 Z" className="st-paper" opacity="0.28" />
      <path d="M75 75 L18 52 A64 64 0 0 1 26 36 Z" className="st-paper" opacity="0.16" />
      {/* Outer crisp rim & data groove rings */}
      <circle cx="75" cy="75" r="64" className="st-none st-stroke-2" />
      <circle cx="75" cy="75" r="57" className="st-none st-stroke-white-thin" opacity="0.65" />
      <circle cx="75" cy="75" r="34" className="st-none st-stroke-white-thin" opacity="0.55" />
      {/* Rotating printed disc text */}
      <g className="st-spin-slow">
        <text className="st-cd-txt">
          <textPath href={`#cd-top-${uid}`} startOffset="50%" textAnchor="middle">
            {title}
          </textPath>
        </text>
        <text className="st-cd-sub">
          <textPath href={`#cd-bot-${uid}`} startOffset="50%" textAnchor="middle">
            {sub}
          </textPath>
        </text>
      </g>
      {/* Spindle hub */}
      <circle cx="75" cy="75" r="21" className="st-paper st-stroke-2" />
      <circle cx="75" cy="75" r="15" className="st-none st-stroke-thin" strokeDasharray="3 3" />
      <circle cx="75" cy="75" r="9.5" className="st-fill" />
      <circle cx="75" cy="75" r="7.5" className="st-paper" />
    </svg>
  )
}

/** 3. Y2K 18-point jagged starburst seal sticker. */
export function StarburstSticker({
  className = '',
  top = '100%',
  bottom = 'MNL',
}: StickerProps & { top?: string; bottom?: string }) {
  // 18-point alternating outer/inner starburst polygon centered at (70, 70)
  const pts: string[] = []
  const spikes = 18
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? 63 : 49
    const a = (i * Math.PI) / spikes - Math.PI / 2
    pts.push(`${(70 + Math.cos(a) * r).toFixed(1)},${(70 + Math.sin(a) * r).toFixed(1)}`)
  }
  const poly = pts.join(' ')
  return (
    <svg className={`y2k-sticker y2k-sticker--starburst ${className}`} viewBox="0 0 140 140" aria-hidden focusable="false">
      <polygon points={poly} className="st-cut" />
      <polygon points={poly} className="st-fill" />
      <circle cx="70" cy="70" r="42" className="st-none st-stroke-white-dash" />
      <g transform="rotate(-10 70 70)">
        <text x="70" y="67" textAnchor="middle" className="st-block st-block--burst st-block--inv">
          {top}
        </text>
        <text x="70" y="84" textAnchor="middle" className="st-mono st-mono--inv-lg">
          {bottom}
        </text>
      </g>
      <path d={SPARKLE_PATH} transform="translate(88 26) scale(0.15)" className="st-paper" />
    </svg>
  )
}

/** 4. Y2K Tech-Zine / CD Jewel-Case Barcode Spec Label. */
export function BarcodeSticker({
  className = '',
  code = 'KW-2027-MNL',
  tag = 'CAT.014',
}: StickerProps & { code?: string; tag?: string }) {
  const bars = [
    [16, 4], [23, 2], [28, 5], [36, 2], [41, 3], [47, 6], [56, 2], [61, 4],
    [68, 2], [73, 5], [81, 3], [87, 2], [92, 6], [101, 2], [106, 4], [113, 2],
    [118, 5], [126, 2], [131, 3], [137, 5], [145, 2], [150, 4], [157, 3],
  ]
  return (
    <svg className={`y2k-sticker y2k-sticker--barcode ${className}`} viewBox="0 0 176 92" aria-hidden focusable="false">
      <rect x="4" y="4" width="168" height="84" rx="8" className="st-cut" />
      <rect x="8" y="8" width="160" height="76" rx="5" className="st-paper st-stroke-2" />
      {/* Top header strip */}
      <path d="M8 13 a5 5 0 0 1 5 -5 h150 a5 5 0 0 1 5 5 v15 h-160 z" className="st-fill" />
      <text x="16" y="21" className="st-mono st-mono--inv">
        {tag}
      </text>
      <text x="160" y="21" textAnchor="end" className="st-mono st-mono--inv">
        ★ Y2K PRINT
      </text>
      {/* Crisp barcode bars */}
      <g className="st-fill">
        {bars.map(([x, w], i) => (
          <rect key={i} x={x} y="34" width={w} height="30" />
        ))}
      </g>
      <text x="88" y="77" textAnchor="middle" className="st-mono st-mono--sm" letterSpacing="2">
        {code}
      </text>
    </svg>
  )
}

/** 5. Y2K Baybayin Pill Sticker (ᜃ᜔ᜏᜇ᜔ᜆᜓ = Kwarto). */
export function BaybayinSticker({ className = '' }: StickerProps) {
  return (
    <svg className={`y2k-sticker y2k-sticker--baybayin ${className}`} viewBox="0 0 166 76" aria-hidden focusable="false">
      <rect x="4" y="4" width="158" height="68" rx="34" className="st-cut" />
      <rect x="8" y="8" width="150" height="60" rx="30" className="st-fill" />
      <rect x="13" y="13" width="140" height="50" rx="25" className="st-none st-stroke-white-thin" />
      <path d={SPARKLE_PATH} transform="translate(20 27) scale(0.2)" className="st-paper" />
      <path d={SPARKLE_PATH} transform="translate(126 27) scale(0.2)" className="st-paper" />
      <text x="83" y="42" textAnchor="middle" className="st-baybayin">
        ᜃ᜔ᜏᜇ᜔ᜆᜓ
      </text>
      <text x="83" y="56" textAnchor="middle" className="st-mono st-mono--inv-xs" letterSpacing="1.6">
        KWARTO // MNL
      </text>
    </svg>
  )
}

/** 6. Y2K Stretched Oval Bumper Sticker with orbiting star swoop. */
export function OvalSticker({
  className = '',
  text = 'TAGLISH NLP',
  sub = 'FILIPINO LANG TECH',
}: StickerProps & { text?: string; sub?: string }) {
  return (
    <svg className={`y2k-sticker y2k-sticker--oval ${className}`} viewBox="0 0 184 96" aria-hidden focusable="false">
      <ellipse cx="92" cy="48" rx="86" ry="42" className="st-cut" />
      <ellipse cx="92" cy="48" rx="80" ry="36" className="st-paper st-stroke-2" />
      <ellipse cx="92" cy="48" rx="73" ry="30" className="st-none st-stroke-thin" strokeDasharray="4 3" />
      {/* Orbit arc */}
      <path d="M18 62 C44 12, 140 12, 166 34" className="st-none st-stroke-thin" opacity="0.5" />
      <path d={SPARKLE_PATH} transform="translate(16 36) scale(0.18)" className="st-fill" />
      <path d={SPARKLE_PATH} transform="translate(150 40) scale(0.16)" className="st-fill" />
      <text x="92" y="47" textAnchor="middle" className="st-block st-block--oval">
        {text}
      </text>
      <text x="92" y="64" textAnchor="middle" className="st-mono st-mono--xs">
        {sub}
      </text>
    </svg>
  )
}

/** 7. Y2K 3.5" Floppy Disk Sticker (nod to databases & SQL). */
export function FloppySticker({
  className = '',
  label = 'SQL.DB',
  sub = '1.44 MB',
}: StickerProps & { label?: string; sub?: string }) {
  return (
    <svg className={`y2k-sticker y2k-sticker--floppy ${className}`} viewBox="0 0 128 128" aria-hidden focusable="false">
      {/* Die-cut chamfered square */}
      <path d="M12 8 H100 L120 28 V116 A4 4 0 0 1 116 120 H12 A4 4 0 0 1 8 116 V12 A4 4 0 0 1 12 8 Z" className="st-cut" />
      {/* Floppy blue shell */}
      <path d="M15 12 H98 L116 30 V113 A3 3 0 0 1 113 116 H15 A3 3 0 0 1 12 113 V15 A3 3 0 0 1 15 12 Z" className="st-fill" />
      {/* Metal sliding shutter */}
      <rect x="34" y="12" width="52" height="34" rx="2" className="st-paper st-stroke-2" />
      <rect x="64" y="18" width="12" height="22" rx="1" className="st-fill" />
      {/* Write-protect notch */}
      <rect x="19" y="20" width="7" height="7" rx="1" className="st-paper" />
      {/* Paper label */}
      <rect x="24" y="56" width="80" height="54" rx="3" className="st-paper st-stroke-thin" />
      <rect x="24" y="56" width="80" height="12" rx="2" className="st-fill" opacity="0.16" />
      <line x1="30" y1="84" x2="98" y2="84" className="st-stroke-thin" opacity="0.35" />
      <line x1="30" y1="96" x2="98" y2="96" className="st-stroke-thin" opacity="0.35" />
      <text x="64" y="80" textAnchor="middle" className="st-block st-block--xs">
        {label}
      </text>
      <text x="64" y="105" textAnchor="middle" className="st-mono st-mono--xs">
        {sub}
      </text>
    </svg>
  )
}

/** 8. Classic Y2K Mini OS Dialog Window Sticker. */
export function WindowSticker({
  className = '',
  title = 'KW.EXE',
  line1 = '> SELECT *',
  line2 = '  FROM kwarto;',
}: StickerProps & { title?: string; line1?: string; line2?: string }) {
  return (
    <svg className={`y2k-sticker y2k-sticker--window ${className}`} viewBox="0 0 174 108" aria-hidden focusable="false">
      {/* Die-cut border */}
      <rect x="4" y="4" width="166" height="100" rx="6" className="st-cut" />
      {/* Offset Y2K hard shadow */}
      <rect x="13" y="13" width="152" height="86" rx="3" className="st-fill" />
      {/* Main window frame */}
      <rect x="8" y="8" width="152" height="86" rx="3" className="st-paper st-stroke-2" />
      {/* Titlebar */}
      <rect x="8" y="8" width="152" height="22" rx="2" className="st-fill" />
      {/* Classic retro titlebar stripes */}
      <line x1="15" y1="15" x2="36" y2="15" className="st-stroke-white-thin" />
      <line x1="15" y1="19" x2="36" y2="19" className="st-stroke-white-thin" />
      <line x1="15" y1="23" x2="36" y2="23" className="st-stroke-white-thin" />
      <text x="90" y="23" textAnchor="middle" className="st-mono st-mono--inv">
        {title}
      </text>
      {/* Close box */}
      <rect x="142" y="13" width="11" height="11" rx="1" className="st-paper" />
      <path d="M145 16 L150 21 M150 16 L145 21" className="st-stroke-thin" />
      {/* Terminal / code content */}
      <text x="18" y="51" className="st-mono st-mono--sm">
        {line1}
      </text>
      <text x="18" y="67" className="st-mono st-mono--sm">
        {line2}
      </text>
      {/* Tiny status footer */}
      <line x1="14" y1="76" x2="154" y2="76" className="st-stroke-thin" opacity="0.3" />
      <text x="18" y="87" className="st-mono st-mono--xs">
        OK · 200
      </text>
      <path d={SPARKLE_PATH} transform="translate(138 78) scale(0.11)" className="st-fill" />
    </svg>
  )
}

/** 9. Y2K 35mm Film / Cinema Ticket Stub Sticker (nod to Letterboxd & films). */
export function FilmTicketSticker({ className = '' }: StickerProps) {
  const path =
    'M12 10 H164 V30 A8 8 0 0 0 164 46 V66 A8 8 0 0 0 164 82 V90 H12 V82 A8 8 0 0 0 12 66 V46 A8 8 0 0 0 12 30 Z'
  return (
    <svg className={`y2k-sticker y2k-sticker--ticket ${className}`} viewBox="0 0 176 100" aria-hidden focusable="false">
      <path d={path} className="st-cut" />
      <path d={path} className="st-paper st-stroke-2" />
      {/* Perforated stub divider */}
      <line x1="124" y1="16" x2="124" y2="84" className="st-stroke-thin" strokeDasharray="4 4" />
      {/* Sprocket strip on top */}
      {[24, 38, 52, 66, 80, 94, 108].map((x) => (
        <rect key={x} x={x} y="16" width="7" height="5" rx="1" className="st-fill" />
      ))}
      <text x="24" y="45" className="st-block st-block--xs">
        REEL 04
      </text>
      <text x="24" y="61" className="st-mono st-mono--xs">
        FAVOURITE FILMS
      </text>
      <text x="24" y="77" className="st-mono st-mono--xs" opacity="0.72">
        ADMIT ONE ★ MNL
      </text>
      {/* Stub right side */}
      <g transform="rotate(90 144 50)">
        <text x="144" y="54" textAnchor="middle" className="st-mono st-mono--sm">
          35MM
        </text>
      </g>
    </svg>
  )
}

/** 10. Y2K Checkered Racing / Zine Tape Strip Sticker. */
export function CheckTapeSticker({
  className = '',
  label = 'CODE ★ DATA ★ CLOUD',
}: StickerProps & { label?: string }) {
  const squares = Array.from({ length: 14 }, (_, i) => i)
  return (
    <svg className={`y2k-sticker y2k-sticker--tape ${className}`} viewBox="0 0 186 64" aria-hidden focusable="false">
      <rect x="4" y="4" width="178" height="56" rx="4" className="st-cut" />
      <rect x="8" y="8" width="170" height="48" rx="2" className="st-paper st-stroke-2" />
      {/* Top & bottom checkerboard strips */}
      <g className="st-fill">
        {squares.map((i) => (
          <g key={i}>
            {i % 2 === 0 && <rect x={10 + i * 12} y="10" width="12" height="8" />}
            {i % 2 === 1 && <rect x={10 + i * 12} y="46" width="12" height="8" />}
          </g>
        ))}
      </g>
      <line x1="8" y1="18" x2="178" y2="18" className="st-stroke-thin" />
      <line x1="8" y1="46" x2="178" y2="46" className="st-stroke-thin" />
      <text x="93" y="36" textAnchor="middle" className="st-mono st-mono--sm">
        {label}
      </text>
    </svg>
  )
}

/** 11. Y2K Orbit Cyber-Stars Sticker (classic Y2K liquid-oval swoosh + 4-point stars + crosshairs). */
export function CyberOrbitSticker({ className = '' }: StickerProps) {
  return (
    <svg className={`y2k-sticker y2k-sticker--orbit ${className}`} viewBox="0 0 132 104" aria-hidden focusable="false">
      {/* Die-cut white backing */}
      <ellipse cx="66" cy="52" rx="58" ry="24" transform="rotate(-18 66 52)" className="st-cut" />
      <path d={SPARKLE_PATH} transform="translate(38 14) scale(0.56)" className="st-cut" />
      {/* Tilted cyber orbit rings */}
      <ellipse cx="66" cy="52" rx="54" ry="20" transform="rotate(-18 66 52)" className="st-none st-stroke-2" />
      <ellipse cx="66" cy="52" rx="44" ry="13" transform="rotate(-18 66 52)" className="st-none st-stroke-thin" strokeDasharray="5 4" />
      {/* Main sparkle + satellite sparkle */}
      <path d={SPARKLE_PATH} transform="translate(38 14) scale(0.56)" className="st-fill" />
      <path d={SPARKLE_PATH} transform="translate(49 25) scale(0.34)" className="st-paper" />
      <path d={SPARKLE_PATH} transform="translate(94 56) scale(0.22)" className="st-fill" />
      {/* Y2K registration crosshairs */}
      <path d="M22 24 v10 M17 29 h10" className="st-stroke-2" />
      <circle cx="106" cy="28" r="4" className="st-paper st-stroke-2" />
    </svg>
  )
}

/** 12. Y2K MiniDisc / Audio-Waveform Sticker (nod to AVSR speech & music). */
export function MiniDiscSticker({
  className = '',
  label = 'AVSR',
  sub = 'AUDIO · FILM',
}: StickerProps & { label?: string; sub?: string }) {
  const wave = [10, 22, 16, 28, 34, 20, 30, 14, 24, 18, 12]
  return (
    <svg className={`y2k-sticker y2k-sticker--md ${className}`} viewBox="0 0 132 128" aria-hidden focusable="false">
      <rect x="6" y="6" width="120" height="116" rx="10" className="st-cut" />
      <rect x="10" y="10" width="112" height="108" rx="7" className="st-paper st-stroke-2" />
      {/* Right shutter bar */}
      <rect x="104" y="24" width="18" height="58" rx="2" className="st-fill" />
      <line x1="110" y1="32" x2="110" y2="74" className="st-stroke-white-thin" />
      {/* Waveform screen */}
      <rect x="18" y="20" width="78" height="44" rx="4" className="st-fill" />
      <g className="st-paper">
        {wave.map((h, i) => (
          <rect key={i} x={24 + i * 6} y={42 - h / 2} width="3.5" height={h} rx="1.5" />
        ))}
      </g>
      <text x="57" y="85" textAnchor="middle" className="st-block st-block--md">
        {label}
      </text>
      <text x="57" y="101" textAnchor="middle" className="st-mono st-mono--xxs">
        {sub}
      </text>
      <path d={SPARKLE_PATH} transform="translate(103 92) scale(0.14)" className="st-fill" />
    </svg>
  )
}

/** 13. Y2K Crest / Year Stamp Sticker (DLSU · CS '27). */
export function CrestSticker({
  className = '',
  top = 'DLSU · CS',
  year = "'27",
}: StickerProps & { top?: string; year?: string }) {
  return (
    <svg className={`y2k-sticker y2k-sticker--crest ${className}`} viewBox="0 0 132 132" aria-hidden focusable="false">
      {/* Die-cut octagram / scalloped badge */}
      <rect x="18" y="18" width="96" height="96" rx="14" className="st-cut" />
      <rect x="18" y="18" width="96" height="96" rx="14" transform="rotate(45 66 66)" className="st-cut" />
      <rect x="22" y="22" width="88" height="88" rx="12" className="st-fill" />
      <rect x="22" y="22" width="88" height="88" rx="12" transform="rotate(45 66 66)" className="st-fill" />
      <circle cx="66" cy="66" r="42" className="st-paper st-stroke-2" />
      <circle cx="66" cy="66" r="36" className="st-none st-stroke-thin" strokeDasharray="3 3" />
      <text x="66" y="55" textAnchor="middle" className="st-mono st-mono--xs">
        {top}
      </text>
      <text x="66" y="81" textAnchor="middle" className="st-block">
        {year}
      </text>
      <path d={SPARKLE_PATH} transform="translate(59 86) scale(0.14)" className="st-fill" />
    </svg>
  )
}

/** Small die-cut pill sticker slapped on the poster's bottom-left corner (scales with poster cqw). */
export function PosterCornerSticker({ className = '' }: StickerProps) {
  return (
    <svg className={`poster__corner-sticker ${className}`} viewBox="0 0 156 58" aria-hidden focusable="false">
      <rect x="4" y="4" width="148" height="50" rx="25" className="st-cut" />
      <rect x="8" y="8" width="140" height="42" rx="21" className="st-paper st-stroke-2" />
      <rect x="13" y="13" width="130" height="32" rx="16" className="st-fill" />
      <path d={SPARKLE_PATH} transform="translate(20 21) scale(0.16)" className="st-paper" />
      <text x="82" y="34" textAnchor="middle" className="st-mono st-mono--inv-lg" letterSpacing="1.2">
        MNL // 01
      </text>
    </svg>
  )
}
