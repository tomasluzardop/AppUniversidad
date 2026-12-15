import { supabase } from './supabase'

/** Fotos del cuaderno: se achican antes de subir para que carguen rápido */
const MAX_SIDE = 1800

function loadImage(file: Blob) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('No se pudo leer la imagen.'))
    img.src = url
  })
}

/** Achica y comprime la foto (JPEG). Los GIF se dejan como están. */
export async function compressImage(file: File): Promise<Blob> {
  if (file.type === 'image/gif') return file
  const img = await loadImage(file)
  const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
  const w = Math.round(img.naturalWidth * scale)
  const h = Math.round(img.naturalHeight * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(img, 0, 0, w, h)
  URL.revokeObjectURL(img.src)
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo comprimir la imagen.'))), 'image/jpeg', 0.84))
}

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(new Error('No se pudo leer la imagen.'))
    r.readAsDataURL(b)
  })

/**
 * Sube una foto del cuaderno. Devuelve:
 * - `path`: dónde quedó guardada (con cuenta), o
 * - `src`: la imagen misma (modo demo)
 */
export async function uploadNoteImage(file: File, pageId: string): Promise<{ path: string | null; src: string | null }> {
  if (!file.type.startsWith('image/')) throw new Error('Ese archivo no es una imagen.')
  const blob = await compressImage(file)
  if (!supabase) return { path: null, src: await blobToDataUrl(blob) }
  const { data } = await supabase.auth.getSession()
  const uid = data.session?.user.id
  if (!uid) throw new Error('Inicia sesión para subir fotos.')
  const ext = blob.type === 'image/gif' ? 'gif' : 'jpg'
  const path = `${uid}/${pageId}/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from('cuaderno').upload(path, blob, { contentType: blob.type, cacheControl: '31536000' })
  if (error) {
    if (/bucket not found/i.test(error.message)) throw new Error('Falta activar las fotos en la base de datos (corre el SQL 0008_fotos_cuaderno).')
    throw new Error(navigator.onLine ? `No se pudo subir la foto: ${error.message}` : 'Sin internet: la foto se puede subir cuando vuelva la conexión.')
  }
  return { path, src: null }
}

/* Las fotos son privadas: se piden con un enlace temporal (se guarda un rato) */
const cache = new Map<string, { url: string; until: number }>()

export async function noteImageUrl(path: string): Promise<string> {
  const hit = cache.get(path)
  if (hit && hit.until > Date.now()) return hit.url
  if (!supabase) throw new Error('Sin conexión a la base de datos.')
  const { data, error } = await supabase.storage.from('cuaderno').createSignedUrl(path, 60 * 60 * 24)
  if (error || !data) throw new Error(error?.message ?? 'No se pudo cargar la foto.')
  cache.set(path, { url: data.signedUrl, until: Date.now() + 60 * 60 * 23 * 1000 })
  return data.signedUrl
}
