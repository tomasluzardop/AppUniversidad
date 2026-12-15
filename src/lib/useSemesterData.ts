import { useCallback, useEffect, useState } from 'react'
import { db } from './db'
import type { ClassSession, Subject } from './types'

/** Materias y bloques de clase de un semestre */
export function useSemesterData(semesterId: string | null | undefined) {
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [sessions, setSessions] = useState<ClassSession[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  /** Semestre cuyos datos ya están cargados (evita mostrar "sin materias" mientras cambia) */
  const [loadedFor, setLoadedFor] = useState<string | null | undefined>(undefined)

  const reload = useCallback(async () => {
    if (!semesterId) {
      setSubjects([])
      setSessions([])
      setLoading(false)
      setLoadedFor(semesterId ?? null)
      return
    }
    try {
      setError(null)
      const subs = await db.list('subjects', { semester_id: semesterId })
      const ids = new Set(subs.map((s) => s.id))
      // RLS ya filtra por usuario; aquí filtramos por semestre
      const all = await db.list('class_sessions')
      setSubjects(subs.sort((a, b) => a.name.localeCompare(b.name, 'es')))
      setSessions(all.filter((c) => ids.has(c.subject_id)))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
      setLoadedFor(semesterId)
    }
  }, [semesterId])

  useEffect(() => {
    setLoading(true)
    reload()
  }, [reload])

  return { subjects, sessions, loading: loading || loadedFor !== (semesterId ?? null), error, reload }
}
