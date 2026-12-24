import { decompress } from 'fzstd'

/** A file on disk, or anything that can hand over a slice of itself. */
export type Source = { size: number; slice(from: number, to?: number): Blob | Promise<Blob> }
export type Entry = { at: number; size: number; method: number; crc: number }

export async function bytes(src: Source, from: number, to?: number): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await (await src.slice(from, to)).arrayBuffer())
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0 })
/** The zip's own checksum: proves a picture was read whole and undamaged. */
function crc32(u8: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/** The zip's list of files, without unpacking anything. Handles files over 4 GB (zip64). */
export async function listZip(src: Source): Promise<Map<string, Entry>> {
  const tail = new DataView((await bytes(src, Math.max(0, src.size - 66000), src.size)).buffer)
  let e = tail.byteLength - 22
  while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--
  if (e < 0) throw new Error('not_a_deck')
  let count = tail.getUint16(e + 10, true), size = tail.getUint32(e + 12, true), at = tail.getUint32(e + 16, true)
  if (e >= 20 && tail.getUint32(e - 20, true) === 0x07064b50) {
    const z = Number(tail.getBigUint64(e - 12, true))
    const v = new DataView((await bytes(src, z, z + 56)).buffer)
    count = Number(v.getBigUint64(32, true)); size = Number(v.getBigUint64(40, true)); at = Number(v.getBigUint64(48, true))
  }
  const raw = await bytes(src, at, at + size), d = new DataView(raw.buffer), text = new TextDecoder()
  const files = new Map<string, Entry>()
  for (let p = 0, i = 0; i < count; i++) {
    const n = d.getUint16(p + 28, true), x = d.getUint16(p + 30, true), c = d.getUint16(p + 32, true)
    const f = { method: d.getUint16(p + 10, true), crc: d.getUint32(p + 16, true), size: d.getUint32(p + 20, true), at: d.getUint32(p + 42, true) }
    for (let q = p + 46 + n; q < p + 46 + n + x; q += 4 + d.getUint16(q + 2, true)) {
      if (d.getUint16(q, true) !== 1) continue // 1 = the zip64 sizes
      let r = q + 4
      if (d.getUint32(p + 24, true) === 0xffffffff) r += 8
      if (f.size === 0xffffffff) { f.size = Number(d.getBigUint64(r, true)); r += 8 }
      if (f.at === 0xffffffff) f.at = Number(d.getBigUint64(r, true))
    }
    files.set(text.decode(raw.subarray(p + 46, p + 46 + n)), f)
    p += 46 + n + x + c
  }
  return files
}

/** One file out of the zip, fully unpacked (newer decks also compress each file with zstd). */
export async function readEntry(src: Source, f: Entry): Promise<Uint8Array<ArrayBuffer>> {
  const h = new DataView((await bytes(src, f.at, f.at + 30)).buffer)
  if (h.byteLength < 30 || h.getUint32(0, true) !== 0x04034b50) throw new Error('damaged_file')
  const from = f.at + 30 + h.getUint16(26, true) + h.getUint16(28, true)
  let u8 = await bytes(src, from, from + f.size)
  if (u8.length !== f.size) throw new Error('damaged_file')
  if (f.method === 8) u8 = new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())
  if (crc32(u8) !== f.crc) throw new Error('damaged_file')
  return u8[0] === 0x28 && u8[1] === 0xb5 && u8[2] === 0x2f && u8[3] === 0xfd ? decompress(u8) as Uint8Array<ArrayBuffer> : u8
}
