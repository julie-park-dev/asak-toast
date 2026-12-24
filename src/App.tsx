import { lazy, Suspense, useEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { ACESFilmicToneMapping, SRGBColorSpace } from 'three'
import { Scene } from './scene/Scene'
import { Hud } from './ui/Hud'
import { app } from './ui/app'
import { LoadingScreen, TitleScreen } from './ui/Screens'
import { CLEAN_SHOT } from './shot'

if (CLEAN_SHOT) document.documentElement.classList.add('clean-shot')

// r3f-perf is only imported in dev, so it never ships in the production bundle.
const Perf = import.meta.env.DEV
  ? lazy(() => import('r3f-perf').then((m) => ({ default: m.Perf })))
  : null

// Dev tools (timer speed, hooks for the scripted play-throughs): only with `?dev` in the URL (also on a
// production build). They are separate chunks, so a normal visit never downloads them.
const SHOW_DEV_PANEL = new URLSearchParams(location.search).has('dev')
const DevPanel = SHOW_DEV_PANEL ? lazy(() => import('./DevPanel').then((m) => ({ default: m.DevPanel }))) : null
const DevProbe = SHOW_DEV_PANEL ? lazy(() => import('./scene/DevProbe').then((m) => ({ default: m.DevProbe }))) : null

/** Mounted after the scene: its models are loaded and it is about to render (ends the loading screen). */
function SceneReady() {
  useEffect(() => {
    const id = requestAnimationFrame(() => app.set({ sceneReady: true }))
    return () => cancelAnimationFrame(id)
  }, [])
  return null
}

/** Pause rendering while the tab is hidden (rAF already throttles, this stops it outright). */
function usePageVisible() {
  const [visible, setVisible] = useState(() => !document.hidden)
  useEffect(() => {
    const onChange = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])
  return visible
}

export default function App() {
  const visible = usePageVisible()

  return (
    <>
      <Canvas
        frameloop={visible ? 'always' : 'never'}
        dpr={[1, 1.75]}
        shadows="percentage"
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: ACESFilmicToneMapping,
          outputColorSpace: SRGBColorSpace,
        }}
        camera={{ fov: 42, near: 0.1, far: 30 }}
      >
        <Suspense fallback={null}>
          <Scene />
          <SceneReady />
        </Suspense>
        {DevProbe && (
          <Suspense fallback={null}>
            <DevProbe />
          </Suspense>
        )}
        {Perf && (
          <Suspense fallback={null}>
            <Perf position="top-left" minimal />
          </Suspense>
        )}
      </Canvas>
      {!CLEAN_SHOT && (
        <>
          <Hud />
          <LoadingScreen />
          <TitleScreen />
        </>
      )}
      {DevPanel && !CLEAN_SHOT && (
        <Suspense fallback={null}>
          <DevPanel />
        </Suspense>
      )}
    </>
  )
}
