import { nowMinutes, todayWeekday, toMinutes, WEEKDAYS, WEEKDAYS_SHORT } from './time'
import type { ClassSession } from './types'

/** Horas de inicio frecuentes (las de Los Andes; sirven de atajo para cualquiera) */
export const START_PRESETS = ['06:30', '08:00', '09:30', '11:00', '12:30', '14:00', '15:30', '17:00', '18:30']
/** Duraciones frecuentes, en minutos */
export const DURATION_PRESETS = [80, 170]

/** minutos → "HH:MM" */
export function fromMinutes(m: number) {
  const c = Math.max(0, Math.min(23 * 60 + 59, m))
  return `${String(Math.floor(c / 60)).padStart(2, '0')}:${String(c % 60).padStart(2, '0')}`
}

export function addMinutes(t: string, m: number) {
  return fromMinutes(toMinutes(t) + m)
}

/** 80 → "1 h 20", 60 → "1 h", 45 → "45 min" */
export function formatDuration(m: number) {
  const h = Math.floor(m / 60)
  const r = m % 60
  if (!h) return `${r} min`
  return r ? `${h} h ${String(r).padStart(2, '0')}` : `${h} h`
}

/** [1, 3] → "Lun · Mié" */
export function formatDays(days: number[], long = false) {
  const names = long ? WEEKDAYS : WEEKDAYS_SHORT
  return [...days].sort((a, b) => a - b).map((d) => names[d - 1]).join(long ? ', ' : ' · ')
}

/** Agrupa las clases que comparten hora (p. ej. lunes y miércoles 8:00–9:20) */
export function groupByTime(sessions: Pick<ClassSession, 'weekday' | 'start_time' | 'end_time'>[]) {
  const map = new Map<string, { days: number[]; start: string; end: string }>()
  for (const s of sessions) {
    const start = s.start_time.slice(0, 5)
    const end = s.end_time.slice(0, 5)
    const k = `${start}|${end}`
    const g = map.get(k) ?? { days: [], start, end }
    if (!g.days.includes(s.weekday)) g.days.push(s.weekday)
    map.set(k, g)
  }
  return [...map.values()]
    .map((g) => ({ ...g, days: g.days.sort((a, b) => a - b) }))
    .sort((a, b) => a.days[0] - b.days[0] || toMinutes(a.start) - toMinutes(b.start))
}

/** Minutos de clase a la semana */
export function weeklyMinutes(sessions: Pick<ClassSession, 'start_time' | 'end_time'>[]) {
  return sessions.reduce((n, s) => n + toMinutes(s.end_time) - toMinutes(s.start_time), 0)
}

/** Próxima clase (o la que está en curso) a partir de `now` */
export function nextSession<T extends Pick<ClassSession, 'weekday' | 'start_time' | 'end_time'>>(sessions: T[], now: Date) {
  const today = todayWeekday(now)
  const mins = nowMinutes(now)
  for (let offset = 0; offset < 8; offset++) {
    const wd = ((today - 1 + offset) % 7) + 1
    const day = sessions
      .filter((s) => s.weekday === wd && (offset > 0 || toMinutes(s.end_time) > mins))
      .sort((a, b) => toMinutes(a.start_time) - toMinutes(b.start_time))
    if (day.length) {
      const s = day[0]
      const live = offset === 0 && toMinutes(s.start_time) <= mins
      return { session: s, offset, live }
    }
  }
  return null
}

export function dayLabel(offset: number, weekday: number) {
  if (offset === 0) return 'Hoy'
  if (offset === 1) return 'Mañana'
  return WEEKDAYS[weekday - 1]
}

/** "en 25 min", "en 2 h 10" */
export function inTime(m: number) {
  return m <= 0 ? 'ahora' : `en ${formatDuration(m)}`
}
