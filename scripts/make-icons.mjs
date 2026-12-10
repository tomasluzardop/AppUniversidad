// Genera los íconos PNG de la app (sin dependencias externas).
// Uso: node scripts/make-icons.mjs
import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const BG = [32, 72, 63] // #20483F verde profundo
const MINT = [85, 185, 155] // #55B99B
const GOLD = [232, 185, 103] // #E8B967

function crc32(buf) {
  let c, crc = 0xffffffff
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}

// Color de un punto en coordenadas normalizadas 0..1 (marca de Campus: arco + punto)
function inArch(u, v, x0, x1, bottom) {
  const cx = 0.5, cy = 0.5, r = (x1 - x0) / 2
  if (v >= cy) return u >= x0 && u <= x1 && v <= bottom
  return (u - cx) ** 2 + (v - cy) ** 2 <= r * r
}
function colorAt(u, v) {
  if ((u - 0.5) ** 2 + (v - 0.206) ** 2 <= 0.042 ** 2) return GOLD
  if (inArch(u, v, 0.3, 0.7, 0.76) && !inArch(u, v, 0.4, 0.6, 0.761)) return MINT
  return BG
}

function png(size, file) {
  const ss = 3 // supermuestreo para bordes suaves
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0
      for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
        const c = colorAt((x + (sx + 0.5) / ss) / size, (y + (sy + 0.5) / ss) / size)
        r += c[0]; g += c[1]; b += c[2]
      }
      const n = ss * ss
      const o = y * (size * 4 + 1) + 1 + x * 4
      raw[o] = Math.round(r / n)
      raw[o + 1] = Math.round(g / n)
      raw[o + 2] = Math.round(b / n)
      raw[o + 3] = 255
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0
  const out = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
  writeFileSync(file, out)
  console.log('✓', file)
}

png(180, 'public/apple-touch-icon.png')
png(192, 'public/pwa-192.png')
png(512, 'public/pwa-512.png')
