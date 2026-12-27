const STORAGE_KEY = 'her_garden_custom_v1'

export function getCustomConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw === 'off') return null
    if (raw === null) {
      return { text: 'for you', images: [makePresetDataUrl('heart')], density: 36000 }
    }
    const parsed = JSON.parse(raw)
    const imgs = Array.isArray(parsed?.images)
      ? parsed.images.filter(Boolean)
      : (parsed?.imageDataUrl ? [parsed.imageDataUrl] : [])
    if (!parsed || (!parsed.text && imgs.length === 0)) return null
    return { ...parsed, images: imgs }
  } catch {
    return null
  }
}

export function saveCustomConfig(config) {
  const imgs = Array.isArray(config.images)
    ? config.images.filter(Boolean)
    : (config.imageDataUrl ? [config.imageDataUrl] : [])
  const payload = {
    text: (config.text || '').trim(),
    images: imgs,
    density: Number(config.density) || 36000,
    updatedAt: Date.now(),
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
  return payload
}

export function clearCustomConfig() {
  localStorage.setItem(STORAGE_KEY, 'off')
}

export async function fetchCloudConfig() {
  try {
    const res = await fetch(`/api/config?t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return null
    const data = await res.json()
    if (data?.localOnly) return null
    if (data?.config && (data.config.text || (Array.isArray(data.config.images) && data.config.images.length > 0))) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data.config))
      return data.config
    }
    return null
  } catch {
    return null
  }
}

export async function saveCloudConfig(config) {
  const payload = saveCustomConfig(config)
  try {
    await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  } catch {
    // Local dev without Vercel API falls back to localStorage silently
  }
  return payload
}

export async function clearCloudConfig() {
  clearCustomConfig()
  try {
    await fetch('/api/config', { method: 'DELETE' })
  } catch {
    // Ignore in local dev
  }
}

/** Resize any Image / File / Blob to a compact PNG Data URL (max 240px) for localStorage */
export function imageElementToDataUrl(img, maxDim = 240) {
  const w = img.naturalWidth || img.width || 240
  const h = img.naturalHeight || img.height || 240
  const scale = Math.min(1, maxDim / Math.max(w, h))
  const cw = Math.max(1, Math.round(w * scale))
  const ch = Math.max(1, Math.round(h * scale))
  const c = document.createElement('canvas')
  c.width = cw
  c.height = ch
  const g = c.getContext('2d')
  g.clearRect(0, 0, cw, ch)
  g.drawImage(img, 0, 0, cw, ch)
  return c.toDataURL('image/png')
}

export function fileToDataUrl(file, maxDim = 260) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Failed to read file'))
    reader.onload = () => {
      const img = new Image()
      img.onload = () => resolve(imageElementToDataUrl(img, maxDim))
      img.onerror = () => reject(new Error('Invalid image file'))
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}

export function urlToDataUrl(url, maxDim = 260) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        resolve(imageElementToDataUrl(img, maxDim))
      } catch {
        reject(new Error('Image host blocked canvas access (CORS). Try downloading and uploading the file instead.'))
      }
    }
    img.onerror = () => reject(new Error('Could not load image from this URL (or CORS blocked).'))
    img.src = url
  })
}

/** Built-in preset shapes rendered onto a canvas so they also become 100% flowers */
export function makePresetDataUrl(name) {
  const S = 220
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')
  g.clearRect(0, 0, S, S)

  if (name === 'heart') {
    const grd = g.createRadialGradient(110, 100, 12, 110, 110, 95)
    grd.addColorStop(0, '#ffd166')
    grd.addColorStop(0.45, '#ff4d8d')
    grd.addColorStop(0.85, '#c9184a')
    grd.addColorStop(1, '#fff5f8')
    g.fillStyle = grd
    g.beginPath()
    for (let i = 0; i <= 200; i++) {
      const t = (i / 200) * Math.PI * 2
      const x = 110 + 5.6 * 16 * Math.pow(Math.sin(t), 3)
      const y = 104 - 5.6 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))
      if (i === 0) g.moveTo(x, y)
      else g.lineTo(x, y)
    }
    g.closePath()
    g.fill()
    g.lineWidth = 8
    g.strokeStyle = '#fff9ee'
    g.stroke()
  } else if (name === 'butterfly') {
    const grd = g.createRadialGradient(110, 110, 10, 110, 110, 95)
    grd.addColorStop(0, '#ffd6ff')
    grd.addColorStop(0.5, '#e056fd')
    grd.addColorStop(1, '#48dbfb')
    g.fillStyle = grd
    for (const dir of [-1, 1]) {
      g.beginPath()
      g.ellipse(110 + dir * 44, 82, 46, 36, dir * 0.45, 0, Math.PI * 2)
      g.ellipse(110 + dir * 34, 138, 34, 28, -dir * 0.35, 0, Math.PI * 2)
      g.fill()
    }
    g.fillStyle = '#fff6b0'
    g.beginPath()
    g.ellipse(110, 112, 8, 42, 0, 0, Math.PI * 2)
    g.fill()
  } else if (name === 'moon') {
    const grd = g.createLinearGradient(50, 30, 170, 190)
    grd.addColorStop(0, '#fff3b0')
    grd.addColorStop(0.6, '#ff9ebb')
    grd.addColorStop(1, '#a06cd5')
    g.fillStyle = grd
    g.beginPath()
    g.arc(110, 110, 80, 0, Math.PI * 2)
    g.fill()
    g.globalCompositeOperation = 'destination-out'
    g.beginPath()
    g.arc(142, 92, 66, 0, Math.PI * 2)
    g.fill()
    g.globalCompositeOperation = 'source-over'
  } else {
    // Glowing star/bloom
    const grd = g.createRadialGradient(110, 110, 10, 110, 110, 92)
    grd.addColorStop(0, '#fff9d6')
    grd.addColorStop(0.5, '#ff7aa2')
    grd.addColorStop(1, '#7b2cbf')
    g.fillStyle = grd
    g.beginPath()
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2
      const r = i % 2 === 0 ? 86 : 38
      const x = 110 + Math.cos(a) * r
      const y = 110 + Math.sin(a) * r
      if (i === 0) g.moveTo(x, y)
      else g.lineTo(x, y)
    }
    g.closePath()
    g.fill()
  }

  return c.toDataURL('image/png')
}
