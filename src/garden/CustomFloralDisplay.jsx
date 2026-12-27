import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { PATH, heightAt } from '../world/terrain'
import { REEL, tod } from '../night/tod'
import { applyTime } from '../night/Reel'

/** 4x4 atlas: 12 crisp flower blossoms + 4 botanical leaf sprites */
function createFlowerAndLeafAtlas() {
  const size = 512
  const cell = size / 4
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')
  g.clearRect(0, 0, size, size)

  const flowerConfigs = [
    { petals: 12, len: 0.45, wid: 0.14, round: 0.85, layers: 1, center: 0.16 },
    { petals: 8, len: 0.44, wid: 0.24, round: 0.95, layers: 2, center: 0.14 },
    { petals: 5, len: 0.45, wid: 0.30, round: 1.0, layers: 1, center: 0.14 },
    { petals: 10, len: 0.45, wid: 0.18, round: 0.65, layers: 2, center: 0.18 },
    { petals: 6, len: 0.44, wid: 0.26, round: 0.9, layers: 2, center: 0.12 },
    { petals: 16, len: 0.45, wid: 0.11, round: 0.8, layers: 1, center: 0.20 },
  ]

  for (let idx = 0; idx < 16; idx++) {
    const col = idx % 4
    const row = Math.floor(idx / 4)
    const cx = col * cell + cell * 0.5
    const cy = row * cell + cell * 0.5

    g.save()
    g.translate(cx, cy)

    if (idx >= 12) {
      g.rotate((idx - 12) * 0.65 - 0.5)
      const len = cell * 0.45
      const wid = cell * 0.25
      const lgrd = g.createLinearGradient(0, -len, 0, len)
      lgrd.addColorStop(0, '#ffffff')
      lgrd.addColorStop(0.55, '#ebf7e8')
      lgrd.addColorStop(1, '#cbe3c5')
      g.fillStyle = lgrd
      g.beginPath()
      g.moveTo(0, -len)
      g.bezierCurveTo(wid * 1.15, -len * 0.35, wid * 1.1, len * 0.55, 0, len)
      g.bezierCurveTo(-wid * 1.1, len * 0.55, -wid * 1.15, -len * 0.35, 0, -len)
      g.closePath()
      g.fill()

      g.strokeStyle = 'rgba(70, 110, 65, 0.55)'
      g.lineWidth = 2.4
      g.beginPath()
      g.moveTo(0, len * 0.92)
      g.lineTo(0, -len * 0.85)
      for (let v = -2; v <= 2; v++) {
        const y0 = v * len * 0.24
        g.moveTo(0, y0)
        g.lineTo(wid * 0.65, y0 - len * 0.16)
        g.moveTo(0, y0)
        g.lineTo(-wid * 0.65, y0 - len * 0.16)
      }
      g.stroke()
    } else {
      const cfg = flowerConfigs[idx % flowerConfigs.length]
      g.rotate(idx * 0.41)

      for (let layer = 0; layer < cfg.layers; layer++) {
        const n = cfg.petals + (layer === 1 ? 2 : 0)
        const scale = layer === 0 ? 1.0 : 0.66
        g.save()
        g.rotate(layer * 0.38)
        for (let i = 0; i < n; i++) {
          g.save()
          g.rotate((i / n) * Math.PI * 2)
          const plen = cell * cfg.len * scale
          const pwid = cell * cfg.wid * scale
          const grd = g.createRadialGradient(0, plen * 0.3, 1, 0, plen * 0.55, plen * 0.8)
          grd.addColorStop(0, 'rgba(255,255,255,1)')
          grd.addColorStop(0.75, 'rgba(246,246,252,0.98)')
          grd.addColorStop(1, 'rgba(215,220,235,0.92)')
          g.fillStyle = grd
          g.beginPath()
          g.moveTo(0, 0)
          g.bezierCurveTo(-pwid, plen * 0.35, -pwid * cfg.round, plen, 0, plen)
          g.bezierCurveTo(pwid * cfg.round, plen, pwid, plen * 0.35, 0, 0)
          g.fill()
          g.restore()
        }
        g.restore()
      }

      const cr = cell * cfg.center
      const cgrd = g.createRadialGradient(0, 0, 0, 0, 0, cr)
      cgrd.addColorStop(0, '#ffe885')
      cgrd.addColorStop(0.7, '#f5a623')
      cgrd.addColorStop(1, 'rgba(210, 120, 20, 0)')
      g.fillStyle = cgrd
      g.beginPath()
      g.arc(0, 0, cr, 0, Math.PI * 2)
      g.fill()
    }

    g.restore()
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

/** Fast, aspect-preserving 3D sampler placed at (xOffset, yCenter) */
function sampleImage3D(imgEl, targetBudget, xOffset, yCenter, maxWorldSpan, rng) {
  const MAX_S = 100
  const iw = imgEl.naturalWidth || imgEl.width || MAX_S
  const ih = imgEl.naturalHeight || imgEl.height || MAX_S
  const fit = MAX_S / Math.max(iw, ih)
  const cw = Math.max(16, Math.round(iw * fit))
  const ch = Math.max(16, Math.round(ih * fit))

  const c = document.createElement('canvas')
  c.width = cw
  c.height = ch
  const g = c.getContext('2d')
  g.clearRect(0, 0, cw, ch)
  g.drawImage(imgEl, 0, 0, cw, ch)

  const { data } = g.getImageData(0, 0, cw, ch)
  const worldW = (cw / Math.max(cw, ch)) * maxWorldSpan
  const worldH = (ch / Math.max(cw, ch)) * maxWorldSpan

  const raw = []
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const idx = (y * cw + x) * 4
      if (data[idx + 3] > 28) {
        raw.push({
          x: (x / cw - 0.5) * worldW + xOffset,
          y: -(y / ch - 0.5) * worldH + yCenter,
          r: data[idx] / 255,
          g: data[idx + 1] / 255,
          b: data[idx + 2] / 255,
          nx: (x / cw - 0.5) * 2,
          ny: (y / ch - 0.5) * 2,
        })
      }
    }
  }
  if (raw.length === 0) return { pts: [], worldH }

  const step = Math.max(1, Math.floor(raw.length / targetBudget))
  const cellSize = maxWorldSpan / Math.max(cw, ch)
  const pts = []
  for (let i = 0; i < raw.length && pts.length < targetBudget; i += step) {
    const p = raw[i]
    const lum = 0.299 * p.r + 0.587 * p.g + 0.114 * p.b
    const isLeaf = rng() < 0.05
    const tile = isLeaf ? 12 + Math.floor(rng() * 4) : Math.floor(rng() * 12)
    const col = new THREE.Color(p.r, p.g, p.b)
    if (isLeaf) {
      col.lerp(new THREE.Color('#2d8a34'), 0.35)
    } else {
      col.offsetHSL((rng() - 0.5) * 0.006, 0.04, (rng() - 0.5) * 0.02)
    }

    const radial = Math.max(0, 1 - (p.nx * p.nx + p.ny * p.ny) * 0.45)
    const side = rng() < 0.5 ? 1 : -1
    const depth = side * (0.4 + 1.1 * radial + 0.7 * lum) + (rng() - 0.5) * 0.15

    const baseScale = Math.max(0.28, cellSize * Math.sqrt(step) * 2.0)
    pts.push({
      x: p.x + (rng() - 0.5) * cellSize * 0.35,
      y: p.y + (rng() - 0.5) * cellSize * 0.35,
      z: depth,
      col,
      tile,
      scale: isLeaf ? baseScale * (0.78 + rng() * 0.18) : baseScale * (0.95 + rng() * 0.22),
    })
  }
  return { pts, worldH }
}

