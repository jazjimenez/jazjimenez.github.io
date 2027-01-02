import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { reducedMotion } from './reducedMotion'
import { letterboxd, papers, profile, roomExtras, TMDB_CREDIT } from './data/content'
import { pub, pubList } from './data/publish'
import Desktop, { type AppId } from './desktop/Desktop'
import { KwartoMap, MarginNote, SCENES, useGuide, WrapCredits } from './guide'
import { landingMotion, setLandingPaused, setLandingTextRight } from './room/landingMotion'
import { useManilaClock, useManilaWeather } from './hooks/useManila'
import Plain from './plain/Plain'
import Poster, { Sparkle } from './Poster'
import CursorHalftone from './CursorHalftone'
import { BarcodeSticker, CdSticker, CyberOrbitSticker, GlobeSticker } from './Stickers'
import { drawInk } from './inkTransition'
import type { AimRequest } from './room/FirstPersonRig'
import type { RoomExtraKey } from './room/Room'
import type { FocusId, ScreenId } from './room/screenPortal'
import { PORTAL_ID } from './room/portalId'
import { DEFAULT_SPOT, DISCOVERABLES, INSPECT_POSES, SPOTS } from './room/vantages'

const loadRoom = () => import('./room/Room')
const Room = lazy(loadRoom)

/** Start fetching the 3D room bundle, GLB and day lightmap in parallel on first tick (skipped for #simple/#laptop/no-WebGL). */
function preloadRoomAssets() {
  if (typeof window === 'undefined' || !hasWebGL()) return
  if (location.hash === '#simple' || location.hash === '#laptop') return
  void loadRoom()
  if (!__HAS_BAKED__ || new URLSearchParams(location.search).has('realtime')) return
  const base = import.meta.env.BASE_URL
  const addPreload = (href: string, as: 'fetch' | 'image') => {
    if (document.head.querySelector(`link[rel="preload"][href="${href}"]`)) return
    const link = document.createElement('link')
    link.rel = 'preload'
    link.as = as
    link.href = href
    link.crossOrigin = 'anonymous'
    document.head.appendChild(link)
  }
  addPreload(`${base}room/room_baked.glb`, 'fetch')
  addPreload(`${base}room/lightmap_day.webp`, 'image')
}
preloadRoomAssets()

// entering/leaving: the camera is leaning in to (or back from) the laptop, with the desktop on its screen
// landing: welcome page over a third-person view of the room (scroll down for the simple version)
// arriving: flying in to the chair
type View = 'landing' | 'arriving' | 'room' | 'entering' | 'desktop' | 'leaving'

const RESUME_URL = `${import.meta.env.BASE_URL}${profile.resume}`
const SLOW_LOAD_MS = 4000

function hasWebGL() {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
}

/** Eased scroll (slower and more decisive than the browser's smooth scroll). Calls `done` when it lands. */
let gliding = false
function glideTo(el: HTMLElement, top: number, done?: () => void, ms = 1050) {
  if (top > 0) setLandingPaused(true) // stop drawing the room before the first frame moves
  if (reducedMotion() || ms <= 0) {
    el.scrollTop = top
    setLandingPaused(top > 0)
    return void done?.()
  }
  const from = el.scrollTop
  const start = performance.now()
  gliding = true
  el.style.scrollBehavior = 'auto'
  // easeInOutQuart: a firm push off, a long soft landing
  const ease = (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - Math.pow(-2 * t + 2, 4) / 2)
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / ms)
    el.scrollTop = from + (top - from) * ease(t)
    if (t < 1) return void requestAnimationFrame(step)
    el.style.scrollBehavior = ''
    gliding = false
    if (top <= 0) setLandingPaused(false) // back on the welcome screen: the room drifts again
    done?.()
  }
  requestAnimationFrame(step)
}

/**
 * The landing page has two resting places: the welcome screen and the top of the simple version.
 * Any scroll between them (wheel, trackpad, swipe, keys) commits to one and glides all the way there,
 * so the page never sits half-way. Inside the simple version, scrolling is normal.
 */
