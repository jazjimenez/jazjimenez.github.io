import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, useCursor } from '@react-three/drei'
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { Clapperboard, FairyLights, Projector } from './props2'
import FirstPersonRig, { type IntroMode, type LaptopMode } from './FirstPersonRig'
import { activeScreen, type FocusId, type ScreenId } from './screenPortal'
import { onLiveTextureChange } from './liveTextures'
import { SEAT_EYE, SUN_POSITION, WINDOW_CENTER } from './layout'
import {
  Aparador,
  Bed,
  CapizWindow,
  Certificates,
  Desk,
  DeskLamp,
  Door,
  Jeepney,
  Corkboard,
  Keyboard,
  LaptopOnStand,
  Monitor,
  MonoblocChair,
  MouseAndPad,
  HotCoffeeMug,
  IcedCoffeeJar,
  Parol,
  Posters,
  RecordCabinet,
  RecordPlayer,
  GuitarStandIn,
  PaperStack,
  WallClock,
} from './props'
import {
  ArcLamp,
  Backpack,
  BeanBag,
  BoardGames,
  CardTable,
  FloorCushion,
  GameShelf,
  LaundryBasket,
  Nightstand,
  PolyHaven,
  ReadingLamp,
  RoundRug,
  RubberPlant,
  SnakePlant,
  StandFan,
  Succulent,
  Tsinelas,
  WallShelf,
} from './props3'
import BakedScene, { BAKED_GLB, type ClickSpec } from './BakedScene'
import RoomKeys from './RoomKeys'
import Shell from './Shell'
import { InkEffect } from './InkEffect'
import SunShafts from './SunShafts'
import { clockFaceTexture } from './textures'

export type RoomExtraKey = 'films' | 'music' | 'parol' | 'jeepney' | 'guitar' | 'papers'

type Props = {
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
}

/**
 * Quality tiers, picked automatically from measured frame times:
 *   2 — ambient occlusion + bloom, up to 2× pixel density
 *   1 — bloom only, 1.25×
 *   0 — no post-processing, 1×
 */
type Tier = 0 | 1 | 2
const TIER_DPR: Record<Tier, number> = { 0: 1, 1: 1.25, 2: 2 }
/** Ink mode: the room as a two-colour pen-and-halftone print (prototype, ?ink in the URL). */
const INK = typeof window !== 'undefined' && new URLSearchParams(location.search).has('ink')
const START_TIER: Tier = typeof window !== 'undefined' && window.innerWidth < 720 ? 1 : 2

/** Use the Blender-baked room when its files are deployed; otherwise the realtime-lit room. */
function useBakedAvailable() {
  const [ok, setOk] = useState<boolean | null>(null)
  useEffect(() => {
    // ?realtime forces the realtime-lit room (used when exporting the scene for a re-bake)
    if (new URLSearchParams(location.search).has('realtime')) return setOk(false)
    fetch(BAKED_GLB, { method: 'HEAD' })
      // dev servers answer missing files with index.html, so check it isn't HTML
      .then((r) => setOk(r.ok && !(r.headers.get('content-type') ?? '').includes('text/html')))
      .catch(() => setOk(false))
  }, [])
  return ok
}

