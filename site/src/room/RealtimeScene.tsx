import { Environment, Lightformer, useCursor } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import FirstPersonRig from './FirstPersonRig'
import { SUN_POSITION, WINDOW_CENTER } from './layout'
import { onLiveTextureChange } from './liveTextures'
import {
  Aparador,
  Bed,
  CapizWindow,
  Certificates,
  Corkboard,
  Desk,
  DeskLamp,
  Door,
  GuitarStandIn,
  HotCoffeeMug,
  IcedCoffeeJar,
  Jeepney,
  Keyboard,
  LaptopOnStand,
  Monitor,
  MonoblocChair,
  MouseAndPad,
  PaperStack,
  Parol,
  Posters,
  RecordCabinet,
  RecordPlayer,
  WallClock,
} from './props'
import { Clapperboard, FairyLights, Projector } from './props2'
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
import { activeScreen, type ScreenId } from './screenPortal'
import Shell from './Shell'
import SunShafts from './SunShafts'
import { clockFaceTexture } from './textures'
import { lampLabel, type RoomProps } from './Room'
import { wasJustDragged } from './vantages'

function EnvironmentLight({ night }: { night: boolean }) {
  return (
    <Environment resolution={64} environmentIntensity={night ? 0.12 : 0.8}>
      <Lightformer form="rect" intensity={night ? 0.4 : 3} color={night ? '#5a6ab0' : '#fff4e0'} position={[-5, 2, -0.6]} rotation-y={Math.PI / 2} scale={[2, 1.4, 1]} />
      <Lightformer form="rect" intensity={0.6} color="#f3e2c8" position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[6, 6, 1]} />
      <Lightformer form="rect" intensity={0.35} color="#e8c9a0" position={[5, 1.5, 0]} rotation-y={-Math.PI / 2} scale={[6, 3, 1]} />
    </Environment>
  )
}

const GuideCtx = createContext<{ hintId: string | null; onDiscover: (id: string) => void }>({ hintId: null, onDiscover: () => {} })

function openOn(p: RoomProps, id: ScreenId) {
  activeScreen.id = id
  p.onOpenLaptop(id)
}

function useReady(onReady?: () => void) {
  const cb = useRef(onReady)
  cb.current = onReady
  useEffect(() => {
    const id = requestAnimationFrame(() => cb.current?.())
    return () => cancelAnimationFrame(id)
  }, [])
}

export default function RealtimeScene(p: RoomProps) {
  return (
    <GuideCtx.Provider value={{ hintId: p.hintId, onDiscover: p.onDiscover }}>
      <SceneObjects {...p} />
      <StaticShadows deps={[p.night, p.rainy]} />
    </GuideCtx.Provider>
  )
}

