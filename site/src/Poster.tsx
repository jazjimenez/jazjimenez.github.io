/**
 * The title card as a printed poster, in the blue halftone of the GitHub profile: the title in
 * outlined block letters, a framed portrait over rows of outlined lettering with sparkles, and
 * a script line underneath. Decorative: the page's h1 carries the words.
 */
const SPARKLE = 'M50 0C54 34 66 46 100 50C66 54 54 66 50 100C46 66 34 54 0 50C34 46 46 34 50 0Z'

function Sparkle({ className }: { className: string }) {
  return (
    <svg className={`poster__spark ${className}`} viewBox="0 0 100 100" aria-hidden focusable="false">
      <path d={SPARKLE} />
    </svg>
  )
}

export default function Poster() {
  return (
    <div className="poster" aria-hidden>
      <div className="poster__top welcome__title">
        <span data-t="Kwarto">Kwarto</span>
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
      <div className="poster__script">ni Jaztin</div>
    </div>
  )
}
