// Board photos: made small on this device before they are sent, and kept here once seen.
import { useEffect, useState } from 'react'
import { api } from './api'
import { idbGet, idbSet } from './db'

const MOST = 175_000 // characters; the server stores a photo as text and takes up to 180,000
const url = (data: string) => 'data:image/jpeg;base64,' + data

/** A JPEG that fits, as base64. Tries smaller sizes until it does. */
export async function shrink(file: File): Promise<string> {
  const src = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = src
    await img.decode()
    for (const [side, quality] of [[1400, .78], [1200, .72], [1000, .68], [800, .6], [600, .5]]) {
      const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight)), canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
      const c = canvas.getContext('2d')!
      c.fillStyle = '#fff' // see-through pictures would turn black
      c.fillRect(0, 0, canvas.width, canvas.height)
      c.drawImage(img, 0, 0, canvas.width, canvas.height)
      const data = canvas.toDataURL('image/jpeg', quality).split(',')[1]
      if (data.length <= MOST) return data
    }
    throw new Error('photo')
  } finally { URL.revokeObjectURL(src) }
}

export const keepPhoto = (id: string, data: string) => idbSet('kv', 'photo:' + id, data).catch(() => {})

/** The photo's address once it is here, '' until then, null if it can't be had now. */
export function usePhoto(id: string, token: string): string | null {
  const [src, setSrc] = useState<string | null>('')
  useEffect(() => {
    let gone = false
    const load = async () => {
      let data = await idbGet<string>('kv', 'photo:' + id).catch(() => undefined)
      if (!data) { data = (await api.photo(token, id)).data; keepPhoto(id, data) }
      if (!gone) setSrc(url(data))
    }
    const again = () => { load().catch(() => { if (!gone) setSrc(null) }) }
    again()
    window.addEventListener('online', again)
    return () => { gone = true; window.removeEventListener('online', again) }
  }, [id, token])
  return src
}
export { url as photoUrl }