function useLandingSnap(scroller: React.RefObject<HTMLDivElement | null>, active: boolean) {
  useEffect(() => {
    const el = scroller.current
    if (!active || !el) return
    let quietUntil = 0 // swallow trackpad momentum for a moment after each glide
    let touchY: number | null = null
    let atTopUntil = 0 // short non-extending cushion when scrolling up hits the top of #simple
    let upAccum = 0 // deliberate upward scroll at the boundary
    const simpleTop = () => document.getElementById('simple')?.offsetTop ?? el.clientHeight
    const go = (dir: 1 | -1, ms?: number) => {
      upAccum = 0
      glideTo(el, dir > 0 ? simpleTop() : 0, () => (quietUntil = performance.now() + 260), ms)
    }
    /** Should input in direction `dir` be taken over by a glide (true), or scroll normally (false)? */
    const takeOver = (dir: 1 | -1) => {
      const top = simpleTop()
      if (el.scrollTop < top - 2) return true // on the welcome screen or in between
      return dir < 0 && el.scrollTop <= top + 8 // at the top of the simple version, going up
    }
    const busy = () => gliding || performance.now() < quietUntil

    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) < 2) return
      const dir = e.deltaY > 0 ? 1 : -1
      if (dir > 0) upAccum = 0
      if (busy()) {
        if (takeOver(dir) || gliding || el.scrollTop <= simpleTop() + 8) e.preventDefault()
        return
      }
      const top = simpleTop()
      const now = performance.now()
      // Flicking up while reading: land cleanly at the top of the simple version with a brief cushion,
      // then let continued upward scrolling glide straight back to the landing page.
      if (dir < 0 && el.scrollTop > top + 8 && el.scrollTop + e.deltaY < top) {
        e.preventDefault()
        el.style.scrollBehavior = 'auto'
        el.scrollTop = top
        el.style.scrollBehavior = ''
        atTopUntil = now + 180
        upAccum = 0
        return
      }
      if (!takeOver(dir)) return
      e.preventDefault()
      if (dir < 0 && el.scrollTop <= 0) return
      if (dir < 0 && now < atTopUntil) {
        upAccum += -e.deltaY
        if (upAccum < 140) return
      }
      go(dir)
    }
    const onTouchStart = (e: TouchEvent) => (touchY = e.touches[0].clientY)
    const onTouchMove = (e: TouchEvent) => {
      if (touchY === null) return
      const dy = touchY - e.touches[0].clientY // > 0: swiping up = scrolling down
      const dir = dy > 0 ? 1 : -1
      if (busy() || !takeOver(dir)) {
        if (gliding) e.preventDefault()
        return
      }
      e.preventDefault()
      if (Math.abs(dy) > 24 && !(dir < 0 && el.scrollTop <= 0)) {
        touchY = null
        go(dir)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      const down = ['ArrowDown', 'PageDown', ' '].includes(e.key)
      const up = ['ArrowUp', 'PageUp'].includes(e.key)
      if ((!down && !up) || (e.target as HTMLElement)?.closest?.('input, textarea, button, a')) return
      const dir = down ? 1 : -1
      if (busy() || !takeOver(dir)) return
      e.preventDefault()
      if (!(dir < 0 && el.scrollTop <= 0)) go(dir)
    }
    // Safety net (e.g. dragging the scrollbar): if it comes to rest in between, finish the move.
    let settle = 0
    const onScroll = () => {
      clearTimeout(settle)
      settle = window.setTimeout(() => {
        const top = simpleTop()
        if (gliding || el.scrollTop <= 1 || el.scrollTop >= top - 1) return
        glideTo(el, el.scrollTop > top * 0.35 ? top : 0, () => (quietUntil = performance.now() + 450), 700)
      }, 160)
    }
    // Keyboard: Tab into the simple version (or Shift+Tab back to the welcome screen) jumps the
    // page there at once, so the focus ring is on screen the moment it lands.
    const onFocusIn = (e: FocusEvent) => {
      const t = e.target as HTMLElement
      if (gliding) return
      if (t.closest('#simple') && el.scrollTop < simpleTop() - 2) go(1, 0)
      else if (t.closest('.welcome') && el.scrollTop > 2) go(-1, 0)
    }
    el.addEventListener('focusin', onFocusIn)
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(settle)
      el.removeEventListener('focusin', onFocusIn)
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('scroll', onScroll)
      window.removeEventListener('keydown', onKey)
    }
  }, [scroller, active])
}

/** Reset the stage/welcome layers without touching the ink canvas (used mid-sweep under solid ink). */
function clearLandingLayers(app: HTMLElement) {
  const q = (sel: string) => app.querySelector<HTMLElement>(sel)
  const stage = q('.stage')
  if (stage) {
    stage.style.transform = ''
    stage.style.clipPath = ''
  }
  const dim = q('.landing-dim')
  if (dim) dim.style.opacity = '0'
  const welcome = q('.welcome')
  if (welcome) welcome.style.opacity = '0'
  const card = q('.welcome__card')
  if (card) {
    card.style.transform = ''
    card.style.opacity = ''
  }
  const top = q('.cine-bar--top')
  if (top) top.style.transform = ''
  const bottom = q('.cine-bar--bottom')
  if (bottom) bottom.style.opacity = ''
  const corners = q('.frame-corners')
  if (corners) corners.style.opacity = ''
  const stickers = q('.welcome__stickers')
  if (stickers) stickers.style.opacity = ''
}

/**
 * Sweeps the halftone ink down over the simple version until the screen is solid blue (p = 0.55),
 * swaps cleanly to the destination underneath, then drains the ink off the bottom (p = 0.55 → 0).
 * Used when leaving deep inside the simple version so the page never visibly rewinds.
 */
function sweepInk(app: HTMLElement, onMidpoint: () => void, onDone: () => void) {
  const ink = app.querySelector<HTMLCanvasElement>('.ink')
  if (!ink || reducedMotion()) {
    onMidpoint()
    onDone()
    return
  }
  const MID = 0.55
  const IN_MS = 420
  const OUT_MS = 500
  const start = performance.now()
  let swapped = false
  const step = (now: number) => {
    const elapsed = now - start
    if (elapsed < IN_MS) {
      const t = elapsed / IN_MS
      const e = t * t * (3 - 2 * t)
      drawInk(ink, 1 - (1 - MID) * e)
      return void requestAnimationFrame(step)
    }
    if (!swapped) {
      swapped = true
      drawInk(ink, MID)
      onMidpoint()
    }
    const outT = Math.min(1, (elapsed - IN_MS) / OUT_MS)
    const e = 1 - Math.pow(1 - outT, 3)
    drawInk(ink, MID * (1 - e))
    if (outT < 1) return void requestAnimationFrame(step)
    drawInk(ink, 0)
    onDone()
  }
  requestAnimationFrame(step)
}

