import { useCallback, useEffect, useState } from 'react'
import { addDays, daysBetween, isoDate, weekdayOf, weekStart } from './dates'
import { db } from './db'
import { nowMinutes, toMinutes } from './time'
import type { ClassSession, NewRow, Task, TaskKind } from './types'

export const KINDS: { value: TaskKind; label: string }[] = [
  { value: 'examen', label: 'Examen' },
  { value: 'quiz', label: 'Quiz' },
  { value: 'tarea', label: 'Tarea' },
]
export const kindLabel = (k: TaskKind) => KINDS.find((x) => x.value === k)?.label ?? 'Tarea'

/** Lo marcado como hecho se borra solo después de este tiempo */
const KEEP_DONE_MS = 24 * 60 * 60 * 1000

function friendly(message: string) {
  return /tasks/.test(message) && /(does not exist|schema cache|PGRST205)/i.test(message)
    ? 'Falta activar los pendientes en la base de datos (corre el SQL 0004_pendientes).'
    : message
}

/** Pendientes de las materias dadas, con cambios inmediatos en pantalla */
export function useTasks(subjectIds: string[]) {
  const key = [...subjectIds].sort().join(',')
  const [tasks, setTasks] = useState<Task[]>([])
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    const ids = new Set(key ? key.split(',') : [])
    try {
      setError(null)
      const all = (await db.list('tasks')).filter((t) => ids.has(t.subject_id))
      // Lo hecho hace más de un día se borra de verdad
      const cutoff = Date.now() - KEEP_DONE_MS
      const old = all.filter((t) => t.done_at && new Date(t.done_at).getTime() < cutoff)
      for (const t of old) db.remove('tasks', t.id).catch(() => {})
      setTasks(all.filter((t) => !old.includes(t)))
    } catch (e) {
      setError(friendly((e as Error).message))
    } finally {
      setLoadedKey(key)
    }
  }, [key])

  useEffect(() => {
    reload()
  }, [reload])

  const add = async (values: Omit<NewRow<'tasks'>, 'done_at'>) => {
    const t = await db.insert('tasks', { ...values, done_at: null }).catch((e) => {
      throw new Error(friendly((e as Error).message))
    })
    setTasks((list) => [...list, t])
    return t
  }

  const update = async (id: string, values: Partial<NewRow<'tasks'>>) => {
    const t = await db.update('tasks', id, values)
    setTasks((list) => list.map((x) => (x.id === id ? t : x)))
  }

  const remove = async (id: string) => {
    setTasks((list) => list.filter((x) => x.id !== id))
    await db.remove('tasks', id).catch((e) => {
      setError((e as Error).message)
      reload()
    })
  }

  /** Marcar / desmarcar como hecho (se ve al instante; si falla, se revierte) */
  const setDone = async (task: Task, done: boolean) => {
    const done_at = done ? new Date().toISOString() : null
    setTasks((list) => list.map((x) => (x.id === task.id ? { ...x, done_at } : x)))
    try {
      await db.update('tasks', task.id, { done_at })
    } catch (e) {
      setTasks((list) => list.map((x) => (x.id === task.id ? task : x)))
      setError((e as Error).message)
    }
  }

  return { tasks, loading: loadedKey !== key, error, reload, add, update, remove, setDone }
}

/* ─── Orden y grupos ─────────────────────────────────────── */

const KIND_ORDER: Record<TaskKind, number> = { examen: 0, quiz: 1, tarea: 2 }

/** Por fecha, luego hora (sin hora va al final del día), luego exámenes primero */
export function byDue(a: Task, b: Task) {
  return (
    a.due_date.localeCompare(b.due_date) ||
    (a.due_time ? toMinutes(a.due_time) : 1e4) - (b.due_time ? toMinutes(b.due_time) : 1e4) ||
    KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
    a.title.localeCompare(b.title, 'es')
  )
}

export type GroupKey = 'late' | 'today' | 'tomorrow' | 'week' | 'later'
export const GROUP_LABELS: Record<GroupKey, string> = {
  late: 'Atrasados',
  today: 'Hoy',
  tomorrow: 'Mañana',
  week: 'Esta semana',
  later: 'Más adelante',
}

export function groupOf(t: Pick<Task, 'due_date'>, today: string): GroupKey {
  const n = daysBetween(today, t.due_date)
  if (n < 0) return 'late'
  if (n === 0) return 'today'
  if (n === 1) return 'tomorrow'
  return t.due_date <= addDays(weekStart(today), 6) ? 'week' : 'later'
}

export function groupTasks(tasks: Task[], today: string) {
  const open = tasks.filter((t) => !t.done_at).sort(byDue)
  const order: GroupKey[] = ['late', 'today', 'tomorrow', 'week', 'later']
  const groups = order
    .map((key) => ({ key, label: GROUP_LABELS[key], items: open.filter((t) => groupOf(t, today) === key) }))
    .filter((g) => g.items.length)
  const done = tasks.filter((t) => t.done_at).sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? ''))
  return { groups, done }
}

/** "2 exámenes · 3 tareas" de lo que queda esta semana */
export function weekSummary(tasks: Task[], today: string) {
  const end = addDays(weekStart(today), 6)
  const open = tasks.filter((t) => !t.done_at && t.due_date >= today && t.due_date <= end)
  const parts = KINDS.map(({ value }) => {
    const n = open.filter((t) => t.kind === value).length
    if (!n) return null
    const word = value === 'examen' ? (n === 1 ? 'examen' : 'exámenes') : value === 'quiz' ? (n === 1 ? 'quiz' : 'quizzes') : n === 1 ? 'tarea' : 'tareas'
    return `${n} ${word}`
  }).filter(Boolean)
  return parts.join(' · ')
}

/* ─── Próximas clases de una materia (para escoger la fecha) ─── */

export interface UpcomingClass {
  date: string
  start: string
  end: string
}

export function upcomingClasses(sessions: ClassSession[], now: Date, count = 6): UpcomingClass[] {
  const today = isoDate(now)
  const mins = nowMinutes(now)
  const out: UpcomingClass[] = []
  for (let i = 0; i < 60 && out.length < count; i++) {
    const date = addDays(today, i)
    const wd = weekdayOf(date)
    const day = sessions
      .filter((s) => s.weekday === wd && (i > 0 || toMinutes(s.start_time) > mins))
      .sort((a, b) => toMinutes(a.start_time) - toMinutes(b.start_time))
    for (const s of day) {
      if (out.length < count) out.push({ date, start: s.start_time.slice(0, 5), end: s.end_time.slice(0, 5) })
    }
  }
  return out
}
