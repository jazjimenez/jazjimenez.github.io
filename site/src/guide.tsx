import { useCallback, useEffect, useRef, useState } from 'react'
import { profile, projects } from './data/content'
import { realEmail, telHref } from './data/publish'
import { Sparkle } from './Poster'
import { DISCOVERABLES, roomCamera, SPOTS } from './room/vantages'

/*
 * Self-directed room exploration:
 *  - No forced camera-hijacking tour. Instead, a brief arrival whisper invites free exploration.
 *  - Discovering any of the 11 objects stamps it in your Field Notes and surfaces a short contextual
 *    margin note in Jaztin's voice.
 *  - The Field Notes drawer includes a live architectural floorplan of the room (with a real-time
 *    FOV cone synced to the 3D camera), 4 clickable vantage points, and spatial clues for unfound items.
 *  - Finding all 11 stamps unlocks the print-edition finale / wrap card.
 */

export const SCENES = DISCOVERABLES

const KEY = 'kwarto.v2'
type Saved = { found: string[]; greeted: boolean; wrapped: boolean }
function load(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return {
      found: Array.isArray(s.found) ? s.found.filter((id: string) => DISCOVERABLES.some((x) => x.id === id)) : [],
      greeted: !!(s.greeted ?? s.heardCommentary),
      wrapped: !!s.wrapped,
    }
  } catch {
    return { found: [], greeted: false, wrapped: false }
  }
}
function save(s: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    /* private mode: progress just isn't kept */
  }
}

export type MarginMessage =
  | { kind: 'welcome'; text: string }
  | { kind: 'stamp'; id: string; title: string; text: string; count: number; total: number }

/** Discovery progress, contextual margin notes, and completion state. */
export function useGuide() {
  const [saved, setSaved] = useState<Saved>(load)
  const [margin, setMargin] = useState<MarginMessage | null>(null)
  const timerRef = useRef<number | null>(null)

  const clearMargin = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = null
    setMargin(null)
  }, [])

  const showMargin = useCallback((msg: MarginMessage, ms: number) => {
    if (timerRef.current) clearTimeout(timerRef.current)
    setMargin(msg)
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      setMargin(null)
    }, ms)
  }, [])

  useEffect(() => () => void (timerRef.current && clearTimeout(timerRef.current)), [])

  const update = useCallback((patch: Partial<Saved>) => {
    setSaved((s) => {
      const next = { ...s, ...patch }
      save(next)
      return next
    })
  }, [])

  const discover = useCallback(
    (id: string) => {
      const item = DISCOVERABLES.find((x) => x.id === id)
      if (!item) return
      setSaved((s) => {
        if (s.found.includes(id)) return s
        const found = [...s.found, id]
        const next = { ...s, found, greeted: true }
        save(next)
        showMargin(
          {
            kind: 'stamp',
            id: item.id,
            title: item.name,
            text: item.note,
            count: found.length,
            total: DISCOVERABLES.length,
          },
          5200,
        )
        return next
      })
    },
    [showMargin],
  )

  return { ...saved, margin, showMargin, clearMargin, discover, update }
}

/** Quiet contextual margin note: arrival whisper or newly stamped object note in Jaztin's voice. */
export function MarginNote({ message, onDismiss }: { message: MarginMessage; onDismiss: () => void }) {
  return (
    <button
      type="button"
      className={`margin-note${message.kind === 'stamp' ? ' margin-note--stamp' : ''}`}
      onClick={onDismiss}
      role="status"
      aria-live="polite"
      title="Dismiss"
    >
      <Sparkle base="margin-note__star" className="margin-note__star--icon" />
      <span className="margin-note__body">
        {message.kind === 'stamp' && (
          <span className="margin-note__meta">
            Stamped {message.count}/{message.total} · {message.title}
          </span>
        )}
        <span className="margin-note__text">{message.text}</span>
      </span>
    </button>
  )
}

// Map room world coordinates x, z ∈ [-3, 3] into SVG [18, 202]
const MAP_MIN = 18
const MAP_SPAN = 184
const toMapX = (wx: number) => MAP_MIN + ((wx + 3) / 6) * MAP_SPAN
const toMapY = (wz: number) => MAP_MIN + ((wz + 3) / 6) * MAP_SPAN

/**
 * Interactive top-down blueprint floorplan + stamp ledger.
 * Shows your live 3D camera position & FOV cone, 4 clickable vantage points, and spatial clues
 * for every hidden object in the room.
 */
