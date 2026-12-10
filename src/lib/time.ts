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

/** "07:30:00" → "7:30" */
export function formatTime(t: string) {
  const [h, m] = t.split(':')
  return `${Number(h)}:${m}`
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
