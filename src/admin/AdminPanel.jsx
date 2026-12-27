import { useEffect, useRef, useState } from 'react'
import {
  clearCustomConfig,
  fileToDataUrl,
  getCustomConfig,
  makePresetDataUrl,
  saveCustomConfig,
  urlToDataUrl,
} from '../garden/customConfig'

const PRESETS = [
  { id: 'heart', label: 'Heart' },
  { id: 'butterfly', label: 'Butterfly' },
  { id: 'moon', label: 'Moon' },
  { id: 'star', label: 'Bloom Star' },
]

export default function AdminPanel() {
  const existing = getCustomConfig()
  const [text, setText] = useState(existing?.text || '')
  const [imageDataUrl, setImageDataUrl] = useState(existing?.imageDataUrl || '')
  const [density, setDensity] = useState(existing?.density && existing.density >= 24000 ? existing.density : 42000)
  const [uploadTab, setUploadTab] = useState('file') // 'file' | 'url' | 'paste' | 'preset'
  const [imageUrl, setImageUrl] = useState('')
  const [dragging, setDragging] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const fileRef = useRef(null)

  const handleFile = async (file) => {
    if (!file) return
    setError('')
    setStatus('Processing image...')
    try {
      const dataUrl = await fileToDataUrl(file)
      setImageDataUrl(dataUrl)
      setStatus(`Loaded "${file.name}"`)
    } catch (e) {
      setStatus('')
      setError(e.message || 'Could not load file')
    }
  }

  // Global Ctrl+V paste support inside Admin Panel
  useEffect(() => {
    const onPaste = (e) => {
      const items = e.clipboardData?.items
      if (!items) return
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile()
          if (file) {
            e.preventDefault()
            handleFile(file)
            return
          }
        }
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [])

  const handleLoadUrl = async () => {
    if (!imageUrl.trim()) return
    setError('')
    setStatus('Fetching image URL...')
    try {
      const dataUrl = await urlToDataUrl(imageUrl.trim())
      setImageDataUrl(dataUrl)
      setStatus('Loaded image from URL')
    } catch (e) {
      setStatus('')
      setError(e.message)
    }
  }

  const handleClipboardButton = async () => {
    setError('')
    try {
      if (!navigator.clipboard?.read) {
        setError('Use Ctrl+V on your keyboard to paste an image.')
        return
      }
      const items = await navigator.clipboard.read()
      for (const item of items) {
        const imgType = item.types.find((t) => t.startsWith('image/'))
        if (imgType) {
          const blob = await item.getType(imgType)
          await handleFile(new File([blob], 'pasted-image.png', { type: imgType }))
          return
        }
      }
      setError('No image found in clipboard. Copy an image first or use Ctrl+V.')
    } catch {
      setError('Clipboard access blocked—press Ctrl+V anywhere on this page to paste.')
    }
  }

  const handleSave = (openMain = true) => {
    setError('')
    if (!text.trim() && !imageDataUrl) {
      setError('Please enter text or upload/choose an image before saving.')
      return
    }
    saveCustomConfig({ text, imageDataUrl, density })
    setStatus('Saved! Redirecting to main page...')
    if (openMain) {
      window.location.href = '/'
    }
  }

  const handleReset = () => {
    clearCustomConfig()
    setText('')
    setImageDataUrl('')
    setImageUrl('')
    setDensity(4500)
    setError('')
    setStatus('Reset to original Bloom Valley.')
  }

  return (
    <div style={S.page}>
      <div style={S.card}>
        <div style={S.header}>
          <div>
            <h1 style={S.title}>Her Garden — Admin Panel</h1>
            <p style={S.sub}>
              Jo bhi image aur text aap yahan save karenge, main page par woh{' '}
              <strong style={{ color: '#ff9ebb' }}>sirf 3D flowers se design</strong> hokar dikhega (raw image nahi).
            </p>
          </div>
          <a href="/" style={S.backBtn}>← Main Page</a>
        </div>

        {/* 1. Custom Text */}
        <section style={S.section}>
          <label style={S.label} htmlFor="floral-text">1. Floral Text (flowers se likha jayega)</label>
          <textarea
            id="floral-text"
            rows={2}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="e.g. for you&#10;always yours"
            style={S.textarea}
          />
        </section>

        {/* 2. Multiple Image Upload Options */}
        <section style={S.section}>
          <div style={S.label}>2. Image Upload Options (flowers se design hogi)</div>
          <div style={S.tabs}>
            {[
              ['file', 'Upload / Drag & Drop'],
              ['url', 'Image URL'],
              ['paste', 'Paste (Ctrl+V)'],
              ['preset', 'Quick Presets'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setUploadTab(id)}
                style={{ ...S.tab, ...(uploadTab === id ? S.tabActive : {}) }}
              >
                {label}
              </button>
            ))}
          </div>

          {uploadTab === 'file' && (
            <div
              onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragging(false)
                handleFile(e.dataTransfer.files?.[0])
              }}
              onClick={() => fileRef.current?.click()}
              style={{ ...S.dropzone, ...(dragging ? S.dropzoneActive : {}) }}
            >
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => handleFile(e.target.files?.[0])}
              />
              <div style={{ fontSize: 15, fontWeight: 600, color: '#fff' }}>
                Click to choose an image or drag &amp; drop here
              </div>
              <div style={{ fontSize: 12, color: '#9aa0b8', marginTop: 4 }}>
                PNG, JPG, WEBP, SVG supported
              </div>
            </div>
          )}

          {uploadTab === 'url' && (
            <div style={S.row}>
              <input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://example.com/photo.png"
                style={S.input}
              />
              <button type="button" onClick={handleLoadUrl} style={S.secondaryBtn}>
                Load URL
              </button>
            </div>
          )}

          {uploadTab === 'paste' && (
            <div style={S.pasteBox}>
              <p style={{ margin: '0 0 10px', fontSize: 13, color: '#c4c9dc' }}>
                Kisi bhi image ko copy karein aur keyboard par <strong>Ctrl+V</strong> dabayein, ya neeche button click karein:
              </p>
              <button type="button" onClick={handleClipboardButton} style={S.secondaryBtn}>
                Paste Image from Clipboard
              </button>
            </div>
          )}

          {uploadTab === 'preset' && (
            <div style={S.presetGrid}>
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setImageDataUrl(makePresetDataUrl(p.id))
                    setError('')
                    setStatus(`Selected "${p.label}" preset`)
                  }}
                  style={S.presetBtn}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}

          {imageDataUrl && (
            <div style={S.previewRow}>
              <img src={imageDataUrl} alt="Uploaded source preview" style={S.thumb} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#e6e8f2' }}>
                  Source image ready
                </div>
                <div style={{ fontSize: 12, color: '#8f96b0', marginTop: 2 }}>
                  Main page par yeh image seedhe nahi, balki flowers ke mosaic se banegi.
                </div>
              </div>
              <button
                type="button"
                onClick={() => { setImageDataUrl(''); setStatus('Image cleared') }}
                style={S.clearBtn}
              >
                Clear Image
              </button>
            </div>
          )}
        </section>

        {/* 3. Flower Density */}
        <section style={S.section}>
          <div style={S.rowBetween}>
            <label style={S.label} htmlFor="density-range">3. Flower Density</label>
            <span style={{ fontSize: 13, color: '#ff9ebb', fontWeight: 600 }}>{density} flowers</span>
          </div>
          <input
            id="density-range"
            type="range"
            min={24000}
            max={60000}
            step={3000}
            value={density}
            onChange={(e) => setDensity(Number(e.target.value))}
            style={{ width: '100%', accentColor: '#ff6fa3' }}
          />
        </section>

        {error && <div style={S.error}>{error}</div>}
        {status && !error && <div style={S.status}>{status}</div>}

        <div style={S.actions}>
          <button type="button" onClick={() => handleSave(true)} style={S.saveBtn}>
            Save &amp; View on Main Page
          </button>
          <button type="button" onClick={handleReset} style={S.resetBtn}>
            Reset to Original Valley
          </button>
        </div>
      </div>
    </div>
  )
}

