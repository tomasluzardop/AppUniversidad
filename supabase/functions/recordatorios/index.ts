// Campus · Recordatorios
// Función de Supabase (Edge Function) "Recordatorios" que envía las notificaciones.
//
// - Cada 5 minutos la llama la base de datos (pg_cron) con { action: "scan" }
//   y revisa a quién le toca un aviso: resumen del domingo, el día antes de un
//   pendiente, o "tu clase empieza en N min".
// - Desde la app, un estudiante puede pedir { action: "test" } para recibir
//   una notificación de prueba en sus dispositivos.
//
// Secretos que necesita (Supabase → Edge Functions → Secrets):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, RECORDATORIOS_SECRET
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los pone Supabase solo.

import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const SECRET = Deno.env.get('RECORDATORIOS_SECRET') ?? ''
const VAPID_PUBLIC = Deno.env.get('VAPID_PUBLIC_KEY') ?? ''
const VAPID_PRIVATE = Deno.env.get('VAPID_PRIVATE_KEY') ?? ''

webpush.setVapidDetails('https://campus-iota-ten.vercel.app', VAPID_PUBLIC, VAPID_PRIVATE)
const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } })

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

/* ─── Fechas y horas en la zona del estudiante ─────────────── */

const DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

function local(tz: string, d = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  )
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: (Number(parts.hour) % 24) * 60 + Number(parts.minute),
    weekday: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(parts.weekday) + 1,
  }
}
function addDays(iso: string, n: number) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}
function weekdayOf(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return ((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7) + 1
}
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
/** "14:05" → "2:05 p. m." */
function fmtTime(t: string) {
  const h = Number(t.slice(0, 2))
  return `${h % 12 || 12}:${t.slice(3, 5)} ${h < 12 ? 'a. m.' : 'p. m.'}`
}

/* ─── Envío ──────────────────────────────────────────────── */

interface Sub {
  id: string
  user_id: string
  endpoint: string
  p256dh: string
  auth: string
}
interface Payload {
  title: string
  body: string
  url?: string
  tag?: string
}

async function send(subs: Sub[], payload: Payload) {
  let sent = 0
  const errors: string[] = []
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 6 * 3600, urgency: 'high' })
      sent++
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode
      // El dispositivo ya no acepta notificaciones (se desinstaló, se revocó el permiso…)
      if (code === 404 || code === 410) await db.from('push_subscriptions').delete().eq('id', s.id)
      errors.push(`${code ?? ''} ${(e as Error).message}`.trim())
    }
  }
  return { sent, errors }
}

/** Marca el aviso como enviado. Devuelve false si ya se había enviado (así nunca se repite). */
async function claim(userId: string, key: string) {
  const { error } = await db.from('notification_log').insert({ user_id: userId, key })
  if (!error) return true
  if (error.code === '23505') return false
  throw new Error(error.message)
}

/* ─── Contenido de los avisos ─────────────────────────────── */

interface TaskRow {
  id: string
  user_id: string
  title: string
  kind: 'examen' | 'quiz' | 'tarea'
  due_date: string
  due_time: string | null
  subjects: { name: string } | null
}
const KIND_ORDER = { examen: 0, quiz: 1, tarea: 2 }
const byDue = (a: TaskRow, b: TaskRow) =>
  a.due_date.localeCompare(b.due_date) || KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || (a.due_time ?? '99').localeCompare(b.due_time ?? '99')

function countKinds(tasks: TaskRow[]) {
  const words = { examen: ['examen', 'exámenes'], quiz: ['quiz', 'quizzes'], tarea: ['tarea', 'tareas'] } as const
  return (['examen', 'quiz', 'tarea'] as const)
    .map((k) => {
      const n = tasks.filter((t) => t.kind === k).length
      return n ? `${n} ${words[k][n === 1 ? 0 : 1]}` : null
    })
    .filter(Boolean)
    .join(' · ')
}

function weeklyMessage(tasks: TaskRow[]): Payload {
  if (!tasks.length) return { title: 'Tu semana', body: 'No tienes pendientes anotados para esta semana.', url: '/pendientes', tag: 'semana' }
  const lines = tasks
    .slice(0, 4)
    .map((t) => `${DAYS[weekdayOf(t.due_date) - 1]} · ${t.title}${t.subjects ? ` (${t.subjects.name})` : ''}`)
  if (tasks.length > 4) lines.push(`y ${tasks.length - 4} más`)
  return { title: `Tu semana: ${countKinds(tasks)}`, body: lines.join('\n'), url: '/pendientes', tag: 'semana' }
}

function dayBeforeMessage(tasks: TaskRow[]): Payload {
  if (tasks.length === 1) {
    const t = tasks[0]
    return {
      title: `Mañana: ${t.title}`,
      body: [t.subjects?.name, t.due_time ? fmtTime(t.due_time) : null].filter(Boolean).join(' · '),
      url: '/pendientes',
      tag: 'manana',
    }
  }
  const lines = tasks.slice(0, 4).map((t) => `${t.title}${t.subjects ? ` · ${t.subjects.name}` : ''}${t.due_time ? `, ${fmtTime(t.due_time)}` : ''}`)
  if (tasks.length > 4) lines.push(`y ${tasks.length - 4} más`)
  return { title: `Mañana tienes ${tasks.length} pendientes`, body: lines.join('\n'), url: '/pendientes', tag: 'manana' }
}

