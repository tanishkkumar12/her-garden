import { Suspense, useEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import World from './World'
import Overlay from './ui/Overlay'
import { REEL, CODE, SCENE_H } from './night/tod'
import { CodeEditor } from './night/CodeEditor'
import { ReelOverlay } from './night/Reel'
import AdminPanel from './admin/AdminPanel'

// ?q=low | medium | high (default high on desktop, medium on mobile for fast smooth loading).
const quality = new URLSearchParams(window.location.search).get('q') || (window.innerWidth < 768 ? 'medium' : 'high')
const IS_ADMIN = new URLSearchParams(window.location.search).has('admin')

function ReadySignal({ onReady }) {
  useEffect(() => {
    const id = requestAnimationFrame(() => onReady())
    return () => cancelAnimationFrame(id)
  }, [onReady])
  return null
}

export default function App() {
  const [ready, setReady] = useState(false)
  if (IS_ADMIN) return <AdminPanel />

  return (
    <>
      <div style={CODE ? { position: 'fixed', left: 0, top: 0, width: '100%', height: SCENE_H } : { position: 'fixed', inset: 0 }}>
        <Canvas
          frameloop={REEL ? 'never' : 'always'}
          shadows
          dpr={[1, quality === 'low' ? 1.15 : 1.5]}
          gl={{ preserveDrawingBuffer: REEL, antialias: false, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
          camera={{ fov: CODE ? 48 : 55, near: 0.05, far: 2000, position: [26, 46, 118] }}
        >
          <Suspense fallback={null}>
            <World quality={quality} />
            <ReadySignal onReady={() => setReady(true)} />
          </Suspense>
        </Canvas>
      </div>
      {!REEL && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 50,
            pointerEvents: 'none',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'radial-gradient(circle at center, #1b1736 0%, #090c1a 100%)',
            color: '#fff',
            fontFamily: 'Manrope, system-ui, sans-serif',
            opacity: ready ? 0 : 1,
            transition: 'opacity 0.9s ease-out',
          }}
        >
          <div style={{ fontSize: 24, fontFamily: '"Cormorant Garamond", Georgia, serif', fontStyle: 'italic', letterSpacing: 1 }}>
            Her Garden
          </div>
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.68)', marginTop: 8, letterSpacing: 2, textTransform: 'uppercase' }}>
            Blooming flowers...
          </div>
        </div>
      )}
      {CODE && <><style>{'html,body,#root{background:#000 !important}'}</style><CodeEditor /></>}
      {REEL ? <ReelOverlay /> : <Overlay />}
    </>
  )
}