export function KwartoMap({
  found,
  spot,
  onSelectSpot,
  onSeekObject,
  onPing,
}: {
  found: string[]
  spot: number
  onSelectSpot: (idx: number) => void
  onSeekObject: (id: string) => void
  onPing: () => void
}) {
  const [open, setOpen] = useState(false)
  const [bump, setBump] = useState(false)
  const [hoverId, setHoverId] = useState<string | null>(null)
  const prev = useRef(found.length)
  const camRef = useRef<SVGGElement>(null)

  useEffect(() => {
    if (found.length > prev.current) {
      setBump(true)
      const id = setTimeout(() => setBump(false), 900)
      prev.current = found.length
      return () => clearTimeout(id)
    }
    prev.current = found.length
  }, [found.length])

  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open])

  // Sync the live camera marker & FOV wedge on the SVG floorplan at 60fps with zero React re-renders.
  useEffect(() => {
    if (!open) return
    const sync = () => {
      const g = camRef.current
      if (!g) return
      const cx = toMapX(roomCamera.x)
      const cy = toMapY(roomCamera.z)
      // Three.js forward is (-sin(yaw), -cos(yaw)) in (x, z); SVG up (-Y) is angle 0° so rotate(-yaw)
      const deg = -(roomCamera.yaw * 180) / Math.PI
      g.setAttribute('transform', `translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(${deg.toFixed(1)})`)
    }
    sync()
    return roomCamera.subscribe(sync)
  }, [open])

  const hoveredObj = hoverId ? DISCOVERABLES.find((d) => d.id === hoverId) : null

  return (
    <div className="slate-wrap">
      <button
        type="button"
        className={`slate${bump ? ' slate--bump' : ''}${open ? ' slate--open' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`Room map and field notes, ${found.length} of ${DISCOVERABLES.length} found`}
      >
        <Sparkle base="slate__star" className="slate__star--icon" />
        <span>
          <b>{found.length}</b>/{DISCOVERABLES.length}
        </span>
        <span className="slate__sep" aria-hidden>
          ·
        </span>
        <span>Map</span>
      </button>

      {open && (
        <div className="callsheet callsheet--map" role="dialog" aria-label="Room map and field notes">
          <div className="callsheet__top">
            <div>
              <div className="callsheet__head">Kwarto Map</div>
              <div className="callsheet__sub">Click any spot or clue to look that way</div>
            </div>
            <button type="button" className="callsheet__x" onClick={() => setOpen(false)} aria-label="Close map">
              ×
            </button>
          </div>

          <div className="floorplan">
            <svg viewBox="0 0 220 220" className="floorplan__svg" role="img" aria-label="Top-down floorplan of the room">
              {/* Outer 6m x 6m room shell */}
              <rect x="18" y="18" width="184" height="184" className="fp-wall" />
              {/* Capiz window opening on the left wall */}
              <line x1="18" y1="68" x2="18" y2="116" className="fp-window" />
              <text x="10" y="92" className="fp-label" transform="rotate(-90 10 92)" textAnchor="middle">
                WINDOW
              </text>

              {/* Architectural furniture silhouettes (real room layout) */}
              {/* Desk */}
              <rect x={toMapX(-1.12)} y={toMapY(-2.96)} width="68" height="26" rx="2" className="fp-furn" />
              {/* Record cabinet */}
              <rect x={toMapX(1.35)} y={toMapY(-2.96)} width="40" height="18" rx="2" className="fp-furn" />
              {/* Bed on left-back */}
              <rect x={toMapX(-2.95)} y={toMapY(1.0)} width="44" height="58" rx="3" className="fp-furn" />
              {/* Lounge rug & card table */}
              <circle cx={toMapX(1.95)} cy={toMapY(1.0)} r="24" className="fp-rug" />
              <rect x={toMapX(1.65)} y={toMapY(0.75)} width="18" height="15" rx="2" className="fp-furn" />

              {/* Live camera position & FOV cone */}
              <g ref={camRef} className="fp-cam">
                <path d="M 0 0 L -22 -44 A 48 48 0 0 1 22 -44 Z" className="fp-fov" />
                <circle r="4.2" className="fp-cam-dot" />
              </g>

              {/* 4 clickable physical vantage points */}
              {SPOTS.map((sp, i) => {
                const sx = toMapX(sp.pos[0])
                const sy = toMapY(sp.pos[2])
                const active = i === spot
                return (
                  <g
                    key={sp.id}
                    className={`fp-spot${active ? ' is-active' : ''}`}
                    role="button"
                    tabIndex={0}
                    aria-label={`Move to ${sp.label} vantage`}
                    onClick={() => {
                      onSelectSpot(i)
                      setOpen(false)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onSelectSpot(i)
                        setOpen(false)
                      }
                    }}
                  >
                    <circle cx={sx} cy={sy} r={active ? 8.5 : 7} className="fp-spot-ring" />
                    <text x={sx} y={sy + 3} textAnchor="middle" className="fp-spot-n">
                      {i + 1}
                    </text>
                  </g>
                )
              })}

              {/* 11 discoverable object markers */}
              {DISCOVERABLES.map((item) => {
                const ox = toMapX(item.pos[0])
                const oy = toMapY(item.pos[2])
                const got = found.includes(item.id)
                const isHover = hoverId === item.id
                return (
                  <g
                    key={item.id}
                    className={`fp-item${got ? ' is-found' : ''}${isHover ? ' is-hover' : ''}`}
                    role="button"
                    tabIndex={0}
                    aria-label={got ? item.name : `Clue: ${item.clue}`}
                    onMouseEnter={() => setHoverId(item.id)}
                    onMouseLeave={() => setHoverId((cur) => (cur === item.id ? null : cur))}
                    onFocus={() => setHoverId(item.id)}
                    onBlur={() => setHoverId((cur) => (cur === item.id ? null : cur))}
                    onClick={() => {
                      onSeekObject(item.id)
                      setOpen(false)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onSeekObject(item.id)
                        setOpen(false)
                      }
                    }}
                  >
                    <circle cx={ox} cy={oy} r="7" fill="transparent" />
                    {got ? (
                      <circle cx={ox} cy={oy} r="3.4" className="fp-dot-found" />
                    ) : (
                      <path
                        d={`M${ox} ${oy - 4.8} C${ox + 0.5} ${oy - 1.2} ${ox + 1.2} ${oy - 0.5} ${ox + 4.8} ${oy} C${ox + 1.2} ${oy + 0.5} ${ox + 0.5} ${oy + 1.2} ${ox} ${oy + 4.8} C${ox - 0.5} ${oy + 1.2} ${ox - 1.2} ${oy + 0.5} ${ox - 4.8} ${oy} C${ox - 1.2} ${oy - 0.5} ${ox - 0.5} ${oy - 1.2} ${ox} ${oy - 4.8}Z`}
                        className="fp-dot-clue"
                      />
                    )}
                  </g>
                )
              })}
            </svg>

            <div className="floorplan__caption">
              {hoveredObj ? (
                found.includes(hoveredObj.id) ? (
                  <>
                    <b>{hoveredObj.name}</b> — {hoveredObj.note}
                  </>
                ) : (
                  <>
                    <b>Clue:</b> {hoveredObj.clue}
                  </>
                )
              ) : (
                <span>
                  {found.length === DISCOVERABLES.length
                    ? 'Every corner stamped.'
                    : `${DISCOVERABLES.length - found.length} hidden details left to spot.`}
                </span>
              )}
            </div>
          </div>

          <ol className="callsheet__list">
            {DISCOVERABLES.map((s) => {
              const got = found.includes(s.id)
              return (
                <li key={s.id} className={got ? 'is-found' : ''}>
                  <button
                    type="button"
                    className="callsheet__item"
                    onMouseEnter={() => setHoverId(s.id)}
                    onMouseLeave={() => setHoverId((cur) => (cur === s.id ? null : cur))}
                    onClick={() => {
                      onSeekObject(s.id)
                      setOpen(false)
                    }}
                  >
                    <span className="callsheet__mark" aria-hidden>
                      {got ? '✓' : '✦'}
                    </span>
                    <span>{got ? s.name : <i>{s.clue}</i>}</span>
                  </button>
                </li>
              )
            })}
          </ol>

          <button
            type="button"
            className="callsheet__replay"
            onClick={() => {
              setOpen(false)
              onPing()
            }}
          >
            ✦ Pulse unfound sparkles in the room (Space)
          </button>
        </div>
      )}
    </div>
  )
}

/** All 11 details discovered: risograph print edition (Ink) / cinema credits (Colour). */
export function WrapCredits({ onClose }: { onClose: () => void }) {
  const email = realEmail(profile.email)
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="wrap" role="dialog" aria-label="Full room stamped">
      <div className="wrap__roll">
        <div className="wrap__badge" aria-hidden>
          <Sparkle base="wrap__star" className="wrap__star--icon" />
          <span>11 / 11 Stamped</span>
        </div>
        <p className="wrap__big">That&rsquo;s my kwarto.</p>
        <p className="wrap__sub">You found every detail in the room.</p>
        <dl>
          <dt>Built &amp; debugged by</dt>
          <dd>{profile.name}</dd>
          <dt>Backend &amp; databases</dt>
          <dd>{profile.shortName}</dd>
          <dt>Filipino NLP research</dt>
          <dd>
            {projects[0]?.title} · {projects[1]?.title}
          </dd>
          <dt>Stamped along the way</dt>
          <dd>{DISCOVERABLES.map((s) => s.name).join(' · ')}</dd>
          <dt>Made in</dt>
          <dd>Manila, Philippines</dd>
        </dl>
        <p className="wrap__thanks">Salamat sa pagbisita. Thanks for looking around.</p>
        <div className="wrap__cta">
          {email && (
            <a className="btn btn--enter" href={`mailto:${email}`}>
              ✉ {email}
            </a>
          )}
          {profile.phone && (
            <a className="btn btn--ghost" href={telHref(profile.phone)}>
              ☎ {profile.phone}
            </a>
          )}
        </div>
      </div>
      <button className="btn btn--ghost btn--sm wrap__close" onClick={onClose}>
        Back to the room
      </button>
    </div>
  )
}
