import { useCallback, useEffect, useState } from 'react'
import { db } from './db'
import { supabase } from './supabase'
import type { Page } from './types'

/** Página sin su contenido (para listas: carga rápido) */
export type PageMeta = Omit<Page, 'content' | 'text'>

const META = 'id, user_id, subject_id, kind, title, preview, pinned, created_at, updated_at'

export function friendlyPagesError(message: string) {
  return /pages/.test(message) && /(does not exist|schema cache|PGRST205)/i.test(message)
    ? 'Falta activar el cuaderno en la base de datos (corre el SQL 0007_cuaderno).'
    : message
}

const strip = ({ content: _c, text: _t, ...meta }: Page): PageMeta => meta

async function listMeta(): Promise<PageMeta[]> {
  if (!supabase) return (await db.list('pages')).map(strip)
  const { data, error } = await supabase.from('pages').select(META)
  if (error) throw new Error(friendlyPagesError(error.message))
  return data as PageMeta[]
}

export const byRecent = (a: PageMeta, b: PageMeta) => b.updated_at.localeCompare(a.updated_at)

/** Todas las páginas (sin contenido) de las materias dadas */
export function usePages(subjectIds: string[]) {
  const key = [...subjectIds].sort().join(',')
  const [pages, setPages] = useState<PageMeta[]>([])
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    const ids = new Set(key ? key.split(',') : [])
    try {
      setError(null)
      setPages((await listMeta()).filter((p) => ids.has(p.subject_id)).sort(byRecent))
    } catch (e) {
      setError(friendlyPagesError((e as Error).message))
    } finally {
      setLoadedKey(key)
    }
  }, [key])

  useEffect(() => {
    reload()
  }, [reload])

  return { pages, setPages, loading: loadedKey !== key, error, reload }
}

export async function createPage(subjectId: string) {
  const now = new Date().toISOString()
  return db
    .insert('pages', { subject_id: subjectId, kind: 'texto', title: '', content: null, text: '', preview: '', pinned: false, updated_at: now })
    .catch((e) => {
      throw new Error(friendlyPagesError((e as Error).message))
    })
}

export async function getPage(id: string): Promise<Page | null> {
  const rows = await db.list('pages', { id }).catch((e) => {
    throw new Error(friendlyPagesError((e as Error).message))
  })
  return rows[0] ?? null
}

export async function setPinned(id: string, pinned: boolean) {
  await db.update('pages', id, { pinned })
}

export async function deletePage(id: string) {
  clearDraft(id)
  await db.remove('pages', id)
}

/** Busca en el título y el texto de todas tus páginas */
export async function searchPages(q: string, subjectIds: string[]): Promise<(PageMeta & { snippet: string })[]> {
  const term = q.trim()
  if (!term) return []
  const ids = new Set(subjectIds)
  let rows: Pick<Page, keyof PageMeta | 'text'>[]
  if (!supabase) {
    const low = term.toLocaleLowerCase('es')
    rows = (await db.list('pages')).filter((p) => p.title.toLocaleLowerCase('es').includes(low) || p.text.toLocaleLowerCase('es').includes(low))
  } else {
    const safe = term.replace(/[,()%*\\]/g, ' ').trim()
    if (!safe) return []
    const { data, error } = await supabase
      .from('pages')
      .select(`${META}, text`)
      .or(`title.ilike.%${safe}%,text.ilike.%${safe}%`)
      .limit(40)
    if (error) throw new Error(friendlyPagesError(error.message))
    rows = data as typeof rows
  }
  return rows
    .filter((p) => ids.has(p.subject_id))
    .map(({ text, ...meta }) => ({ ...meta, snippet: snippet(text, term) }))
    .sort(byRecent)
}

function snippet(text: string, term: string) {
  const i = text.toLocaleLowerCase('es').indexOf(term.toLocaleLowerCase('es'))
  if (i < 0) return text.slice(0, 120)
  const start = Math.max(0, i - 40)
  return (start ? '…' : '') + text.slice(start, i + term.length + 80).replace(/\s+/g, ' ')
}

/* ─── Guardado sin internet ───────────────────────────────────
   Cada cambio se guarda primero en este dispositivo y luego se sube.
   Si no hay conexión, la copia local se sube en cuanto vuelva.      */

export interface PageDraft {
  title: string
  content: Record<string, unknown> | null
  text: string
  preview: string
  updated_at: string
}

const draftKey = (id: string) => `cuaderno:borrador:${id}`

export function readDraft(id: string): PageDraft | null {
  try {
    const raw = localStorage.getItem(draftKey(id))
    return raw ? (JSON.parse(raw) as PageDraft) : null
  } catch {
    return null
  }
}
export function writeDraft(id: string, d: PageDraft) {
  try {
    localStorage.setItem(draftKey(id), JSON.stringify(d))
  } catch {
    /* almacenamiento lleno: igual se intenta subir */
  }
}
export function clearDraft(id: string, ifUpdatedAt?: string) {
  if (ifUpdatedAt && readDraft(id)?.updated_at !== ifUpdatedAt) return
  localStorage.removeItem(draftKey(id))
}

/** Sube a la nube la copia local de una página */
export async function pushDraft(id: string, d: PageDraft) {
  await db.update('pages', id, d)
  clearDraft(id, d.updated_at)
}

/** Sube todas las copias pendientes (al volver la conexión o al abrir la app) */
export async function flushDrafts() {
  const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter((k): k is string => !!k?.startsWith('cuaderno:borrador:'))
  for (const k of keys) {
    const id = k.slice('cuaderno:borrador:'.length)
    const d = readDraft(id)
    if (d) await pushDraft(id, d).catch(() => {})
  }
}