const S = {
  page: {
    minHeight: '100vh',
    background: 'radial-gradient(circle at top, #17122b 0%, #050711 70%)',
    color: '#eef0f8',
    fontFamily: 'Manrope, system-ui, sans-serif',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '28px 16px',
    boxSizing: 'border-box',
  },
  card: {
    width: '100%',
    maxWidth: 680,
    background: 'rgba(14, 16, 28, 0.88)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    borderRadius: 18,
    padding: 28,
    boxShadow: '0 24px 64px rgba(0, 0, 0, 0.55)',
    backdropFilter: 'blur(16px)',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 16,
    marginBottom: 22,
  },
  title: { margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' },
  sub: { margin: '6px 0 0', fontSize: 13, color: '#9aa0b8', lineHeight: 1.5 },
  backBtn: {
    padding: '8px 14px',
    borderRadius: 999,
    border: '1px solid rgba(255,255,255,0.16)',
    color: '#fff',
    textDecoration: 'none',
    fontSize: 13,
    fontWeight: 600,
    whiteSpace: 'nowrap',
  },
  section: { marginBottom: 20 },
  label: { display: 'block', fontSize: 13, fontWeight: 600, color: '#d4d8eb', marginBottom: 8 },
  textarea: {
    width: '100%',
    boxSizing: 'border-box',
    background: 'rgba(255,255,255,0.04)',
    border: '1px solid rgba(255,255,255,0.14)',
    borderRadius: 10,
    color: '#fff',
    padding: '10px 12px',
    fontSize: 15,
    fontFamily: 'inherit',
    resize: 'vertical',
  },
  tabs: { display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  tab: {
    padding: '7px 12px',
    borderRadius: 8,
    border: '1px solid rgba(255,255,255,0.12)',
    background: 'rgba(255,255,255,0.04)',
    color: '#b4bacf',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
  },
  tabActive: {
    background: 'rgba(255, 111, 163, 0.18)',
    border: '1px solid #ff6fa3',
    color: '#fff',
  },
  dropzone: {
    border: '1.5px dashed rgba(255,255,255,0.22)',
    borderRadius: 12,
    padding: '26px 16px',
    textAlign: 'center',
    cursor: 'pointer',
    background: 'rgba(255,255,255,0.02)',
  },
  dropzoneActive: {
    borderColor: '#ff6fa3',
    background: 'rgba(255, 111, 163, 0.08)',
  },
  row: { display: 'flex', gap: 10 },
  rowBetween: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  input: {
    flex: 1,
    background: 'rgba(255,255,255,0.04)',
    border: '1px solid rgba(255,255,255,0.14)',
    borderRadius: 10,
    color: '#fff',
    padding: '10px 12px',
    fontSize: 14,
  },
  secondaryBtn: {
    padding: '10px 16px',
    borderRadius: 10,
    border: '1px solid rgba(255,255,255,0.18)',
    background: 'rgba(255,255,255,0.08)',
    color: '#fff',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
  },
  pasteBox: {
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: 12,
    padding: 16,
    background: 'rgba(255,255,255,0.03)',
  },
  presetGrid: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 },
  presetBtn: {
    padding: '10px 8px',
    borderRadius: 10,
    border: '1px solid rgba(255,255,255,0.14)',
    background: 'rgba(255,255,255,0.05)',
    color: '#fff',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
  },
  previewRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
    padding: 10,
    borderRadius: 10,
    background: 'rgba(255,255,255,0.04)',
    border: '1px solid rgba(255,255,255,0.08)',
  },
  thumb: {
    width: 52,
    height: 52,
    objectFit: 'contain',
    borderRadius: 8,
    background: '#050711',
    border: '1px solid rgba(255,255,255,0.1)',
  },
  clearBtn: {
    padding: '7px 11px',
    borderRadius: 8,
    border: '1px solid rgba(255,100,120,0.35)',
    background: 'rgba(255,100,120,0.12)',
    color: '#ff9eb0',
    fontSize: 12,
    fontWeight: 600,
    cursor: 'pointer',
  },
  error: {
    padding: '10px 12px',
    borderRadius: 10,
    background: 'rgba(255, 80, 100, 0.14)',
    border: '1px solid rgba(255, 80, 100, 0.35)',
    color: '#ffb0bc',
    fontSize: 13,
    marginBottom: 14,
  },
  status: {
    padding: '10px 12px',
    borderRadius: 10,
    background: 'rgba(125, 255, 161, 0.1)',
    border: '1px solid rgba(125, 255, 161, 0.3)',
    color: '#9effb9',
    fontSize: 13,
    marginBottom: 14,
  },
  actions: { display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 8 },
  saveBtn: {
    flex: 1,
    minWidth: 200,
    padding: '12px 18px',
    borderRadius: 10,
    border: 'none',
    background: 'linear-gradient(135deg, #ff5ca8, #ff8a5b)',
    color: '#fff',
    fontSize: 14,
    fontWeight: 700,
    cursor: 'pointer',
  },
  resetBtn: {
    padding: '12px 16px',
    borderRadius: 10,
    border: '1px solid rgba(255,255,255,0.15)',
    background: 'transparent',
    color: '#b4bacf',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
  },
}
