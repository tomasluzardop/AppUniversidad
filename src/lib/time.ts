export const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
export const WEEKDAYS_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

/** Día de hoy en formato 1 = lunes … 7 = domingo */
export function todayWeekday(d = new Date()) {
  return ((d.getDay() + 6) % 7) + 1
}

/** "07:30:00" → 450 minutos */
export function toMinutes(t: string) {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + (m || 0)
}

/* Horas en formato a. m. / p. m. (el que se usa en Colombia) */

/** "14:05:00" → "2:05" */
export function clock(t: string) {
  const [h, m] = t.split(':')
  return `${Number(h) % 12 || 12}:${m}`
}

/** "14:05" → "p. m." */
export function period(t: string) {
  return Number(t.split(':')[0]) < 12 ? 'a. m.' : 'p. m.'
}

/** "14:05:00" → "2:05 p. m." */
export function formatTime(t: string) {
  return `${clock(t)} ${period(t)}`
}

/** "2:00 – 3:20 p. m."; si cambia de a. m. a p. m.: "11:00 a. m. – 12:20 p. m." */
export function formatRange(start: string, end: string) {
  return period(start) === period(end) ? `${clock(start)} – ${formatTime(end)}` : `${formatTime(start)} – ${formatTime(end)}`
}

/** 14 → "2 p. m."; corto: "2 pm" (para columnas angostas) */
export function hourLabel(h: number, short = false) {
  const n = h % 12 || 12
  return short ? `${n} ${h < 12 ? 'am' : 'pm'}` : `${n} ${h < 12 ? 'a. m.' : 'p. m.'}`
}

export function nowMinutes(d = new Date()) {
  return d.getHours() * 60 + d.getMinutes()
}

/** "2026-08-01" → "1 ago 2026" */
export function formatDate(iso: string | null) {
  if (!iso) return ''
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function longToday(d = new Date()) {
  const s = d.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}
