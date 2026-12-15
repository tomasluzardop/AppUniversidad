import { todayWeekday, WEEKDAYS, WEEKDAYS_SHORT } from './time'

/* Fechas como texto "YYYY-MM-DD", siempre en la hora local del estudiante */

export const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

const pad = (n: number) => String(n).padStart(2, '0')

/** Date → "2026-12-14" */
export function isoDate(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** "2026-12-14" → Date (medianoche local) */
export function parseIso(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(iso: string, n: number) {
  const d = parseIso(iso)
  d.setDate(d.getDate() + n)
  return isoDate(d)
}

/** Días entre dos fechas (b − a) */
export function daysBetween(a: string, b: string) {
  return Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / 86_400_000)
}

/** 1 = lunes … 7 = domingo */
export function weekdayOf(iso: string) {
  return todayWeekday(parseIso(iso))
}

/** Lunes de la semana de esa fecha */
export function weekStart(iso: string) {
  return addDays(iso, 1 - weekdayOf(iso))
}

/** "Mié 16 dic" */
export function shortDate(iso: string) {
  const d = parseIso(iso)
  return `${WEEKDAYS_SHORT[weekdayOf(iso) - 1]} ${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`
}

/** "Miércoles 16 de diciembre" */
export function longDate(iso: string) {
  const d = parseIso(iso)
  return `${WEEKDAYS[weekdayOf(iso) - 1]} ${d.getDate()} de ${MONTHS[d.getMonth()]}`
}

/** Hoy, Mañana, Ayer, "Jueves", o "Jue 24 dic" si está lejos */
export function relativeDay(iso: string, today: string) {
  const n = daysBetween(today, iso)
  if (n === 0) return 'Hoy'
  if (n === 1) return 'Mañana'
  if (n === -1) return 'Ayer'
  if (n > 1 && n < 7) return WEEKDAYS[weekdayOf(iso) - 1]
  return shortDate(iso)
}

/** "14 – 20 dic" o "28 dic – 3 ene" */
export function weekRange(monday: string) {
  const a = parseIso(monday)
  const b = parseIso(addDays(monday, 6))
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()} – ${b.getDate()} ${MONTHS_SHORT[b.getMonth()]}`
    : `${a.getDate()} ${MONTHS_SHORT[a.getMonth()]} – ${b.getDate()} ${MONTHS_SHORT[b.getMonth()]}`
}

/** Hace cuánto pasó algo: "Ahora", "Hace 5 min", "Hace 2 h", "Ayer", "Mié 16 dic" */
export function ago(timestamp: string, now = new Date()) {
  const d = new Date(timestamp)
  const mins = Math.floor((now.getTime() - d.getTime()) / 60000)
  if (mins < 1) return 'Ahora'
  if (mins < 60) return `Hace ${mins} min`
  const days = daysBetween(isoDate(d), isoDate(now))
  if (days === 0) return `Hace ${Math.floor(mins / 60)} h`
  if (days === 1) return 'Ayer'
  return shortDate(isoDate(d))
}

/** "Diciembre 2026" (sin año si es el año actual) */
export function monthLabel(timestamp: string, now = new Date()) {
  const d = new Date(timestamp)
  const m = MONTHS[d.getMonth()]
  const label = m[0].toUpperCase() + m.slice(1)
  return d.getFullYear() === now.getFullYear() ? label : `${label} ${d.getFullYear()}`
}
