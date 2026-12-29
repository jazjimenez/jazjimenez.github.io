import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { EffectComposer, SMAA } from '@react-three/postprocessing'
import { lazy, useEffect, useMemo, useRef, useState } from 'react'
import BakedScene, { type ClickSpec } from './BakedScene'
import FirstPersonRig, { type AimRequest, type IntroMode, type LaptopMode } from './FirstPersonRig'
import { InkEffect } from './InkEffect'
import { SEAT_EYE } from './layout'
import RoomKeys from './RoomKeys'
import { activeScreen, type FocusId, type ScreenId } from './screenPortal'
import SunShafts from './SunShafts'
import type { InspectPose } from './vantages'

const RealtimeScene = lazy(() => import('./RealtimeScene'))

export type RoomExtraKey = 'films' | 'music' | 'parol' | 'jeepney' | 'guitar' | 'papers'

export type RoomProps = {
  night: boolean
  cozy: boolean
  onLamp: () => void
  rainy: boolean
  paused: boolean
  laptopMode: LaptopMode
  intro: IntroMode
  onArrived: () => void
  onEnteredLaptop: () => void
  onLeftLaptop: () => void
  onOpenLaptop: (screen: ScreenId) => void
  screen: ScreenId
  hintId: string | null
  onDiscover: (id: string) => void
  onReady?: () => void
  focus: FocusId | null
  onFocus: (f: FocusId | null) => void
  inspectPose: InspectPose | null
  aim: AimRequest | null
  foundIds: string[]
  pinging: boolean
  onOpenCredentials: () => void
  onToggleNight: () => void
  onExtra: (key: RoomExtraKey) => void
  look: number
  onLookRequest: (dir: -1 | 1) => void
  onSpotSelect: (spot: number) => void
  onExplore: () => void
}

type Tier = 0 | 1 | 2
const TIER_DPR: Record<Tier, number> = { 0: 1, 1: 1.25, 2: 2 }
const START_TIER: Tier = typeof window !== 'undefined' && window.innerWidth < 720 ? 1 : 2

function useBakedRoom() {
  return useMemo(() => __HAS_BAKED__ && !new URLSearchParams(location.search).has('realtime'), [])
}

export default function Room(props: RoomProps) {
  activeScreen.id = props.screen
  const [tier, setTier] = useState<Tier>(START_TIER)
  const baked = useBakedRoom()
  return (
    <div className="room">
      <Canvas
        shadows={baked ? false : 'variance'}
        dpr={Math.min(TIER_DPR[tier], window.devicePixelRatio || 1)}
        frameloop={props.paused ? 'never' : 'demand'}
        camera={{ fov: 62, position: SEAT_EYE.toArray(), near: 0.05, far: 60 }}
        gl={{ antialias: true, powerPreference: 'high-performance', stencil: false }}
        resize={{ offsetSize: true }}
      >
        {props.intro === 'done' && <color attach="background" args={[props.night ? '#16185e' : '#ffffff']} />}
        {baked ? <BakedRoomScene {...props} /> : <RealtimeScene {...props} />}
        <QualityGovernor tier={tier} onChange={setTier} />
        <InkEffects night={props.night} cozy={props.cozy} />
      </Canvas>
      <div className="room-labels" id="room-labels" />
    </div>
  )
}

const NO_CLICKS: ClickSpec[] = []

function openOn(p: RoomProps, id: ScreenId) {
  activeScreen.id = id
  p.onOpenLaptop(id)
}

export function lampLabel(p: RoomProps) {
  if (!p.night) return 'Desk lamp — click for a cozy night'
  return p.cozy ? 'Turn the other lights back on' : 'Just the desk lamp, please'
}

function BakedRoomScene(p: RoomProps) {
  const [playing, setPlaying] = useState(false)
  const foundSet = useMemo(() => new Set(p.foundIds), [p.foundIds])
  const clickables: ClickSpec[] = [
    { id: 'monitor', label: 'Work — projects & résumé', labelY: 0.62, onClick: () => openOn(p, 'monitor') },
    { id: 'laptop', label: 'Lab — Filipino NLP research', labelY: 0.36, onClick: () => openOn(p, 'laptop') },
    { id: 'cork', label: 'Corkboard — take a closer look', labelY: 0.45, onClick: () => p.onFocus('cork') },
    { id: 'jeepney', label: 'Jeepney', labelY: 0.3, onClick: () => p.onExtra('jeepney') },
    { id: 'credentials', label: 'Certificates — take a closer look', labelY: 0.02, onClick: () => p.onFocus('certs') },
    { id: 'parol', label: p.night ? 'Parol — turn the day back on' : 'Parol — make it night', labelY: -0.75, onClick: p.onToggleNight },
    { id: 'lamp', label: lampLabel(p), labelY: 0.82, onClick: p.onLamp },
    { id: 'papers', label: 'My papers', labelY: 0.12, onClick: () => p.onExtra('papers') },
    { id: 'guitar', label: 'Guitar', labelY: 0.68, onClick: () => p.onExtra('guitar') },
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
          hint: c.id === p.hintId,
          found: foundSet.has(c.id),
          ping: p.pinging,
          onClick: () => {
            p.onExplore()
            p.onDiscover(c.id)
            c.onClick()
          },
        }))
      : NO_CLICKS
  return (
    <>
      <FirstPersonRig
        mode={p.laptopMode}
        onEntered={p.onEnteredLaptop}
        onLeft={p.onLeftLaptop}
        look={p.look}
        onLookRequest={p.onLookRequest}
        onSpotSelect={p.onSpotSelect}
        onExplore={p.onExplore}
        intro={p.intro}
        onArrived={p.onArrived}
        focus={p.focus}
        inspectPose={p.inspectPose}
        aim={p.aim}
      />
      <SunShafts strength={p.night ? 0 : p.rainy ? 0.3 : 1} />
      <RoomKeys clickables={live} active={p.laptopMode === 'seat' && !p.focus} />
      <BakedScene
        night={p.night}
        cozy={p.cozy}
        rainy={p.rainy}
        playing={playing}
        clickables={live}
        cutaway={p.intro !== 'done'}
        onReady={p.onReady}
      />
    </>
  )
}

// Day: navy and cobalt ink on white paper. Night: architectural blueprint, cream on navy.
const INK_DAY = { paper: '#ffffff', ink: '#3034b8', line: '#16185e' }
const INK_NIGHT = { paper: '#16185e', ink: '#f4ead8', line: '#16185e' }

function InkEffects({ night, cozy }: { night: boolean; cozy: boolean }) {
  const effect = useMemo(() => new InkEffect(), [])
  const dpr = useThree((s) => s.viewport.dpr)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    effect.set(
      night
        ? { colors: { ...INK_NIGHT, ink: INK_NIGHT.paper, paper: INK_NIGHT.ink }, dpr, lift: cozy ? 0.48 : 0.62, shade: 0.03, invertDark: true }
        : { colors: INK_DAY, dpr, lift: 0.66, shade: 0.04, invertDark: false },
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

function QualityGovernor({ tier, onChange }: { tier: Tier; onChange: (t: Tier) => void }) {
  const samples = useRef<number[]>([])
  const wentDown = useRef(false)
  useFrame((_, dt) => {
    if (dt > 0.25) return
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
