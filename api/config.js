import { list, put, del } from '@vercel/blob'

const BLOB_NAME = 'her-garden-config.json'

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')

  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return res.status(200).json({ config: null, localOnly: true })
  }

  try {
    if (req.method === 'GET') {
      const { blobs } = await list({ prefix: BLOB_NAME, limit: 1 })
      if (!blobs || blobs.length === 0) {
        return res.status(200).json({ config: null })
      }
      const r = await fetch(`${blobs[0].url}?t=${Date.now()}`, { cache: 'no-store' })
      if (!r.ok) return res.status(200).json({ config: null })
      const config = await r.json()
      return res.status(200).json({ config })
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
      const payload = {
        text: (body?.text || '').trim(),
        images: Array.isArray(body?.images) ? body.images.filter(Boolean) : [],
        density: Number(body?.density) || 36000,
        updatedAt: Date.now(),
      }
      await put(BLOB_NAME, JSON.stringify(payload), {
        access: 'public',
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: 'application/json',
      })
      return res.status(200).json({ ok: true, config: payload })
    }

    if (req.method === 'DELETE') {
      const { blobs } = await list({ prefix: BLOB_NAME, limit: 5 })
      if (blobs?.length) {
        await del(blobs.map((b) => b.url))
      }
      return res.status(200).json({ ok: true })
    }

    return res.status(405).json({ error: 'Method not allowed' })
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Storage error' })
  }
}