/** Landing → simple version hand-off at progress p (0..1). Compositor-only: transform + opacity. */
function applyLandingProgress(app: HTMLElement, p: number, paintInk = true) {
  const q = (sel: string) => app.querySelector<HTMLElement>(sel)
  const set = (el: HTMLElement | null, transform: string | null, opacity: number | null) => {
    if (!el) return
    if (transform !== null) el.style.transform = transform
    if (opacity !== null) el.style.opacity = String(Math.max(0, Math.min(1, opacity)))
  }
  const vh = app.clientHeight / 100
  // the room shrinks back into a rounded frame (the hero shrinking away) and dims behind the rising sheet
  const stage = q('.stage')
  if (stage) {
    const e = 1 - (1 - p) ** 2 // ease out: most of the shrink happens early in the scroll
    stage.style.transform = p > 0 ? `translate3d(0, ${(-6 * vh * e).toFixed(1)}px, 0) scale(${(1 - 0.2 * e).toFixed(4)})` : ''
    stage.style.clipPath = p > 0 ? `inset(0 round ${(28 * e).toFixed(1)}px)` : ''
  }
  const welcome = q('.welcome')
  if (welcome && p <= 0) welcome.style.opacity = ''
  set(q('.landing-dim'), null, 0.9 * p)
  // the title card shoots up, shrinks and fades; the letterbox bars pull away
  set(q('.welcome__card'), `translate3d(0, ${(-28 * vh * p).toFixed(1)}px, 0) scale(${(1 - 0.16 * p).toFixed(4)})`, 1 - 2 * p)
  set(q('.cine-bar--top'), `translate3d(0, ${(-100 * Math.min(1, 2 * p)).toFixed(1)}%, 0)`, null)
  set(q('.cine-bar--bottom'), null, 1 - 4 * p)
  set(q('.frame-corners'), null, 1 - 3 * p)
  set(q('.welcome__stickers'), null, 1 - 2.6 * p)
  // the hand-off itself: halftone ink rises from the bottom, then clears top-down onto the simple version
  if (paintInk) {
    const ink = q('.ink') as HTMLCanvasElement | null
    if (ink) drawInk(ink, p)
  }
}

/**
 * Tell the camera where the welcome page's poster and text end, so the room is framed in the space
 * beside them. Layout boxes only (offsetLeft/offsetWidth), so the scroll transforms don't move it.
 */
function useLandingTextEdge(active: boolean) {
  useEffect(() => {
    if (!active) return
    const card = document.querySelector<HTMLElement>('.welcome__card')
    if (!card) return
    const measure = () => setLandingTextRight(card.offsetLeft + card.offsetWidth + 40)
    measure()
    void document.fonts?.ready.then(measure)
    const ro = new ResizeObserver(measure)
    ro.observe(card)
    window.addEventListener('resize', measure)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
      setLandingTextRight(0)
    }
  }, [active])
}

/** Physical vantage points in the room, in order from left to right + wide room overview. */
const SHOTS = SPOTS.map((s) => s.label)

/** Live Manila time, HH:MM. Updates its own text node, so it never re-renders the app. */
function Clock() {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    const tick = () => {
      if (ref.current) ref.current.textContent = fmt.format(new Date())
    }
    tick()
    const id = setInterval(tick, 15_000)
    return () => clearInterval(id)
  }, [])
  return <span ref={ref} className="tc" />
}

function setHash(hash: string) {
  if (location.hash !== hash) history.replaceState(null, '', hash || location.pathname + location.search)
}