function SceneObjects(p: RoomProps) {
  useReady(p.onReady)
  const clockFace = useMemo(() => clockFaceTexture(), [])
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => onLiveTextureChange(invalidate), [invalidate])
  const [playing, setPlaying] = useState(false)
  return (
    <>
      <Lights night={p.night} rainy={p.rainy} />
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

      <Shell night={p.night} rainy={p.rainy} cutaway={p.intro !== 'done'} />
      <SunShafts strength={p.night ? 0 : p.rainy ? 0.3 : 1} />
      <group position={[0, 2.62, -2.975]}>
        <FairyLights lit={p.night && !p.cozy} from={-2.7} to={1.05} sag={0.14} photos={[0.16, 0.36, 0.58, 0.8]} />
      </group>
      <PolyHaven id="filmstrip_projector_8mm" position={[1.56, 0.62, -2.62]} rotation={[0, Math.PI / 2, 0]} scale={0.8}>
        <group scale={0.85}>
          <Projector />
        </group>
      </PolyHaven>
      <PolyHaven id="potted_plant_04" position={[2.5, 0.62, -2.58]} rotation={[0, -0.4, 0]}>
        <Succulent />
      </PolyHaven>

      <PolyHaven id="potted_plant_02" position={[-2.6, 0, -2.58]} rotation={[0, 0.6, 0]}>
        <SnakePlant />
      </PolyHaven>
      <PolyHaven id="pachira_aquatica_01" position={[2.62, 0, 2.62]} rotation={[0, -0.8, 0]}>
        <RubberPlant />
      </PolyHaven>
      <PolyHaven id="painted_wooden_nightstand" position={[-2.72, 0, 1.4]} rotation={[0, Math.PI / 2, 0]}>
        <group rotation={[0, Math.PI / 2, 0]}>
          <Nightstand />
        </group>
      </PolyHaven>
      <PolyHaven id="alarm_clock_01" position={[-2.78, 0.62, 1.28]} rotation={[0, Math.PI / 2 + 0.4, 0]} />
      <group position={[-2.8, 0.62, 1.53]}>
        <ReadingLamp lit={p.night && !p.cozy} />
      </group>
      <group position={[-3, 1.55, 2.3]} rotation={[0, Math.PI / 2, 0]}>
        <WallShelf />
      </group>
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
      <group position={[2.72, 0, 1.35]} rotation={[0, -0.55, 0]}>
        <ArcLamp lit={p.night && !p.cozy} />
      </group>
      <group position={[2.97, 0, -0.55]} rotation={[0, -Math.PI / 2, 0]}>
        <GameShelf />
      </group>

      <group position={[0.86, 0.75, -2.935]} rotation={[-0.14, -0.18, 0]}>
        <Clapperboard />
      </group>

      <Desk />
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
        <group rotation={[0, -0.53, 0]}>
          <DeskLamp night={p.night} />
        </group>
      </Clickable>
      <Clickable id="cork" position={[-1.45, 1.85, -2.98]} label="Corkboard — take a closer look" onClick={() => p.onFocus('cork')} labelY={0.45}>
        <Corkboard />
      </Clickable>
      <group visible={!p.night}>
        <HotCoffeeMug />
      </group>
      <group visible={p.night}>
        <IcedCoffeeJar />
      </group>
      <Clickable id="papers" position={[-0.6, 0.75, -2.34]} label="My papers" onClick={() => p.onExtra('papers')} labelY={0.12}>
        <PaperStack />
      </Clickable>
      <MonoblocChair />
      <Clickable id="jeepney" position={[0.52, 0.75, -2.84]} label="Jeepney" onClick={() => p.onExtra('jeepney')} labelY={0.3}>
        <Jeepney />
      </Clickable>
      <Clickable id="credentials" position={[2.0, 1.22, -2.98]} label="Certificates — take a closer look" onClick={() => p.onFocus('certs')} labelY={0.32}>
        <Certificates />
      </Clickable>

      <group position={[WINDOW_CENTER[0] + 0.02, WINDOW_CENTER[1], WINDOW_CENTER[2]]}>
        <CapizWindow night={p.night} rainy={p.rainy} />
      </group>
      <Clickable id="parol" position={[-2.2, 2.4, -1.9]} label={p.night ? 'Parol — turn the day back on' : 'Parol — make it night'} onClick={p.onToggleNight} labelY={-0.75}>
        <Parol lit={p.night && !p.cozy} />
      </Clickable>

      <Clickable id="films" position={[2.0, 2.0, -2.98]} label="My top 4 films" onClick={() => p.onExtra('films')} labelY={0.42}>
        <Posters />
      </Clickable>
      <RecordCabinet />
      <Clickable
        id="record"
        position={[2.0, 0.66, -2.65]}
        label="Record player"
        onClick={() => {
          setPlaying((x) => !x)
          p.onExtra('music')
        }}
        labelY={0.35}
      >
        <RecordPlayer playing={playing} />
      </Clickable>
      <Clickable id="guitar" position={[-2.62, 0, 0.8]} label="Guitar" onClick={() => p.onExtra('guitar')} labelY={1.15}>
        <group rotation={[0, 1.47, 0]}>
          <GuitarStandIn />
        </group>
      </Clickable>
      <Bed />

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
      <pointLight position={[-2.4, 1.9, -0.6]} intensity={night ? 0.6 : rainy ? 2.5 : 4} distance={7} decay={1.4} color={night ? '#5a6ab0' : '#fff2dc'} />
      <EnvironmentLight night={night} />
    </>
  )
}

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
    const id = setTimeout(refresh, 800)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, invalidate, ...deps])
  return null
}

function Clickable({
  id,
  position,
  label,
  onClick,
  children,
  labelY = 0.5,
  hint = false,
}: {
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
        if (wasJustDragged()) return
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