/* ─── Revisión: a quién le toca qué ───────────────────────── */

interface Settings {
  weekly_enabled: boolean
  weekly_time: string
  day_before_enabled: boolean
  day_before_time: string
  class_enabled: boolean
  class_minutes: number
  same_day_enabled: boolean
  timezone: string
}
const DEFAULTS: Settings = {
  weekly_enabled: true,
  weekly_time: '19:00',
  day_before_enabled: true,
  day_before_time: '19:00',
  class_enabled: false,
  class_minutes: 15,
  same_day_enabled: true,
  timezone: 'America/Bogota',
}
/** El aviso del mismo día llega hora y media antes */
const SAME_DAY = 90
/** 90 → "1 h 30 min", 60 → "1 hora", 25 → "25 min" */
function fmtLeft(m: number) {
  const r = Math.round(m / 5) * 5 || m
  const h = Math.floor(r / 60)
  const min = r % 60
  if (!h) return `${min} min`
  return min ? `${h} h ${min} min` : h === 1 ? '1 hora' : `${h} horas`
}
/** Cuánto tiempo después de la hora escogida todavía se envía (por si la revisión se atrasa) */
const WINDOW = 4 * 60

async function loadSubs(userIds?: string[]) {
  let q = db.from('push_subscriptions').select('id, user_id, endpoint, p256dh, auth')
  if (userIds) q = q.in('user_id', userIds)
  const { data, error } = await q
  if (error) throw new Error(error.message)
  return (data ?? []) as Sub[]
}

async function loadData(userIds: string[]) {
  const [settings, tasks, semesters] = await Promise.all([
    db.from('notification_settings').select('*').in('user_id', userIds),
    db
      .from('tasks')
      .select('id, user_id, title, kind, due_date, due_time, subjects(name)')
      .in('user_id', userIds)
      .is('done_at', null)
      .gte('due_date', addDays(new Date().toISOString().slice(0, 10), -2))
      .lte('due_date', addDays(new Date().toISOString().slice(0, 10), 9)),
    db.from('semesters').select('id').in('user_id', userIds).eq('is_current', true),
  ])
  for (const r of [settings, tasks, semesters]) if (r.error) throw new Error(r.error.message)
  const semIds = (semesters.data ?? []).map((s) => s.id)
  const subjects = semIds.length ? await db.from('subjects').select('id, name, room').in('semester_id', semIds) : { data: [], error: null }
  if (subjects.error) throw new Error(subjects.error.message)
  const subIds = (subjects.data ?? []).map((s) => s.id)
  const sessions = subIds.length
    ? await db.from('class_sessions').select('id, user_id, subject_id, weekday, start_time, room').in('subject_id', subIds)
    : { data: [], error: null }
  if (sessions.error) throw new Error(sessions.error.message)
  return {
    settings: new Map((settings.data ?? []).map((s) => [s.user_id as string, { ...DEFAULTS, ...s } as Settings])),
    tasks: (tasks.data ?? []) as unknown as TaskRow[],
    subjects: new Map((subjects.data ?? []).map((s) => [s.id as string, s as { id: string; name: string; room: string | null }])),
    sessions: (sessions.data ?? []) as { id: string; user_id: string; subject_id: string; weekday: number; start_time: string; room: string | null }[],
  }
}