export default function App() {
  const webgl = useState(hasWebGL)[0]
  const [view, setView] = useState<View>(() => {
    if (location.hash === '#laptop') return 'desktop' // shareable link straight to the laptop
    if (location.hash === '#room') return 'room' // skip the welcome page
    return 'landing'
  })
  const [night, setNight] = useState(false)
  const [look, setLook] = useState(DEFAULT_SPOT) // 0 Window · 1 Desk · 2 Wall · 3 Room
  const [focus, setFocus] = useState<FocusId | null>(null) // zoomed in on corkboard or certs
  const [extra, setExtra] = useState<RoomExtraKey | null>(null)
  const [aim, setAim] = useState<AimRequest | null>(null)
  const [pinging, setPinging] = useState(false)
  const pingTimerRef = useRef<number | null>(null)
  const turn = (dir: -1 | 1) => {
    if (!focus && !extra) setLook((l) => (l + dir + SPOTS.length) % SPOTS.length)
  }
  const selectSpot = (spot: number) => {
    setExtra(null)
    setFocus(null)
    setLook(spot)
  }
  const triggerPing = () => {
    if (pingTimerRef.current) clearTimeout(pingTimerRef.current)
    setPinging(true)
    pingTimerRef.current = window.setTimeout(() => {
      pingTimerRef.current = null
      setPinging(false)
    }, 3200)
  }
  useEffect(() => () => void (pingTimerRef.current && clearTimeout(pingTimerRef.current)), [])
  // which screen you leaned in to: the monitor is Work, the MacBook is the Lab
  const [screen, setScreen] = useState<ScreenId>('monitor')
  // self-directed discovery: stamps, margin notes, map, and finale print
  const guide = useGuide()
  const [hintId, setHintId] = useState<string | null>(null)
  const hintTimerRef = useRef<number | null>(null)
  useEffect(() => () => void (hintTimerRef.current && clearTimeout(hintTimerRef.current)), [])
  const [wrapOpen, setWrapOpen] = useState(false)
  const [roomReady, setRoomReady] = useState(false)
  const [browsingSimple, setBrowsingSimple] = useState(() => location.hash === '#simple')
  const [cameFromLoader, setCameFromLoader] = useState(false)
  const [slowLoad, setSlowLoad] = useState(false)
  const [loaderVisible, setLoaderVisible] = useState(() => location.hash !== '#simple' && location.hash !== '#laptop')
  const [readyCue, setReadyCue] = useState<'hidden' | 'open' | 'closing'>('hidden')
  const [simpleScrolled, setSimpleScrolled] = useState(false)
  const simpleScrolledRef = useRef(false)
  const readyCueRef = useRef(readyCue)
  readyCueRef.current = readyCue
  const browsingSimpleRef = useRef(browsingSimple)
  browsingSimpleRef.current = browsingSimple
  const simpleScrollTopRef = useRef(0)
  const inkSweepingRef = useRef(false)
  const [initialApp, setInitialApp] = useState<AppId | undefined>()
  const clock = useManilaClock()
  const weather = useManilaWeather()
  const [cozyPick, setCozy] = useState(false)
  const cozy = night && cozyPick
  // landing page scroll: the simple version lives below the welcome screen
  const scroller = useRef<HTMLDivElement>(null)
  const [wantSimple, setWantSimple] = useState(false)
  const appRef = useRef<HTMLDivElement>(null)
  // Stay on the loading page until the room is actually ready, unless the viewer opts into the
  // simple version (or opened #simple / #laptop directly).
  const loaderBlocking = !roomReady && !browsingSimple && view !== 'desktop'
  // Never mount the welcome landing page above the simple version while the room is still loading,
  // so scrolling or tabbing up can't land on an unloaded welcome screen.
  const showWelcome = roomReady || !browsingSimple
  // Opening shot: once the room has loaded, the camera starts square on to the monitor and pulls
  // slowly back out of the room to the welcome view (FirstPersonRig), then the title card comes in.
  // Only on a plain visit to the welcome screen.
  const [reveal, setReveal] = useState<'wait' | 'play' | 'done'>(() => {
    const startSimple = location.hash === '#simple'
    if (startSimple) landingMotion.paused = true
    const play = view === 'landing' && !startSimple && !reducedMotion()
    landingMotion.opening = play
    return play ? 'wait' : 'done'
  })
  useEffect(() => {
    if (reveal !== 'wait') return
    if (roomReady && !browsingSimple) setReveal('play')
  }, [reveal, roomReady, browsingSimple])
  // After SLOW_LOAD_MS on the loading screen, offer the simple version while keeping the room loading.
  useEffect(() => {
    if (!loaderBlocking) return
    const id = window.setTimeout(() => setSlowLoad(true), SLOW_LOAD_MS)
    return () => clearTimeout(id)
  }, [loaderBlocking])
  // Fade the loading overlay out once we're ready to show either the room or the simple version.
  useEffect(() => {
    if (loaderBlocking) {
      setLoaderVisible(true)
      return
    }
    if (!loaderVisible) return
    if (reducedMotion()) {
      setLoaderVisible(false)
      return
    }
    const id = window.setTimeout(() => setLoaderVisible(false), 320)
    return () => clearTimeout(id)
  }, [loaderBlocking, loaderVisible])
  // When the room finishes loading while the viewer is browsing the simple version after leaving
  // the loader, play the side animation inviting them into the room.
  useEffect(() => {
    if (roomReady && browsingSimple && cameFromLoader) {
      setReadyCue('open')
      setCameFromLoader(false)
    }
  }, [roomReady, browsingSimple, cameFromLoader])
  // When the room finishes loading while the viewer is mid-read on the simple version, mount the
  // welcome section back above #simple and offset scrollTop synchronously before paint (zero jump).
  const welcomeMounted = useRef(showWelcome)
  useLayoutEffect(() => {
    const prev = welcomeMounted.current
    welcomeMounted.current = showWelcome
    if (!prev && showWelcome && view === 'landing') {
      const el = scroller.current
      const target = document.getElementById('simple')
      const app = appRef.current
      if (el && target) {
        const prevBehavior = el.style.scrollBehavior
        el.style.scrollBehavior = 'auto'
        el.scrollTop = simpleScrollTopRef.current + target.offsetTop
        el.style.scrollBehavior = prevBehavior
      }
      if (app) applyLandingProgress(app, 1)
      setLandingPaused(true)
    }
  }, [showWelcome, view])
  // The 'play' class stays on while the welcome screen is up (taking it off would restart its fade-in);
  // once you leave, it goes, so coming back later doesn't replay the reveal.
  useEffect(() => {
    if (view !== 'landing') setReveal('done')
  }, [view])
  useLandingSnap(scroller, view === 'landing' && roomReady)
  useLandingTextEdge(showWelcome && (view === 'landing' || view === 'arriving'))
  const scrollToSimple = () => {
    const el = scroller.current
    const target = document.getElementById('simple')
    if (el && target) glideTo(el, target.offsetTop)
  }
  const browseSimpleWhileLoading = () => {
    simpleScrollTopRef.current = 0
    landingMotion.opening = false
    setLandingPaused(true)
    setCameFromLoader(true)
    setBrowsingSimple(true)
    setReveal('done')
    setView('landing')
    setHash('#simple')
  }
  const dismissReadyCue = () => {
    if (readyCueRef.current !== 'open') return
    if (reducedMotion()) {
      setReadyCue('hidden')
      return
    }
    setReadyCue('closing')
    window.setTimeout(() => setReadyCue((cur) => (cur === 'closing' ? 'hidden' : cur)), 240)
  }
  const enterRoomFromSimple = () => {
    if (!roomReady || inkSweepingRef.current) return
    setReadyCue('hidden')
    setBrowsingSimple(false)
    landingMotion.opening = false
    const el = scroller.current
    const app = appRef.current
    if (!el || !app || reducedMotion()) {
      if (el) el.scrollTop = 0
      if (app) applyLandingProgress(app, 0)
      setLandingPaused(false)
      setView('arriving')
      return
    }
    const simpleTop = document.getElementById('simple')?.offsetTop ?? el.clientHeight
    if (el.scrollTop <= simpleTop + 24) {
      glideTo(el, 0, () => setView('arriving'))
      return
    }
    inkSweepingRef.current = true
    sweepInk(
      app,
      () => {
        const prevBehavior = el.style.scrollBehavior
        el.style.scrollBehavior = 'auto'
        el.scrollTop = 0
        el.style.scrollBehavior = prevBehavior
        clearLandingLayers(app)
        setLandingPaused(false)
        setView('arriving')
      },
      () => {
        inkSweepingRef.current = false
      },
    )
  }
  const backToLandingFromSimple = () => {
    if (!roomReady || inkSweepingRef.current) return
    setReadyCue('hidden')
    setBrowsingSimple(false)
    if (simpleScrolledRef.current) {
      simpleScrolledRef.current = false
      setSimpleScrolled(false)
    }
    landingMotion.opening = false
    const el = scroller.current
    const app = appRef.current
    if (!el || !app || reducedMotion()) {
      if (el) el.scrollTop = 0
      if (app) applyLandingProgress(app, 0)
      setLandingPaused(false)
      setHash('')
      return
    }
    const simpleTop = document.getElementById('simple')?.offsetTop ?? el.clientHeight
    if (el.scrollTop <= simpleTop + 140) {
      glideTo(el, 0, () => setHash(''))
      return
    }
    inkSweepingRef.current = true
    sweepInk(
      app,
      () => {
        const prevBehavior = el.style.scrollBehavior
        el.style.scrollBehavior = 'auto'
        el.scrollTop = 0
        el.style.scrollBehavior = prevBehavior
        applyLandingProgress(app, 0, false)
        setLandingPaused(false)
        setHash('')
      },
      () => {
        inkSweepingRef.current = false
      },
    )
  }


  useEffect(() => {
    if (view === 'landing') return // the landing page sets #simple itself while scrolling
    const hash = view === 'desktop' ? '#laptop' : view === 'room' ? '#room' : ''
    setHash(hash)
  }, [view])

  // arriving at the landing page asking for the simple version (#simple link or "Simple version" in the room)
  useEffect(() => {
    if (view !== 'landing' || !wantSimple) return
    const id = requestAnimationFrame(() => {
      const el = scroller.current
      const target = document.getElementById('simple')
      if (el && target) {
        // jump straight there (no smooth scrolling or snapping on the way)
        el.style.scrollBehavior = el.style.scrollSnapType = 'auto'
        el.scrollTop = target.offsetTop
        requestAnimationFrame(() => (el.style.scrollBehavior = el.style.scrollSnapType = ''))
      }
      setWantSimple(false)
    })
    return () => cancelAnimationFrame(id)
  }, [view, wantSimple])

  // Scroll progress from the welcome screen (0) to the simple version (1) drives the hand-off.
  // Only transform and opacity are touched, on a handful of layers, so the GPU composites each frame
  // without re-laying out or repainting the page. The 3D room stops drawing as soon as you scroll.
  const onLandingScroll = () => {
    const el = scroller.current
    const app = appRef.current
    if (!el || !app) return
    if (!showWelcome) {
      simpleScrollTopRef.current = el.scrollTop
      return
    }
    if (inkSweepingRef.current) return
    const p = Math.min(1, Math.max(0, el.scrollTop / el.clientHeight))
    applyLandingProgress(app, p)
    // no React state here: re-rendering mid-scroll would hitch the animation
    setLandingPaused(p > 0.01 || gliding)
    setHash(p > 0.6 ? '#simple' : '')
    const simpleTop = document.getElementById('simple')?.offsetTop ?? el.clientHeight
    const deep = el.scrollTop > simpleTop + 140
    if (deep !== simpleScrolledRef.current) {
      simpleScrolledRef.current = deep
      setSimpleScrolled(deep)
    }
    if (p < 0.25) {
      if (readyCueRef.current === 'open') setReadyCue('hidden')
      if (browsingSimpleRef.current) setBrowsingSimple(false)
    }
  }
  useEffect(() => {
    if (view === 'landing') return
    if (appRef.current && !inkSweepingRef.current) applyLandingProgress(appRef.current, 0)
    setLandingPaused(false)
  }, [view])

  // An object's card: focus its close button when it opens, Esc closes it, and focus goes back
  // to wherever it was (e.g. the room's keyboard list) when it closes.
  const extraClose = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!extra) return
    const before = document.activeElement as HTMLElement | null
    extraClose.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setExtra(null)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      if (before?.isConnected) before.focus()
    }
  }, [extra])

  // Escape steps back out of the corkboard close-up; leaving the room resets it.
  useEffect(() => {
    if (!focus) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFocus(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [focus])
  useEffect(() => {
    if (view !== 'room') setFocus(null)
  }, [view])

  const exitToLanding = () => {
    setExtra(null)
    setFocus(null)
    setHintId(null)
    setPinging(false)
    setWrapOpen(false)
    guide.clearMargin()
    setNight(false)
    setCozy(false)
    setWantSimple(false)
    setBrowsingSimple(false)
    setLandingPaused(false)
    setHash('')
    setView('landing')
  }

  const goToLaptop = (app?: AppId, on: ScreenId = 'monitor') => {
    setExtra(null)
    setFocus(null)
    setHintId(null)
    setPinging(false)
    guide.clearMargin()
    setScreen(on)
    setInitialApp(app)
    setView('entering')
  }

  // First arrival inside the room: a single quiet welcome whisper (never hijacks the camera).
  useEffect(() => {
    if (view !== 'room' || !roomReady || guide.greeted) return
    guide.update({ greeted: true })
    guide.showMargin(
      {
        kind: 'welcome',
        text: 'Tuloy ka — drag to look around, move between spots, or poke whatever catches your eye.',
      },
      7500,
    )
  }, [view, roomReady, guide.greeted]) // eslint-disable-line react-hooks/exhaustive-deps

  // Space bar inside the room triggers the sparkle ping to reveal undiscovered objects in view.
  useEffect(() => {
    if (view !== 'room' || focus || extra || wrapOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return
      if ((e.target as HTMLElement)?.closest?.('input, textarea, button, a')) return
      e.preventDefault()
      triggerPing()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [view, focus, extra, wrapOpen])

  const seekObject = (id: string) => {
    const obj = DISCOVERABLES.find((d) => d.id === id)
    if (!obj) return
    setExtra(null)
    setFocus(null)
    setLook(obj.spot)
    setAim((prev) => ({ target: obj.pos, spot: obj.spot, seq: (prev?.seq ?? 0) + 1 }))
    setHintId(id)
    if (hintTimerRef.current) clearTimeout(hintTimerRef.current)
    hintTimerRef.current = window.setTimeout(() => setHintId((cur) => (cur === id ? null : cur)), 3200)
    triggerPing()
  }

  const onExplore = () => {
    if (guide.margin?.kind === 'welcome') guide.clearMargin()
  }

  // Every detail stamped: unveil the completion print once, after a beat.
  useEffect(() => {
    if (view !== 'room' || guide.wrapped || guide.found.length < SCENES.length) return
    const id = setTimeout(() => setWrapOpen(true), 1600)
    return () => clearTimeout(id)
  }, [view, guide.wrapped, guide.found.length])

  // Safety net: if the 3D room isn't ready to animate the way back (e.g. still loading), don't get stuck.
  useEffect(() => {
    if (view !== 'leaving') return
    const id = setTimeout(() => setView('room'), 4000)
    return () => clearTimeout(id)
  }, [view])

  // No WebGL: just the simple version.
  if (!webgl) {
    return (
      <div className="simple-section">
        <CursorHalftone variant="sticky" active />
        <Plain webgl={false} onEnterRoom={() => {}} />
      </div>
    )
  }

  const card = extra ? roomExtras[extra] : null
  const inspectPose = extra ? INSPECT_POSES[extra] ?? null : null

  return (
    <div className={`app app--ink${night ? ' app--night' : ''}${reveal === 'done' ? '' : ` app--reveal-${reveal}`}`} ref={appRef}>
      {(view === 'landing' || view === 'arriving') && showWelcome && (
        <CursorHalftone
          variant="welcome"
          active={!loaderBlocking}
          className={view === 'arriving' ? 'cursor-halftone--leaving' : undefined}
        />
      )}
      <div className="stage">
        <Suspense fallback={null}>
          <Room
            night={night}
            cozy={cozy}
            onLamp={() => {
              // daytime: jump straight to a cozy night; at night: toggle the other lights
              if (!night) {
                setNight(true)
                setCozy(true)
              } else setCozy(!cozyPick)
            }}
            rainy={!!weather?.rainy}
            paused={view === 'desktop'}
            laptopMode={view === 'entering' || view === 'leaving' ? view : view === 'desktop' ? 'inside' : 'seat'}
            intro={view === 'landing' ? 'landing' : view === 'arriving' ? 'arriving' : 'done'}
            onArrived={() => setView('room')}
            onEnteredLaptop={() => setView('desktop')}
            onLeftLaptop={() => {
              setInitialApp(undefined)
              setView('room')
            }}
            onOpenLaptop={(on) => goToLaptop(undefined, on)}
            screen={screen}
            hintId={view === 'room' ? hintId : null}
            foundIds={guide.found}
            pinging={view === 'room' && pinging}
            onDiscover={guide.discover}
            onReady={() => setRoomReady(true)}
            onOpenCredentials={() => goToLaptop('credentials')}
            onToggleNight={() => {
              setNight(!night)
              setCozy(false)
            }}
            onExtra={setExtra}
            focus={focus}
            inspectPose={view === 'room' ? inspectPose : null}
            aim={aim}
            onFocus={(f) => {
              setExtra(null)
              setFocus(f)
            }}
            look={look}
            onLookRequest={turn}
            onSpotSelect={selectSpot}
            onExplore={onExplore}
          />
        </Suspense>
      </div>

      {view === 'landing' && <div className="landing-dim" aria-hidden />}
      {(view === 'landing' || view === 'arriving') && (
        <div
          className={`landing-scroll${view === 'arriving' ? ' landing--leaving' : ''}${loaderBlocking ? ' landing-scroll--locked' : ''}`}
          ref={scroller}
          onScroll={onLandingScroll}
          aria-hidden={loaderBlocking || undefined}
          inert={loaderBlocking}
        >
          {showWelcome && (
            <section className="welcome" aria-label="Welcome">
              <div className="halftone halftone--a" aria-hidden />
              <div className="halftone halftone--b" aria-hidden />
              <Sparkle base="twinkle" className="twinkle--a" />
              <Sparkle base="twinkle" className="twinkle--b" />
              <Sparkle base="twinkle" className="twinkle--c" />
              <div className="welcome__stickers" aria-hidden>
                <GlobeSticker className="welcome-st welcome-st--globe" label="MNL · PH" />
                <CyberOrbitSticker className="welcome-st welcome-st--orbit" />
                <CdSticker className="welcome-st welcome-st--cd" title="KWARTO.ISO" sub="700MB · CD-R" />
                <BarcodeSticker className="welcome-st welcome-st--barcode" code="KW-2027-MNL" tag="CAT.014" />
              </div>
              <header className="cine-bar cine-bar--top">
                <span className="cine-bar__name">{profile.name.replace(/ Jacob /, ' ')}</span>
                <span className="cine-bar__right">
                  <span className="cine-bar__place">
                    Manila <Clock />
                  </span>
                </span>
              </header>
              <div className="welcome__card">
                <Poster />
                <div className="welcome__text">
                  <h1 className="welcome__h1">I build full-stack web apps, design databases, and teach computers Taglish.</h1>
                  <ul className="tags" aria-label="Focus">
                    <li className="tag tag--solid">Full-Stack</li>
                    <li className="tag">Databases</li>
                    <li className="tag">Filipino NLP</li>
                  </ul>
                  <p className="welcome__lede">
                    <i lang="tl">Tuloy ka</i> — come on in. <i lang="tl">Kwarto</i> means room, and this one&rsquo;s mine. Poke around the desk for my code, papers, and the four films I won&rsquo;t shut up about.
                  </p>
                  <div className="welcome__actions">
                    <button className="btn btn--enter" onClick={() => setView('arriving')}>
                      Enter room <span aria-hidden>→</span>
                    </button>
                    <button className="btn--simple" onClick={scrollToSimple}>
                      Simple version <span aria-hidden>↓</span>
                    </button>
                    {__HAS_RESUME__ && (
                      <a className="welcome__link" href={RESUME_URL} target="_blank" rel="noreferrer">
                        Résumé (PDF)
                      </a>
                    )}
                  </div>
                </div>
              </div>
              <footer className="cine-bar cine-bar--bottom">
                <button className="welcome__more" onClick={scrollToSimple}>
                  <Sparkle base="welcome__more-star" className="welcome__more-star--icon" />
                  <span>Scroll for CV &amp; projects</span>
                  <span className="welcome__more-arrow" aria-hidden>↓</span>
                </button>
              </footer>
            </section>
          )}
          <section id="simple" className="simple-section" aria-label="CV">
            <CursorHalftone variant="sticky" active={!loaderBlocking} />
            <Plain webgl roomReady={roomReady} onEnterRoom={enterRoomFromSimple} onBackToLanding={backToLandingFromSimple} />
          </section>
        </div>
      )}
      {(view === 'landing' || view === 'arriving') && <canvas className="ink" aria-hidden />}

      {view === 'landing' && roomReady && simpleScrolled && readyCue === 'hidden' && (
        <button type="button" className="sv-float-up" onClick={backToLandingFromSimple}>
          <Sparkle base="sv-float-up__star" className="sv-float-up__star--icon" />
          <span>Go check out my <i lang="tl">kwarto</i>!</span>
          <span className="sv-float-up__arrow" aria-hidden>↑</span>
        </button>
      )}

      {view === 'landing' && roomReady && readyCue !== 'hidden' && (
        <aside
          className={`room-cue${readyCue === 'closing' ? ' room-cue--leaving' : ''}`}
          role="region"
          aria-label="3D room ready"
          aria-live="polite"
        >
          <div className="room-cue__fringe" aria-hidden />
          <div className="room-cue__card">
            <button className="room-cue__enter" onClick={enterRoomFromSimple}>
              <span className="room-cue__emblem" aria-hidden>
                <Sparkle base="room-cue__star" className="room-cue__star--big" />
                <Sparkle base="room-cue__star" className="room-cue__star--small" />
              </span>
              <span className="room-cue__copy">
                <span className="room-cue__title">The room is ready</span>
                <span className="room-cue__action">
                  Enter the room <span className="room-cue__arrow" aria-hidden>→</span>
                </span>
              </span>
            </button>
            <button className="room-cue__close" onClick={dismissReadyCue} aria-label="Dismiss room ready notice">
              ×
            </button>
          </div>
        </aside>
      )}

      {loaderVisible && (
        <div className={`loading${loaderBlocking ? '' : ' loading--leaving'}`} role="status" aria-live="polite">
          {/* the title card's print, while the room loads: KWARTO, a turning sparkle, halftone corners */}
          <div className="halftone halftone--b loading__dots" aria-hidden />
          <div className="halftone loading__dots loading__dots--bl" aria-hidden />
          <div className="loading__mark welcome__title" aria-hidden>
            <span data-t="Kwarto">Kwarto</span>
          </div>
          <div className="leader" aria-hidden>
            <Sparkle base="leader__star" className="leader__star--big" />
            <Sparkle base="leader__star" className="leader__star--small" />
          </div>
          <span className="loading__text">Setting up the room…</span>
          {slowLoad && (
            <div className="loading__slow">
              <p className="loading__slow-note">Taking a moment on this connection.</p>
              <button className="loading__simple-btn" onClick={browseSimpleWhileLoading}>
                Browse the simple version <span aria-hidden>→</span>
              </button>
            </div>
          )}
        </div>
      )}

      {view === 'room' && (
        <>
          <header className="hud hud--top">
            <div className="hud__left">
              <button
                type="button"
                className="hud__id hud__id--btn"
                onClick={exitToLanding}
                aria-label="Back to landing page"
                title="Back to landing page"
              >
                <span className="hud__name">
                  <Sparkle base="hud__star" className="hud__star--icon" />
                  {profile.name.replace(/ Jacob /, ' ')}
                </span>
                <span className="hud__meta">
                  Manila <Clock />
                </span>
              </button>
              <button type="button" className="hud__link hud__pill hud__home" onClick={exitToLanding}>
                <span aria-hidden>←</span> Home
              </button>
            </div>
            <div className="hud__actions">
              <KwartoMap
                found={guide.found}
                spot={look}
                onSelectSpot={selectSpot}
                onSeekObject={seekObject}
                onPing={triggerPing}
              />
              {__HAS_RESUME__ && (
                <a className="hud__link hud__pill" href={RESUME_URL} target="_blank" rel="noreferrer">
                  Résumé
                </a>
              )}
              <button
                className="hud__link hud__pill"
                onClick={() => {
                  setWantSimple(true)
                  setView('landing')
                }}
              >
                CV
              </button>
            </div>
          </header>
          {focus ? (
            <>
              <button className="btn btn--ghost btn--sm focus-back" onClick={() => setFocus(null)} autoFocus>
                ← Back
              </button>
              <div className="hud hud--bottom">
                {focus === 'certs' ? (
                  <button className="btn btn--enter" onClick={() => goToLaptop('credentials')}>
                    See all my credentials →
                  </button>
                ) : (
                  <span className="hud__hint">My corkboard · Esc to step back</span>
                )}
              </div>
            </>
          ) : (
            <div className={`hud hud--bottom${card ? ' hud--with-card' : ''}`}>
              {guide.margin && <MarginNote message={guide.margin} onDismiss={guide.clearMargin} />}
              <div className="hud__controls">
                <nav className="shots" aria-label="Vantage points">
                  {SHOTS.map((name, i) => (
                    <button
                      key={name}
                      className={`shot${i === look ? ' shot--on' : ''}`}
                      onClick={() => {
                        onExplore()
                        selectSpot(i)
                      }}
                      aria-current={i === look}
                    >
                      <span className="shot__n">{i + 1}</span>
                      {name}
                    </button>
                  ))}
                </nav>
                <button
                  type="button"
                  className={`ping-btn${pinging ? ' ping-btn--on' : ''}`}
                  onClick={() => {
                    onExplore()
                    triggerPing()
                  }}
                  title="Spot hidden details (Space)"
                  aria-label="Spot hidden details in the room"
                >
                  <Sparkle base="ping-btn__star" className="ping-btn__star--icon" />
                  <span className="ping-btn__label">Spot</span>
                </button>
              </div>
              <span className="hud__hint">
                <span className="hint--mouse">Drag to look 360° · Scroll to lean in · Space to spot details</span>
                <span className="hint--touch">Drag to look around · Tap Spot for hidden details</span>
              </span>
            </div>
          )}
          {wrapOpen && (
            <WrapCredits
              onClose={() => {
                setWrapOpen(false)
                guide.update({ wrapped: true })
              }}
            />
          )}
          {card && extra && (
            <aside className="extra" role="dialog" aria-label={card.title}>
              <button ref={extraClose} className="extra__close" onClick={() => setExtra(null)} aria-label="Close">
                ×
              </button>
              <h3>{card.title}</h3>
              {pubList([...card.lines]).map((l) => (
                <p key={l}>{l}</p>
              ))}
              {pubList([...card.lines]).length === 0 && <p className="muted">More on this soon.</p>}
              {extra === 'papers' && (
                <ul className="extra__papers">
                  {papers.map((pp) => (
                    <li key={pp.title}>
                      <div className="extra__paper-title">{pub(pp.title)}</div>
                      <div className="muted">{[pub(pp.venue), pub(pp.status)].filter(Boolean).join(' · ')}</div>
                      <div className="extra__paper-authors">{pub(pp.authors)}</div>
                      {pp.links.length > 0 && (
                        <div className="extra__paper-links">
                          {pp.links.map((l) => (
                            <a key={l.url} href={l.url} target="_blank" rel="noreferrer">
                              {l.label} ↗
                            </a>
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {extra === 'films' && (
                <ol className="extra__films">
                  {letterboxd.favorites.map((f) => (
                    <li key={f.url}>
                      <a href={f.url} target="_blank" rel="noreferrer">
                        {f.title}
                      </a>{' '}
                      <span className="muted">({f.year})</span>
                    </li>
                  ))}
                </ol>
              )}
              {extra === 'films' && <p className="extra__credit">{TMDB_CREDIT}</p>}
              {extra === 'jeepney' && (
                <button className="btn btn--primary" onClick={() => goToLaptop()}>
                  Sakay na → my work
                </button>
              )}
              {(extra === 'films' || extra === 'music') && (
                <button className="btn" onClick={() => goToLaptop('films')}>
                  Open Films on the laptop
                </button>
              )}
            </aside>
          )}
        </>
      )}

      {(view === 'entering' || view === 'desktop' || view === 'leaving') && (
        // The 3D rig maps this onto the laptop screen during entering/leaving (see room/screenPortal.ts).
        <div
          id={PORTAL_ID}
          className={`screen-portal${view === 'desktop' ? '' : ' screen-portal--moving'}`}
          style={view === 'entering' ? { opacity: 0 } : undefined}
        >
          <Desktop
            clock={clock.label}
            weather={weather}
            night={night}
            initialApp={initialApp}
            mode={screen === 'laptop' ? 'lab' : 'work'}
            onExit={() => setView('leaving')}
          />
        </div>
      )}
    </div>
  )
}