export default function Room(props: Props) {
  // the camera rig reads this when leaning in, so keep it in step with the app before any frame runs
  activeScreen.id = props.screen
  const [tier, setTier] = useState<Tier>(START_TIER)
  const baked = useBakedAvailable()
  if (baked === null) return <div className="room" />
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
        {baked ? <BakedRoomScene {...props} /> : <Scene {...props} />}
        {!baked && <StaticShadows deps={[props.night, props.rainy]} />}
        <QualityGovernor tier={tier} onChange={setTier} />
        {/* ambient occlusion is baked in, so the baked room only needs bloom */}
        {INK ? (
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

/** Tell the app once the scene is mounted (i.e. everything it suspended on has loaded). */
function useReady(onReady?: () => void) {
  const cb = useRef(onReady)
  cb.current = onReady
  useEffect(() => {
    cb.current?.()
  }, [])
}

/** Open the desktop on the screen you clicked: the monitor (Work) or the MacBook (Lab). */
function openOn(p: Props, id: ScreenId) {
  activeScreen.id = id
  p.onOpenLaptop(id)
}

/** Lets every clickable object know what's being pointed out, and report when it's clicked. */
const GuideCtx = createContext<{ hintId: string | null; onDiscover: (id: string) => void }>({ hintId: null, onDiscover: () => {} })

function lampLabel(p: Props) {
  if (!p.night) return 'Desk lamp — click for a cozy night'
  return p.cozy ? 'Turn the other lights back on' : 'Just the desk lamp, please'
}

/** Baked room: same camera, sunbeams and interactions, but all lighting comes from the lightmaps. */
function BakedRoomScene(p: Props) {
  useReady(p.onReady)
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
        ink={INK}
      />
    </>
  )
}

function Scene(p: Props) {
  return (
    <GuideCtx.Provider value={{ hintId: p.hintId, onDiscover: p.onDiscover }}>
      <SceneObjects {...p} />
    </GuideCtx.Provider>
  )
}

function SceneObjects(p: Props) {
  useReady(p.onReady)
  const clockFace = useMemo(() => clockFaceTexture(), [])
  const invalidate = useThree((s) => s.invalidate)
  // posters / corkboard photos arrive after load: redraw once they do
  useEffect(() => onLiveTextureChange(invalidate), [invalidate])
  const [playing, setPlaying] = useState(false)
  return (
    <>
      <Lights night={p.night} rainy={p.rainy} />
      <FirstPersonRig mode={p.laptopMode} onEntered={p.onEnteredLaptop} onLeft={p.onLeftLaptop} look={p.look} onLookRequest={p.onLookRequest} intro={p.intro} onArrived={p.onArrived} focus={p.focus} />

      <Shell night={p.night} rainy={p.rainy} cutaway={p.intro !== 'done'} />
      <SunShafts strength={p.night ? 0 : p.rainy ? 0.3 : 1} />
      {/* string lights with polaroids, high across the back wall */}
      <group position={[0, 2.62, -2.975]}>
        <FairyLights lit={p.night && !p.cozy} from={-2.7} to={1.05} sag={0.14} photos={[0.16, 0.36, 0.58, 0.8]} />
      </group>
      {/* the projector on the record cabinet, lens to the room: a real 8 mm one at bake time */}
      <PolyHaven id="filmstrip_projector_8mm" position={[1.56, 0.62, -2.62]} rotation={[0, Math.PI / 2, 0]} scale={0.8}>
        <group scale={0.85}>
          <Projector />
        </group>
      </PolyHaven>
      {/* a small succulent at the cabinet's other end */}
      <PolyHaven id="potted_plant_04" position={[2.5, 0.62, -2.58]} rotation={[0, -0.4, 0]}>
        <Succulent />
      </PolyHaven>

      {/* real CC0 pieces, kept sparse (see props3.tsx): a plant in each empty corner, a nightstand by
          the bed's head */}
      <PolyHaven id="potted_plant_02" position={[-2.6, 0, -2.58]} rotation={[0, 0.6, 0]}>
        <SnakePlant />
      </PolyHaven>
      <PolyHaven id="pachira_aquatica_01" position={[2.62, 0, 2.62]} rotation={[0, -0.8, 0]}>
        <RubberPlant />
      </PolyHaven>
      {/* the bed's head is on the left wall, so the nightstand stands there too, toward the window */}
      <PolyHaven id="painted_wooden_nightstand" position={[-2.72, 0, 1.4]} rotation={[0, Math.PI / 2, 0]}>
        <group rotation={[0, Math.PI / 2, 0]}>
          <Nightstand />
        </group>
      </PolyHaven>
      <PolyHaven id="alarm_clock_01" position={[-2.78, 0.62, 1.28]} rotation={[0, Math.PI / 2 + 0.4, 0]} />
      <group position={[-2.8, 0.62, 1.53]}>
        <ReadingLamp lit={p.night && !p.cozy} />
      </group>
      {/* a floating shelf over the headboard */}
      <group position={[-3, 1.55, 2.3]} rotation={[0, Math.PI / 2, 0]}>
        <WallShelf />
      </group>
      {/* lived in: a stand fan aimed at the bed, the laundry beside it, tsinelas at the foot of the bed
          and a backpack dropped by the door */}
      <group position={[-0.9, 0, 1.45]} rotation={[0, -1.03, 0]}>
        <StandFan />
      </group>
      <group position={[-1.5, 0, 1.3]} rotation={[0, 0.6, 0]}>
        <LaundryBasket />
      </group>
      <group position={[-0.6, 0, 2.3]} rotation={[0, -0.3, 0]}>
        <Tsinelas />
      </group>
      <group position={[0.58, 0, 2.62]} rotation={[0, Math.PI + 0.35, 0]}>
        <Backpack />
      </group>

      {/* the game corner where the bed used to be: a bean bag, a low table mid-game of cards, a
          floor cushion across from it and a stack of board games, all on the round rug */}
      <group position={[1.95, 0, 1.0]}>
        <RoundRug />
      </group>
      <group position={[2.35, 0, 2.0]} rotation={[0, -2.76, 0]}>
        <BeanBag />
      </group>
      <group position={[1.95, 0, 1.0]} rotation={[0, 0.3, 0]}>
        <CardTable />
      </group>
      <group position={[1.95, 0, 0.25]} rotation={[0, 0.3, 0]}>
        <FloorCushion />
      </group>
      <group position={[1.15, 0, 1.1]} rotation={[0, -0.2, 0]}>
        <FloorCushion color="#7f9a86" />
      </group>
      <group position={[2.66, 0, 0.82]} rotation={[0, 0.2, 0]}>
        <BoardGames />
      </group>
      {/* an arc lamp leaning out over the bean bag, and a low shelf of more games on the right wall */}
      <group position={[2.72, 0, 1.35]} rotation={[0, -0.55, 0]}>
        <ArcLamp lit={p.night && !p.cozy} />
      </group>
      <group position={[2.97, 0, -0.55]} rotation={[0, -Math.PI / 2, 0]}>
        <GameShelf />
      </group>

      {/* a slate leaning on the wall at the desk's corner */}
      <group position={[0.86, 0.75, -2.935]} rotation={[-0.14, -0.18, 0]}>
        <Clapperboard />
      </group>

      {/* the desk in front of you */}
      <Desk />
      {/* my actual setup: monitor in the middle, the MacBook on a stand, keyboard, mouse */}
      <Clickable id="monitor" position={[0.08, 0.75, -2.8]} label="Work — projects & résumé" onClick={() => openOn(p, 'monitor')} hint={p.laptopMode === 'seat' && p.intro === 'done' && !p.focus && !p.hintId} labelY={0.62}>
        <Monitor />
      </Clickable>
      <Clickable id="laptop" position={[-0.4, 0.75, -2.64]} label="Lab — Filipino NLP research" onClick={() => openOn(p, 'laptop')} labelY={0.36}>
        <group rotation={[0, 0.5, 0]}>
          <LaptopOnStand />
        </group>
      </Clickable>
      <group position={[0.08, 0.75, -2.36]}>
        <Keyboard />
      </group>
      <group position={[0.54, 0.75, -2.38]}>
        <MouseAndPad />
      </group>
      <Clickable id="lamp" position={[-0.88, 0.75, -2.84]} label={lampLabel(p)} onClick={p.onLamp} labelY={0.82}>
        {/* turned so the shade hangs over the papers */}
        <group rotation={[0, -0.53, 0]}>
          <DeskLamp night={p.night} />
        </group>
      </Clickable>
      <Clickable id="cork" position={[-1.45, 1.85, -2.98]} label="Corkboard — take a closer look" onClick={() => p.onFocus('cork')} labelY={0.45}>
        <Corkboard />
      </Clickable>
      {/* hot coffee by day, iced coffee at night */}
      <group visible={!p.night}>
        <HotCoffeeMug />
      </group>
      <group visible={p.night}>
        <IcedCoffeeJar />
      </group>
      {/* right in the desk lamp's pool of light */}
      <Clickable id="papers" position={[-0.6, 0.75, -2.34]} label="My papers" onClick={() => p.onExtra('papers')} labelY={0.12}>
        <PaperStack />
      </Clickable>
      <MonoblocChair />
      <Clickable id="jeepney" position={[0.52, 0.75, -2.84]} label="Jeepney" onClick={() => p.onExtra('jeepney')} labelY={0.3}>
        <Jeepney />
      </Clickable>
      {/* eye level above the record cabinet, so they're readable from the chair (click to zoom in) */}
      <Clickable id="credentials" position={[2.0, 1.22, -2.98]} label="Certificates — take a closer look" onClick={() => p.onFocus('certs')} labelY={0.32}>
        <Certificates />
      </Clickable>

      {/* to your left: the window wall */}
      {/* decoration only — not clickable */}
      <group position={[WINDOW_CENTER[0] + 0.02, WINDOW_CENTER[1], WINDOW_CENTER[2]]}>
        <CapizWindow night={p.night} rainy={p.rainy} />
      </group>
      <Clickable id="parol" position={[-2.2, 2.4, -1.9]} label={p.night ? 'Parol — turn the day back on' : 'Parol — make it night'} onClick={p.onToggleNight} labelY={-0.75}>
        <Parol lit={p.night && !p.cozy} />
      </Clickable>

      {/* to your right: music, films, bed */}
      <Clickable id="films" position={[2.0, 2.0, -2.98]} label="My top 4 films" onClick={() => p.onExtra('films')} labelY={0.42}>
        <Posters />
      </Clickable>
      <RecordCabinet />
      <Clickable id="record" position={[2.0, 0.66, -2.65]} label="Record player" onClick={() => {
          setPlaying((x) => !x)
          p.onExtra('music')
        }}
        labelY={0.35}
      >
        <RecordPlayer playing={playing} />
      </Clickable>
      {/* on its stand beside the nightstand, turned toward the middle of the room */}
      <Clickable id="guitar" position={[-2.62, 0, 0.8]} label="Guitar" onClick={() => p.onExtra('guitar')} labelY={1.15}>
        <group rotation={[0, 1.47, 0]}>
          <GuitarStandIn />
        </group>
      </Clickable>
      <Bed />

      {/* behind you (hidden in the welcome page's cutaway, where their backs would face the camera) */}
      <group visible={p.intro === 'done'}>
        <Door />
        <Aparador />
        <WallClock face={clockFace} />
      </group>
    </>
  )
}

function Lights({ night, rainy }: { night: boolean; rainy: boolean }) {
  const sun = night ? '#6f80c8' : rainy ? '#dfe4ea' : '#ffd9a0'
  return (
    <>
      <ambientLight intensity={night ? 0.06 : 0.18} color={night ? '#7f86c0' : '#fff1dc'} />
      {/* Sun (or moon) — the only way in is through the window, so it paints a window-shaped patch */}
      <directionalLight
        castShadow
        position={SUN_POSITION.toArray()}
        intensity={night ? 0.5 : rainy ? 1.6 : 4.2}
        color={sun}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
        shadow-camera-near={1}
        shadow-camera-far={25}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-radius={6}
        shadow-blurSamples={12}
      />
      {/* Soft skylight bouncing in from the window */}
      <pointLight position={[-2.4, 1.9, -0.6]} intensity={night ? 0.6 : rainy ? 2.5 : 4} distance={7} decay={1.4} color={night ? '#5a6ab0' : '#fff2dc'} />
      <EnvironmentLight night={night} />
    </>
  )
}

/** Image-based lighting built from simple light cards — no downloads. Rendered once. */
function EnvironmentLight({ night }: { night: boolean }) {
  return (
    <>
      <Environment resolution={128} environmentIntensity={night ? 0.12 : 0.8}>
        <Lightformer form="rect" intensity={night ? 0.4 : 3} color={night ? '#5a6ab0' : '#fff4e0'} position={[-5, 2, -0.6]} rotation-y={Math.PI / 2} scale={[2, 1.4, 1]} />
        <Lightformer form="rect" intensity={0.6} color="#f3e2c8" position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[6, 6, 1]} />
        <Lightformer form="rect" intensity={0.35} color="#e8c9a0" position={[5, 1.5, 0]} rotation-y={-Math.PI / 2} scale={[6, 3, 1]} />
      </Environment>
    </>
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
 * The sun never moves, so render its shadow map once (and again on day/night or weather changes)
 * instead of every frame.
 */
function StaticShadows({ deps }: { deps: unknown[] }) {
  const gl = useThree((s) => s.gl)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    gl.shadowMap.autoUpdate = false
    const refresh = () => {
      gl.shadowMap.needsUpdate = true
      invalidate()
    }
    refresh()
    // late-arriving textures/fonts can change what's on screen; refresh once more shortly after
    const id = setTimeout(refresh, 800)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, invalidate, ...deps])
  return null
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

/* ---------- interaction ---------- */

function Clickable({
  id,
  position,
  label,
  onClick,
  children,
  labelY = 0.5,
  hint = false,
}: {
  /** Stable name (clk_<id>) so the object survives the Blender round trip. */
  id: string
  position: [number, number, number]
  label: string
  onClick: () => void
  children: ReactNode
  labelY?: number
  hint?: boolean
}) {
  const guide = useContext(GuideCtx)
  hint = hint || guide.hintId === id
  const ref = useRef<THREE.Group>(null!)
  const [hover, setHover] = useState(false)
  useCursor(hover)
  const target = useMemo(() => new THREE.Vector3(), [])
  const anchor = useMemo(() => new THREE.Vector3(), [])

  // Plain DOM label positioned over the canvas each frame (cheaper and steadier than a React portal per object).
  const el = useMemo(() => {
    const wrap = document.createElement('div')
    wrap.className = 'room-label-anchor'
    wrap.appendChild(document.createElement('div'))
    return wrap
  }, [])
  useEffect(() => {
    document.getElementById('room-labels')?.appendChild(el)
    return () => el.remove()
  }, [el])
  useEffect(() => {
    const inner = el.firstChild as HTMLDivElement
    inner.textContent = label
    inner.className = `room-label${hover || hint ? ' room-label--on' : ''}${hint && !hover ? ' room-label--hint' : ''}`
  }, [el, label, hover, hint])

  useFrame(({ camera, size, invalidate }, dt) => {
    const s = hover ? 1.06 : 1
    ref.current.scale.lerp(target.set(s, s, s), 1 - Math.exp(-dt * 14))
    if (Math.abs(ref.current.scale.x - s) > 0.001) invalidate()
    if (!hover && !hint) return
    anchor.set(0, labelY, 0)
    ref.current.localToWorld(anchor).project(camera)
    const x = ((anchor.x + 1) / 2) * size.width
    const y = ((1 - anchor.y) / 2) * size.height
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
    el.style.visibility = anchor.z < 1 ? 'visible' : 'hidden'
  })

  return (
    <group
      ref={ref}
      name={`clk_${id}`}
      position={position}
      onPointerOver={(e) => {
        e.stopPropagation()
        setHover(true)
      }}
      onPointerOut={() => setHover(false)}
      onClick={(e) => {
        e.stopPropagation()
        setHover(false)
        guide.onDiscover(id)
        onClick()
      }}
    >
      {children}
    </group>
  )
}

