import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { db } from './db'
import type { Semester } from './types'

interface SemesterState {
  semesters: Semester[]
  loading: boolean
  error: string | null
  /** El semestre marcado como actual */
  current: Semester | null
  /** El semestre que se está mostrando (el actual, o uno archivado que el usuario abrió) */
  active: Semester | null
  viewArchived: (id: string | null) => void
  refresh: () => Promise<void>
  create: (input: { name: string; start_date: string | null; end_date: string | null }, makeCurrent: boolean) => Promise<Semester>
  rename: (id: string, input: { name: string; start_date: string | null; end_date: string | null }) => Promise<void>
  setCurrent: (id: string) => Promise<void>
  archive: (id: string) => Promise<void>
  remove: (id: string) => Promise<void>
}

const Ctx = createContext<SemesterState | null>(null)

function sortSemesters(list: Semester[]) {
  return [...list].sort((a, b) => {
    if (a.is_current !== b.is_current) return a.is_current ? -1 : 1
    const da = a.start_date ?? a.created_at
    const db_ = b.start_date ?? b.created_at
    return db_.localeCompare(da)
  })
}

export function SemesterProvider({ children }: { children: ReactNode }) {
  const [semesters, setSemesters] = useState<Semester[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [viewingId, setViewingId] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      setError(null)
      setSemesters(sortSemesters(await db.list('semesters')))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const current = semesters.find((s) => s.is_current) ?? null
  const viewing = viewingId ? semesters.find((s) => s.id === viewingId) ?? null : null
  const active = viewing ?? current

  /** Quita la marca de "actual" del semestre que la tenga (la BD solo permite uno) */
  const clearCurrent = async (exceptId?: string) => {
    for (const s of semesters.filter((s) => s.is_current && s.id !== exceptId)) {
      await db.update('semesters', s.id, { is_current: false, archived_at: s.archived_at ?? new Date().toISOString() })
    }
  }

  const value = useMemo<SemesterState>(
    () => ({
      semesters,
      loading,
      error,
      current,
      active,
      viewArchived: setViewingId,
      refresh,
      async create(input, makeCurrent) {
        if (makeCurrent) await clearCurrent()
        const s = await db.insert('semesters', { ...input, is_current: makeCurrent, archived_at: null })
        setViewingId(null)
        await refresh()
        return s
      },
      async rename(id, input) {
        await db.update('semesters', id, input)
        await refresh()
      },
      async setCurrent(id) {
        await clearCurrent(id)
        await db.update('semesters', id, { is_current: true, archived_at: null })
        setViewingId(null)
        await refresh()
      },
      async archive(id) {
        await db.update('semesters', id, { is_current: false, archived_at: new Date().toISOString() })
        if (viewingId === id) setViewingId(null)
        await refresh()
      },
      async remove(id) {
        await db.remove('semesters', id)
        if (viewingId === id) setViewingId(null)
        await refresh()
      },
    }),
    [semesters, loading, error, current, active, viewingId, refresh],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useSemesters() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useSemesters debe usarse dentro de <SemesterProvider>')
  return ctx
}