const TEXT_PALETTE = ['#ffffff', '#fff6d6', '#ff3b7f', '#ff85b3', '#ffd166']

function sampleText3D(text, count, yCenter, worldWidth, rng) {
  const clean = (text || '').trim()
  if (!clean) return []

  const W = 1024
  const H = 300
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')
  g.clearRect(0, 0, W, H)

  const lines = clean.split(/\r?\n/).slice(0, 3)
  const longest = Math.max(...lines.map((l) => l.length), 1)
  const fontSize = Math.max(54, Math.min(142, Math.floor(840 / Math.max(longest * 0.65, 4))))
  g.font = `700 ${fontSize}px "Manrope", "Cormorant Garamond", sans-serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#ffffff'

  const lineH = fontSize * 1.14
  const startY = H * 0.5 - ((lines.length - 1) * lineH) * 0.5
  lines.forEach((line, idx) => g.fillText(line, W * 0.5, startY + idx * lineH, W - 72))

  const { data } = g.getImageData(0, 0, W, H)
  const candidates = []
  for (let y = 0; y < H; y += 3) {
    for (let x = 0; x < W; x += 3) {
      if (data[(y * W + x) * 4 + 3] > 95) {
        candidates.push({
          x: (x / W - 0.5) * worldWidth,
          y: -(y / H - 0.5) * (worldWidth * (H / W)) + yCenter,
        })
      }
    }
  }
  if (candidates.length === 0) return []

  const out = []
  for (let i = 0; i < count; i++) {
    const p = candidates[Math.floor(rng() * candidates.length)]
    const isLeaf = rng() < 0.08
    const tile = isLeaf ? 12 + Math.floor(rng() * 4) : Math.floor(rng() * 12)
    const col = isLeaf
      ? new THREE.Color('#3aa643').lerp(new THREE.Color('#6cd466'), rng() * 0.4)
      : new THREE.Color(TEXT_PALETTE[Math.floor(rng() * TEXT_PALETTE.length)])
    out.push({
      x: p.x + (rng() - 0.5) * 0.05,
      y: p.y + (rng() - 0.5) * 0.05,
      z: (rng() - 0.5) * 0.85,
      col,
      tile,
      scale: isLeaf ? 0.22 + rng() * 0.08 : 0.28 + rng() * 0.12,
    })
  }
  return out
}

/**
 * Giant 10x scale 3D floral monument:
 * - Multiple uploaded images arranged symmetrically starting from the middle (x = 0)
 * - Text centered in the middle below the images
 * - Meadow-erupting tornado -> Full-HD glowing flowers & leaves
 */
export default function CustomFloralDisplay({ config }) {
  const { scene } = useThree()
  const [loadedImgs, setLoadedImgs] = useState([])
  const atlas = useMemo(() => createFlowerAndLeafAtlas(), [])
  const startRef = useRef(performance.now())

  // 32m ahead along the path, towering in the sky so 10x-bigger images & text fit cleanly in the middle
  const anchor = useMemo(() => {
    const pStart = PATH.getPointAt(0)
    const pAhead = PATH.getPointAt(0.035)
    const dir = pAhead.clone().sub(pStart).setY(0).normalize()
    const tx = pStart.x + dir.x * 32.0
    const tz = pStart.z + dir.z * 32.0
    const y = heightAt(pStart.x, pStart.z) + 10.5
    const yaw = Math.atan2(pStart.x - tx, pStart.z - tz)
    return { pos: [tx, y, tz], rotY: yaw }
  }, [])

  const imageUrls = useMemo(() => {
    if (Array.isArray(config?.images) && config.images.length > 0) return config.images
    if (config?.imageDataUrl) return [config.imageDataUrl]
    return []
  }, [config?.images, config?.imageDataUrl])

  useEffect(() => {
    startRef.current = performance.now()
    if (imageUrls.length === 0) {
      setLoadedImgs([])
      return
    }
    let alive = true
    Promise.all(
      imageUrls.map(
        (src) =>
          new Promise((resolve) => {
            const img = new Image()
            img.onload = () => resolve(img)
            img.onerror = () => resolve(null)
            img.src = src
          }),
      ),
    ).then((imgs) => {
      if (alive) setLoadedImgs(imgs.filter(Boolean))
    })
    return () => { alive = false }
  }, [imageUrls, config?.text, config?.density])

  const mesh = useMemo(() => {
    if (imageUrls.length > 0 && loadedImgs.length === 0) return null
    let s = 2026
    const rng = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646 }

    const rawDensity = Number(config?.density) || 36000
    const total = Math.max(20000, Math.min(56000, rawDensity < 16000 ? rawDensity * 4 : rawDensity))
    const hasImgs = loadedImgs.length > 0
    const hasText = Boolean(config?.text && config.text.trim())

    let allImgPts = []
    let minImgY = 0

    if (hasImgs) {
      const imgBudgetTotal = hasText ? Math.round(total * 0.76) : total
      const perImgBudget = Math.max(2500, Math.floor(imgBudgetTotal / loadedImgs.length))
      const count = loadedImgs.length
      const cols = Math.min(count, 3)
      const rows = Math.ceil(count / cols)
      // 10x bigger scale: 17m for single image, 12m-14m per image when multiple
      const span = count === 1 ? (hasText ? 16.5 : 19.5) : count === 2 ? 13.5 : 11.5
      const gapX = span * 1.15
      const gapY = span * 1.12

      loadedImgs.forEach((imgEl, idx) => {
        const row = Math.floor(idx / cols)
        const col = idx % cols
        const itemsInRow = row === rows - 1 ? count - row * cols : cols
        // Centered symmetrically around middle (x = 0)
        const xOff = (col - (itemsInRow - 1) * 0.5) * gapX
        const yOff = ((rows - 1) * 0.5 - row) * gapY + (hasText ? 2.2 : 0.0)
        const res = sampleImage3D(imgEl, perImgBudget, xOff, yOff, span, rng)
        allImgPts.push(...res.pts)
        minImgY = Math.min(minImgY, yOff - res.worldH * 0.5)
      })
    }

    const textCount = hasText ? (hasImgs ? Math.round(total * 0.24) : total) : 0
    const textY = hasImgs ? minImgY - 3.6 : 0.0
    const textPts = hasText ? sampleText3D(config.text, textCount, textY, hasImgs ? 26.0 : 30.0, rng) : []

    const pts = [...allImgPts, ...textPts]
    const n = pts.length
    if (n === 0) return null

    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3))
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2))
    g.setIndex([0, 1, 2, 0, 2, 3])

    const aTarget = new Float32Array(n * 3)
    const aOrigin = new Float32Array(n * 3)
    const aCol = new Float32Array(n * 3)
    const aMeta = new Float32Array(n * 4)

    for (let i = 0; i < n; i++) {
      const p = pts[i]
      aTarget[i * 3] = p.x
      aTarget[i * 3 + 1] = p.y
      aTarget[i * 3 + 2] = p.z

      // Spawn across the meadow flower bed below
      const groundAngle = rng() * Math.PI * 2
      const groundDist = 2.0 + rng() * 24.0
      aOrigin[i * 3] = Math.cos(groundAngle) * groundDist
      aOrigin[i * 3 + 1] = -10.5 + (rng() - 0.5) * 0.8
      aOrigin[i * 3 + 2] = Math.sin(groundAngle) * groundDist

      aCol[i * 3] = p.col.r
      aCol[i * 3 + 1] = p.col.g
      aCol[i * 3 + 2] = p.col.b

      aMeta[i * 4] = p.tile
      aMeta[i * 4 + 1] = p.scale
      aMeta[i * 4 + 2] = rng()
      aMeta[i * 4 + 3] = 5.0 + rng() * 16.0
    }

    g.setAttribute('aTarget', new THREE.InstancedBufferAttribute(aTarget, 3))
    g.setAttribute('aOrigin', new THREE.InstancedBufferAttribute(aOrigin, 3))
    g.setAttribute('aCol', new THREE.InstancedBufferAttribute(aCol, 3))
    g.setAttribute('aMeta', new THREE.InstancedBufferAttribute(aMeta, 4))
    g.instanceCount = n

    const material = new THREE.ShaderMaterial({
      transparent: false,
      depthWrite: true,
      side: THREE.DoubleSide,
      uniforms: {
        uAtlas: { value: atlas },
        uStorm: { value: 0 },
        uNight: tod.uNight,
        uTime: { value: 0 },
      },
      vertexShader: `
        attribute vec3 aTarget;
        attribute vec3 aOrigin;
        attribute vec3 aCol;
        attribute vec4 aMeta;
        varying vec2 vUv;
        varying vec3 vCol;
        varying float vGlow;
        uniform float uStorm;
        uniform float uNight;
        uniform float uTime;

        void main() {
          float tile = aMeta.x;
          vUv = (uv + vec2(mod(tile, 4.0), 3.0 - floor(tile / 4.0))) * 0.25;

          float seed = aMeta.z;
          float funnelR = aMeta.w;

          float settle = smoothstep(0.0, 1.0, clamp((uStorm - seed * 0.35) / 0.65, 0.0, 1.0));
          float lift = max(0.0, sin(settle * 3.14159265));

          vec3 base = mix(aOrigin, aTarget, settle);

          float spinAngle = seed * 6.283185 + settle * (12.0 + seed * 6.0) - uTime * 2.2 * lift;
          float swirlR = funnelR * lift * (0.4 + 0.6 * settle);
          base.x += cos(spinAngle) * swirlR;
          base.z += sin(spinAngle) * swirlR;
          base.y += lift * (3.0 + seed * 6.0);

          base.x += sin(uTime * 1.4 + seed * 18.0) * (0.015 + 0.25 * lift);
          base.y += cos(uTime * 1.2 + seed * 15.0) * (0.015 + 0.25 * lift);

          float pulse = 0.85 + 0.15 * sin(uTime * 2.0 + seed * 24.0);
          vGlow = 1.0 + uNight * (1.2 + 0.25 * pulse) + 0.25 * lift;
          vCol = aCol;

          float sc = aMeta.y * (0.85 + 0.15 * settle + 1.15 * lift);
          vec4 mvCenter = modelViewMatrix * vec4(base, 1.0);
          float rot = uTime * (0.2 + 2.8 * lift) * (seed - 0.5) + seed * 6.283185;
          float cs = cos(rot), sn = sin(rot);
          mvCenter.xy += vec2(position.x * cs - position.y * sn, position.x * sn + position.y * cs) * sc;
          gl_Position = projectionMatrix * mvCenter;
        }
      `,
      fragmentShader: `
        uniform sampler2D uAtlas;
        varying vec2 vUv;
        varying vec3 vCol;
        varying float vGlow;
        void main() {
          vec4 tex = texture2D(uAtlas, vUv);
          if (tex.a < 0.35) discard;
          gl_FragColor = vec4(tex.rgb * vCol * vGlow, 1.0);
        }
      `,
    })

    const m = new THREE.Mesh(g, material)
    m.frustumCulled = false
    return m
  }, [atlas, loadedImgs, imageUrls.length, config?.text, config?.density])

  useFrame((_, dt) => {
    const elapsed = (performance.now() - startRef.current) / 1000
    if (mesh) {
      mesh.material.uniforms.uTime.value += dt
      mesh.material.uniforms.uStorm.value = Math.min(1, Math.max(0, (elapsed - 1.0) / 5.5))
    }
    if (!REEL) {
      applyTime(Math.min(17.5, elapsed * 1.15), scene)
    }
  })

  if (!mesh) return null
  return (
    <group position={anchor.pos} rotation={[0, anchor.rotY, 0]}>
      <primitive key={mesh.uuid} object={mesh} />
    </group>
  )
}
