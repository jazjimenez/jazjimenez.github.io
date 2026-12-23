import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { lazy, useEffect, useMemo, useRef, useState } from 'react'
import BakedScene, { type ClickSpec } from './BakedScene'
import FirstPersonRig, { type IntroMode, type LaptopMode } from './FirstPersonRig'
import { InkEffect } from './InkEffect'
import { SEAT_EYE } from './layout'
import RoomKeys from './RoomKeys'
import { activeScreen, type FocusId, type ScreenId } from './screenPortal'
import SunShafts from './SunShafts'

const RealtimeScene = lazy(() => import('./RealtimeScene'))

export type RoomExtraKey = 'films' | 'music' | 'parol' | 'jeepney' | 'guitar' | 'papers'

export type RoomProps = {
  night: boolean
  /** Night with only the desk lamp, laptop and window lit (ceiling light and parol off). */
  cozy: boolean
  onLamp: () => void
  rainy: boolean
  /** Stop rendering while the desktop covers the room. */
  paused: boolean
  laptopMode: LaptopMode
  /** Welcome page (third-person view) → flying in → seated. */
  intro: IntroMode
  onArrived: () => void
  onEnteredLaptop: () => void
  onLeftLaptop: () => void
  /** Lean in to a screen: the monitor is the Work desktop, the MacBook is the Lab. */
  onOpenLaptop: (screen: ScreenId) => void
  /** Which screen the desktop is shown on (and the camera leans in to). */
  screen: ScreenId
  /** Highlight this object's label (the guided commentary points things out), or null. */
  hintId: string | null
  /** Called whenever an object is clicked, for the "scenes found" tracker. */
  onDiscover: (id: string) => void
  /** The room has loaded and is on screen. */
  onReady?: () => void
  /** Zoomed in on something from the chair (the corkboard), or null. */
  focus: FocusId | null
  onFocus: (f: FocusId | null) => void
  onOpenCredentials: () => void
  onToggleNight: () => void
  onExtra: (key: RoomExtraKey) => void
  /** Which of the three views you're looking at (0 left, 1 center, 2 right). */
  look: number
  onLookRequest: (dir: -1 | 1) => void
  /** Ink mode: the room as a two-colour pen-and-halftone print instead of full colour. */
  ink: boolean
}

/**
 * Quality tiers, picked automatically from measured frame times:
 *   2 — ambient occlusion + bloom, up to 2× pixel density
 *   1 — bloom only, 1.25×
 *   0 — no post-processing, 1×
 */
type Tier = 0 | 1 | 2
const TIER_DPR: Record<Tier, number> = { 0: 1, 1: 1.25, 2: 2 }
const START_TIER: Tier = typeof window !== 'undefined' && window.innerWidth < 720 ? 1 : 2

/** Use the Blender-baked room whenever it was bundled (zero extra HEAD round-trip), unless ?realtime is passed. */
function useBakedRoom() {
  return useMemo(() => __HAS_BAKED__ && !new URLSearchParams(location.search).has('realtime'), [])
}

export default function Room(props: RoomProps) {
  // the camera rig reads this when leaning in, so keep it in step with the app before any frame runs
  activeScreen.id = props.screen
  const [tier, setTier] = useState<Tier>(START_TIER)
  const baked = useBakedRoom()
  return (
    <div className="room">
      <Canvas
        // baked lighting already contains the shadows
        shadows={baked ? false : 'variance'}
        dpr={Math.min(TIER_DPR[tier], window.devicePixelRatio || 1)}
        // Only draw when something changes: a still room costs ~nothing.
        frameloop={props.paused ? 'never' : 'demand'}
        camera={{ fov: 62, position: SEAT_EYE.toArray(), near: 0.05, far: 60 }}
        gl={{ antialias: true, powerPreference: 'high-performance', stencil: false }}
        // Measure the layout size, not the on-screen box: scrolling to the simple version scales the
        // stage down, and measuring that would resize the canvas and re-frame the room (a jump on the way back).
        resize={{ offsetSize: true }}
      >
        {/* on the welcome page there is no backdrop: the canvas is see-through, so the dollhouse sits
            on the page's own white, the same paper as the poster (tone mapping would grey a white colour) */}
        {props.intro === 'done' && <color attach="background" args={[props.night ? '#0d0b14' : '#d9cbb5']} />}
        {baked ? <BakedRoomScene {...props} /> : <RealtimeScene {...props} />}
        <QualityGovernor tier={tier} onChange={setTier} />
        {/* ambient occlusion is baked in, so the baked room only needs bloom */}
        {props.ink ? (
          <InkEffects night={props.night} cozy={props.cozy} />
        ) : (
          tier > 0 && <Effects night={props.night} ao={!baked && tier === 2} vignette={props.intro === 'done'} />
        )}
      </Canvas>
      <div className="room-labels" id="room-labels" />
    </div>
  )
}

