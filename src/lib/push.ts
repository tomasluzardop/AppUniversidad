import { isDemo, supabase } from './supabase'

/** Llave pública para las notificaciones (es pública: va en la app) */
const VAPID_PUBLIC_KEY = 'BLyOqvINh-sT5I79yZH_2oE7nF9dUCbvYk92NUwz3szu4zHSdzdE_uhvKbK73-1ilg3R-0c6C22MqG1W9GPqmbk'

export interface NotifSettings {
  weekly_enabled: boolean
  weekly_time: string
  day_before_enabled: boolean
  day_before_time: string
  class_enabled: boolean
  class_minutes: number
  same_day_enabled: boolean
}

export const DEFAULT_SETTINGS: NotifSettings = {
  weekly_enabled: true,
  weekly_time: '19:00',
  day_before_enabled: true,
  day_before_time: '19:00',
  class_enabled: false,
  class_minutes: 15,
  same_day_enabled: true,
}

/**
 * ¿Se pueden recibir notificaciones aquí?
 * - "install": iPhone/iPad en Safari; hay que abrir la app desde la pantalla de inicio
 */
export function pushSupport(): 'ok' | 'demo' | 'install' | 'unsupported' {
  if (isDemo) return 'demo'
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
  if (ios && !standalone) return 'install'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  return 'ok'
}

function keyBytes(base64url: string) {
  const b64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}

function friendly(message: string) {
  return /(push_subscriptions|notification_settings)/.test(message) && /(does not exist|schema cache|PGRST205)/i.test(message)
    ? 'Falta activar los recordatorios en la base de datos (paso 1 de las instrucciones).'
    : message
}

export async function currentSubscription() {
  const reg = await navigator.serviceWorker.ready
  return reg.pushManager.getSubscription()
}

/** Pide permiso, se suscribe y guarda este dispositivo */
export async function enablePush() {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }))
  await saveSubscription(sub)
  return permission
}

/** Guarda (o actualiza) este dispositivo en la base de datos */
export async function saveSubscription(sub: PushSubscription) {
  const json = sub.toJSON()
  const { error } = await supabase!.from('push_subscriptions').upsert(
    { endpoint: sub.endpoint, p256dh: json.keys?.p256dh, auth: json.keys?.auth, user_agent: navigator.userAgent.slice(0, 200) },
    { onConflict: 'endpoint' },
  )
  if (error) throw new Error(friendly(error.message))
}

export async function disablePush() {
  const sub = await currentSubscription()
  if (!sub) return
  await supabase!.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}

export async function loadSettings(): Promise<NotifSettings> {
  const { data, error } = await supabase!.from('notification_settings').select('*').maybeSingle()
  if (error) throw new Error(friendly(error.message))
  if (!data) return DEFAULT_SETTINGS
  return {
    weekly_enabled: data.weekly_enabled,
    weekly_time: String(data.weekly_time).slice(0, 5),
    day_before_enabled: data.day_before_enabled,
    day_before_time: String(data.day_before_time).slice(0, 5),
    class_enabled: data.class_enabled,
    class_minutes: data.class_minutes,
    same_day_enabled: data.same_day_enabled ?? true,
  }
}

export async function saveSettings(s: NotifSettings) {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Bogota'
  const { error } = await supabase!.from('notification_settings').upsert({ ...s, timezone, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
  if (error) throw new Error(friendly(error.message))
}

/** Pide a la nube que envíe ya una notificación de prueba a mis dispositivos */
export async function sendTest() {
  const { data, error } = await supabase!.functions.invoke('Recordatorios', { body: { action: 'test' } })
  if (error) throw new Error('No se pudo enviar. Revisa que la función de recordatorios esté creada (paso 2).')
  return data as { devices: number; sent: number; errors: string[] }
}