async function scan() {
  const subs = await loadSubs()
  const userIds = [...new Set(subs.map((s) => s.user_id))]
  if (!userIds.length) return { users: 0, sent: [] }
  const data = await loadData(userIds)
  const sent: string[] = []

  for (const userId of userIds) {
    const st = data.settings.get(userId) ?? DEFAULTS
    const now = local(st.timezone)
    const mySubs = subs.filter((s) => s.user_id === userId)
    const myTasks = data.tasks.filter((t) => t.user_id === userId)
    const tomorrow = addDays(now.date, 1)
    let weeklySent = false

    // Resumen del domingo: lo que viene de lunes a domingo
    const wt = toMin(st.weekly_time)
    if (st.weekly_enabled && now.weekday === 7 && now.minutes >= wt && now.minutes < wt + WINDOW) {
      if (await claim(userId, `semana:${now.date}`)) {
        const week = myTasks.filter((t) => t.due_date >= tomorrow && t.due_date <= addDays(now.date, 7)).sort(byDue)
        await send(mySubs, weeklyMessage(week))
        sent.push(`semana:${userId}`)
        weeklySent = true
      }
    }

    // El día antes (si ya llegó el resumen del domingo, no se repite)
    const dt = toMin(st.day_before_time)
    if (st.day_before_enabled && now.minutes >= dt && now.minutes < dt + WINDOW) {
      const due = myTasks.filter((t) => t.due_date === tomorrow).sort(byDue)
      if (due.length && (await claim(userId, `manana:${tomorrow}`)) && !weeklySent) {
        await send(mySubs, dayBeforeMessage(due))
        sent.push(`manana:${userId}`)
      }
    }

    // El mismo día: hora y media antes de cada pendiente con hora
    if (st.same_day_enabled) {
      for (const t of myTasks.filter((x) => x.due_date === now.date && x.due_time)) {
        const due = toMin(t.due_time!)
        const left = due - now.minutes
        if (left > 0 && left <= SAME_DAY && (await claim(userId, `hoy:${t.id}`))) {
          await send(mySubs, {
            title: `En ${fmtLeft(left)}: ${t.title}`,
            body: [t.subjects?.name, `a las ${fmtTime(t.due_time!)}`].filter(Boolean).join(' · '),
            url: '/pendientes',
            tag: `hoy-${t.id}`,
          })
          sent.push(`hoy:${userId}`)
        }
      }
    }

    // Antes de cada clase (opcional)
    if (st.class_enabled) {
      for (const s of data.sessions.filter((x) => x.user_id === userId && x.weekday === now.weekday)) {
        const start = toMin(s.start_time)
        if (now.minutes >= start - st.class_minutes && now.minutes < start && (await claim(userId, `clase:${s.id}:${now.date}`))) {
          const subject = data.subjects.get(s.subject_id)
          const room = s.room ?? subject?.room
          await send(mySubs, {
            title: `En ${start - now.minutes} min: ${subject?.name ?? 'Clase'}`,
            body: [room ? `Salón ${room}` : null, fmtTime(s.start_time.slice(0, 5))].filter(Boolean).join(' · '),
            url: '/',
            tag: `clase-${s.id}`,
          })
          sent.push(`clase:${userId}`)
        }
      }
    }
  }
  return { users: userIds.length, sent }
}

/** Envía ya mismo un aviso (prueba, o el resumen / el día antes con datos reales) */
// Los títulos nunca dicen "Campus": el iPhone ya pone "from Campus" debajo.
// El título dice de qué es el aviso.
async function sendNow(userIds: string[] | undefined, kind: string, custom?: Payload) {
  const subs = await loadSubs(userIds)
  const ids = [...new Set(subs.map((s) => s.user_id))]
  if (!ids.length) return { devices: 0, sent: 0, errors: ['No hay dispositivos con notificaciones activadas.'] }
  const data = kind === 'test' || kind === 'custom' ? null : await loadData(ids)
  let sent = 0
  const errors: string[] = []
  for (const userId of ids) {
    const mySubs = subs.filter((s) => s.user_id === userId)
    let payload: Payload =
      kind === 'custom' && custom
        ? custom
        : { title: 'Recordatorios activados', body: 'Así te van a llegar los recordatorios. Todo listo.', url: '/', tag: 'prueba' }
    if (data) {
      const now = local((data.settings.get(userId) ?? DEFAULTS).timezone)
      const myTasks = data.tasks.filter((t) => t.user_id === userId).sort(byDue)
      if (kind === 'semana') payload = weeklyMessage(myTasks.filter((t) => t.due_date > now.date && t.due_date <= addDays(now.date, 7)))
      if (kind === 'manana') {
        const due = myTasks.filter((t) => t.due_date === addDays(now.date, 1))
        payload = due.length ? dayBeforeMessage(due) : { title: 'Mañana', body: 'No tienes pendientes para mañana.', url: '/pendientes', tag: 'manana' }
      }
    }
    const r = await send(mySubs, payload)
    sent += r.sent
    errors.push(...r.errors)
  }
  return { devices: subs.length, sent, errors }
}

/* ─── Entrada ────────────────────────────────────────────── */

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    const body = await req.json().catch(() => ({}))
    const action = body.action ?? 'scan'
    const bySecret = !!SECRET && req.headers.get('x-cron-secret') === SECRET

    if (bySecret) {
      if (action === 'scan') return json(await scan())
      // Desde afuera (p. ej. "mándame un recordatorio"): a todos o a un usuario
      // Aviso con texto propio: { action: "test", kind: "custom", title, body }
      const custom =
        body.kind === 'custom' && typeof body.title === 'string' && body.title.trim()
          ? { title: String(body.title).slice(0, 80), body: String(body.body ?? '').slice(0, 240), url: body.url ?? '/', tag: 'aviso' }
          : undefined
      if (body.kind === 'custom' && !custom) return json({ error: 'Falta el título' }, 400)
      return json(await sendNow(body.user_id ? [body.user_id] : undefined, body.kind ?? 'test', custom))
    }

    // Desde la app: solo el propio estudiante, con su sesión
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
    const { data: auth } = token ? await db.auth.getUser(token) : { data: { user: null } }
    if (!auth.user) return json({ error: 'No autorizado' }, 401)
    if (action !== 'test') return json({ error: 'Acción no permitida' }, 400)
    return json(await sendNow([auth.user.id], body.kind ?? 'test'))
  } catch (e) {
    return json({ error: (e as Error).message }, 500)
  }
})
