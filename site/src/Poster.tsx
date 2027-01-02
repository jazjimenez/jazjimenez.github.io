import { PosterCornerSticker } from './Stickers'

/**
 * The title card as a printed poster, in the blue halftone of the GitHub profile: the title in
 * outlined block letters, a framed portrait over rows of outlined lettering with sparkles, and
 * a script line underneath. Decorative: the page's h1 carries the words.
 */
const SPARKLE = 'M50 0C54 34 66 46 100 50C66 54 54 66 50 100C46 66 34 54 0 50C34 46 46 34 50 0Z'

export function Sparkle({ className, base = 'poster__spark' }: { className: string; base?: string }) {
  return (
    <svg className={`${base} ${className}`} viewBox="0 0 100 100" aria-hidden focusable="false">
      <path d={SPARKLE} />
    </svg>
  )
}

/** A round sticker slapped on the poster's corner: lettering around the rim, a sparkle in the middle. */
function Badge() {
  return (
    <svg className="poster__badge" viewBox="0 0 200 200" aria-hidden focusable="false">
      <defs>
        <path id="badge-rim" d="M100 100m-74 0a74 74 0 1 1 148 0a74 74 0 1 1 -148 0" />
      </defs>
      <circle cx="100" cy="100" r="98" className="poster__badge-disc" />
      <circle cx="100" cy="100" r="90" className="poster__badge-ring" />
      <g className="poster__badge-spin">
        <text className="poster__badge-text">
          <textPath href="#badge-rim" textLength="462">
            Full-Stack · Databases · Filipino NLP ·
          </textPath>
        </text>
      </g>
      <path d={SPARKLE} transform="translate(68 68) scale(.64)" className="poster__badge-star" />
    </svg>
  )
}

export default function Poster() {
  return (
    <div className="poster" aria-hidden>
      <div className="poster__top welcome__title">
        <span data-t="Kwarto ko">Kwarto ko</span>
      </div>
      <div className="poster__frame">
        <div className="poster__pattern">
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i}>Jaztin</span>
          ))}
        </div>
        <img className="poster__photo" src={`${import.meta.env.BASE_URL}portrait.webp`} alt="" width={720} height={900} />
        <Sparkle className="poster__spark--a" />
        <Sparkle className="poster__spark--b" />
        <Sparkle className="poster__spark--c" />
        <Sparkle className="poster__spark--d" />
      </div>
      <Badge />
      <PosterCornerSticker />
    </div>
  )
}