const NO_CLICKS: ClickSpec[] = []

/** Open the desktop on the screen you clicked: the monitor (Work) or the MacBook (Lab). */
function openOn(p: RoomProps, id: ScreenId) {
  activeScreen.id = id
  p.onOpenLaptop(id)
}

export function lampLabel(p: RoomProps) {
  if (!p.night) return 'Desk lamp — click for a cozy night'
  return p.cozy ? 'Turn the other lights back on' : 'Just the desk lamp, please'
}

/** Baked room: same camera, sunbeams and interactions, but all lighting comes from the lightmaps. */
function BakedRoomScene(p: RoomProps) {
  const [playing, setPlaying] = useState(false)
  const clickables: ClickSpec[] = [
    { id: 'monitor', label: 'Work — projects & résumé', labelY: 0.62, hint: p.laptopMode === 'seat' && p.intro === 'done' && !p.focus && !p.hintId, onClick: () => openOn(p, 'monitor') },
    { id: 'laptop', label: 'Lab — Filipino NLP research', labelY: 0.36, onClick: () => openOn(p, 'laptop') },
    { id: 'cork', label: 'Corkboard — take a closer look', labelY: 0.45, onClick: () => p.onFocus('cork') },
    { id: 'jeepney', label: 'Jeepney', labelY: 0.3, onClick: () => p.onExtra('jeepney') },
    { id: 'credentials', label: 'Certificates — take a closer look', labelY: 0.32, onClick: () => p.onFocus('certs') },
    { id: 'parol', label: p.night ? 'Parol — turn the day back on' : 'Parol — make it night', labelY: -0.75, onClick: p.onToggleNight },
    { id: 'lamp', label: lampLabel(p), labelY: 0.82, onClick: p.onLamp },
    { id: 'papers', label: 'My papers', labelY: 0.12, onClick: () => p.onExtra('papers') },
    { id: 'guitar', label: 'Guitar', labelY: 1.15, onClick: () => p.onExtra('guitar') },
    { id: 'films', label: 'My top 4 films', labelY: 0.42, onClick: () => p.onExtra('films') },
    {
      id: 'record',
      label: 'Record player',
      labelY: 0.35,
      onClick: () => {
        setPlaying((x) => !x)
        p.onExtra('music')
      },
    },
  ]
  const live: ClickSpec[] =
    p.intro === 'done'
      ? clickables.map((c) => ({
          ...c,
          hint: c.hint || c.id === p.hintId,
          onClick: () => {
            p.onDiscover(c.id)
            c.onClick()
          },
        }))
      : NO_CLICKS
  return (
    <>
      <FirstPersonRig mode={p.laptopMode} onEntered={p.onEnteredLaptop} onLeft={p.onLeftLaptop} look={p.look} onLookRequest={p.onLookRequest} intro={p.intro} onArrived={p.onArrived} focus={p.focus} />
      <EnvironmentLight night={p.night} />
      <SunShafts strength={p.night ? 0 : p.rainy ? 0.3 : 1} />
      <RoomKeys clickables={live} active={p.laptopMode === 'seat' && !p.focus} />
      <BakedScene
        night={p.night}
        cozy={p.cozy}
        rainy={p.rainy}
        playing={playing}
        clickables={live}
        cutaway={p.intro !== 'done'}
        ink={p.ink}
        onReady={p.onReady}
      />
    </>
  )
}

/** Image-based lighting built from simple light cards — no downloads. Rendered once. */
export function EnvironmentLight({ night }: { night: boolean }) {
  return (
    <Environment resolution={128} environmentIntensity={night ? 0.12 : 0.8}>
      <Lightformer form="rect" intensity={night ? 0.4 : 3} color={night ? '#5a6ab0' : '#fff4e0'} position={[-5, 2, -0.6]} rotation-y={Math.PI / 2} scale={[2, 1.4, 1]} />
      <Lightformer form="rect" intensity={0.6} color="#f3e2c8" position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[6, 6, 1]} />
      <Lightformer form="rect" intensity={0.35} color="#e8c9a0" position={[5, 1.5, 0]} rotation-y={-Math.PI / 2} scale={[6, 3, 1]} />
    </Environment>
  )
}

// Day: navy and blue ink on white paper. Night: a blueprint, cream on navy.
const INK_DAY = { paper: '#ffffff', ink: '#3034b8', line: '#16185e' }
const INK_NIGHT = { paper: '#16185e', ink: '#f4ead8', line: '#16185e' }

function InkEffects({ night, cozy }: { night: boolean; cozy: boolean }) {
  const effect = useMemo(() => new InkEffect(), [])
  const dpr = useThree((s) => s.viewport.dpr)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    // at night the dots are the light (cream on navy), so flip which end of the brightness range inks
    effect.set(
      night
        ? { colors: { ...INK_NIGHT, ink: INK_NIGHT.paper, paper: INK_NIGHT.ink }, dpr, lift: cozy ? 0.3 : 0.45, shade: 0.0 }
        : { colors: INK_DAY, dpr, lift: 0.5, shade: 0.04 },
    )
    invalidate()
  }, [effect, night, cozy, dpr, invalidate])
  useEffect(() => () => effect.dispose(), [effect])
  return (
    <EffectComposer multisampling={0}>
      <primitive object={effect} dispose={null} />
      <SMAA />
    </EffectComposer>
  )
}

function Effects({ night, ao, vignette: vig }: { night: boolean; ao: boolean; vignette: boolean }) {
  // on the welcome page (no vignette) the white backdrop is above the bloom threshold: no bloom there
  const bloom = <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.2} intensity={!vig ? 0 : night ? 0.9 : 0.45} />
  const vignette = <Vignette offset={0.28} darkness={vig ? 0.55 : 0} />
  const tone = <ToneMapping mode={ToneMappingMode.AGX} />
  // SMAA (post-process anti-aliasing) keeps thin edges — window grid, book spines, shelf edges —
  // smooth instead of jagged and crawling while you turn. (MSAA renders black with this pipeline.)
  const aa = <SMAA />
  // Two fixed composers: EffectComposer wants a stable list of effects.
  return ao ? (
    <EffectComposer multisampling={0}>
      <N8AO aoRadius={0.55} distanceFalloff={0.6} intensity={night ? 2 : 2.6} halfRes quality="medium" />
      {bloom}
      {vignette}
      {tone}
      {aa}
    </EffectComposer>
  ) : (
    <EffectComposer multisampling={0}>
      {bloom}
      {vignette}
      {tone}
      {aa}
    </EffectComposer>
  )
}

/**
 * Watches real frame times while something is animating and steps quality down if the device
 * struggles (under ~40 fps), or back up once if it's comfortably fast. Never flip-flops.
 */
function QualityGovernor({ tier, onChange }: { tier: Tier; onChange: (t: Tier) => void }) {
  const samples = useRef<number[]>([])
  const wentDown = useRef(false)
  useFrame((_, dt) => {
    if (dt > 0.25) return // idle gap between on-demand frames, not a slow frame
    const s = samples.current
    s.push(dt)
    if (s.length < 90) return
    const avg = s.reduce((a, b) => a + b, 0) / s.length
    samples.current = []
    if (avg > 1 / 40 && tier > 0) {
      wentDown.current = true
      onChange((tier - 1) as Tier)
    } else if (avg < 1 / 58 && tier < 2 && !wentDown.current) {
      onChange((tier + 1) as Tier)
    }
  })
  return null
}
