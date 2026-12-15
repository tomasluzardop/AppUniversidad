import { Bell, BellOff, Send, Share, SquarePlus } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { currentSubscription, DEFAULT_SETTINGS, disablePush, enablePush, loadSettings, pushSupport, saveSettings, saveSubscription, sendTest, type NotifSettings } from '../lib/push'
import { TimeField } from './TimeWheel'
import { Button, ErrorNote, Segmented, Spinner } from './ui'

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-[30px] w-[50px] shrink-0 rounded-full transition-colors duration-200 ${on ? 'bg-mint' : 'bg-line-strong'}`}
    >
      <span
        className="absolute top-[3px] left-[3px] size-6 rounded-full bg-white shadow-sm transition-transform duration-200"
        style={{ transform: on ? 'translateX(20px)' : 'none', transitionTimingFunction: 'var(--ease-out)' }}
      />
    </button>
  )
}

function Row({ title, text, on, onChange, children }: { title: string; text: string; on: boolean; onChange: (v: boolean) => void; children?: ReactNode }) {
  return (
    <div className="px-4 py-3.5">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-medium text-ink">{title}</p>
          <p className="mt-0.5 text-[13px] leading-snug text-muted">{text}</p>
        </div>
        <Switch on={on} onChange={onChange} label={title} />
      </div>
      {on && children && <div className="animate-enter mt-3">{children}</div>}
    </div>
  )
}

/** Ajustes de recordatorios (va dentro de "Mi cuenta") */
export function Notifications() {
  const support = pushSupport()
  const [state, setState] = useState<'loading' | 'off' | 'on' | 'denied'>('loading')
  const [settings, setSettings] = useState<NotifSettings>(DEFAULT_SETTINGS)
  const [openTime, setOpenTime] = useState<'weekly' | 'day' | null>(null)
  const [busy, setBusy] = useState(false)
  const [testing, setTesting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const saveTimer = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (support !== 'ok') return
    let alive = true
    ;(async () => {
      try {
        if (Notification.permission === 'denied') return alive && setState('denied')
        const sub = Notification.permission === 'granted' ? await currentSubscription() : null
        if (sub) await saveSubscription(sub) // por si la base de datos no lo tenía
        const s = await loadSettings()
        if (!alive) return
        setSettings(s)
        setState(sub ? 'on' : 'off')
      } catch (e) {
        if (!alive) return
        setError((e as Error).message)
        setState('off')
      }
    })()
    return () => {
      alive = false
    }
  }, [support])

  useEffect(() => () => clearTimeout(saveTimer.current), [])

  // Cada cambio se guarda solo (un instante después, por si sigues moviendo la ruedita)
  const change = (patch: Partial<NotifSettings>) => {
    const next = { ...settings, ...patch }
    setSettings(next)
    clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => {
      saveSettings(next).catch((e) => setError((e as Error).message))
    }, 500)
  }

  if (support === 'demo') return <Note icon={BellOff}>Las notificaciones funcionan con tu cuenta, no en el modo demo.</Note>
  if (support === 'unsupported') return <Note icon={BellOff}>Este navegador no permite notificaciones. Prueba desde la app instalada en tu celular o en Chrome / Safari.</Note>
  if (support === 'install') {
    return (
      <Note icon={Bell}>
        Para recibir recordatorios en el iPhone, abre Campus desde tu <b className="font-semibold text-ink">pantalla de inicio</b>. Si aún no la tienes: toca{' '}
        <Share className="inline size-3.5 align-[-2px]" aria-label="Compartir" /> en Safari y luego <SquarePlus className="inline size-3.5 align-[-2px]" aria-hidden />{' '}
        <b className="font-semibold text-ink">Agregar a inicio</b>.
      </Note>
    )
  }
  if (state === 'loading') {
    return (
      <div className="flex justify-center py-6 text-muted">
        <Spinner />
      </div>
    )
  }
  if (state === 'denied') {
    return (
      <Note icon={BellOff}>
        Bloqueaste las notificaciones de Campus. Para activarlas: <b className="font-semibold text-ink">Ajustes del iPhone → Notificaciones → Campus</b> y activa
        "Permitir notificaciones". Luego vuelve aquí.
      </Note>
    )
  }

  if (state === 'off') {
    return (
      <div className="rounded-xl border border-line bg-bg p-4">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-[11px] bg-mint-soft text-brand">
            <Bell className="size-5" strokeWidth={1.9} aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="font-semibold text-ink">Recordatorios</p>
            <p className="mt-0.5 text-[13px] leading-snug text-muted">El resumen de tu semana los domingos y un aviso el día antes de cada pendiente.</p>
          </div>
        </div>
        <ErrorNote message={error} />
        <Button
          className="mt-4 w-full"
          size="lg"
          icon={Bell}
          loading={busy}
          onClick={async () => {
            setBusy(true)
            setError(null)
            try {
              const p = await enablePush()
              if (p === 'denied') setState('denied')
              else if (p === 'granted') {
                await saveSettings(settings)
                setState('on')
                toast.success('Notificaciones activadas')
              }
            } catch (e) {
              setError((e as Error).message)
            } finally {
              setBusy(false)
            }
          }}
        >
          Activar notificaciones
        </Button>
      </div>
    )
  }

  return (
    <div>
      <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
        <Row title="Resumen del domingo" text="Lo que tienes en la semana que empieza." on={settings.weekly_enabled} onChange={(v) => change({ weekly_enabled: v })}>
          <TimeField label="Hora" value={settings.weekly_time} onChange={(v) => change({ weekly_time: v })} open={openTime === 'weekly'} onToggle={() => setOpenTime((o) => (o === 'weekly' ? null : 'weekly'))} />
        </Row>
        <Row title="El día antes" text="Un aviso con lo que tienes para mañana." on={settings.day_before_enabled} onChange={(v) => change({ day_before_enabled: v })}>
          <TimeField label="Hora" value={settings.day_before_time} onChange={(v) => change({ day_before_time: v })} open={openTime === 'day'} onToggle={() => setOpenTime((o) => (o === 'day' ? null : 'day'))} />
        </Row>
        <Row
          title="El mismo día"
          text="Hora y media antes de que se venza un pendiente con hora."
          on={settings.same_day_enabled}
          onChange={(v) => change({ same_day_enabled: v })}
        />
        <Row title="Antes de cada clase" text="Te avisa cuándo empieza y en qué salón." on={settings.class_enabled} onChange={(v) => change({ class_enabled: v })}>
          <div className="flex items-center justify-between gap-3">
            <span className="text-[13px] font-medium text-ink-2">Avisarme</span>
            <Segmented
              label="Minutos antes"
              value={String(settings.class_minutes)}
              onChange={(v) => change({ class_minutes: Number(v) })}
              options={[
                { value: '10', label: '10 min' },
                { value: '15', label: '15 min' },
                { value: '30', label: '30 min' },
              ]}
            />
          </div>
        </Row>
      </div>
      <ErrorNote message={error} />

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <Button
          variant="secondary"
          icon={Send}
          loading={testing}
          onClick={async () => {
            setTesting(true)
            setError(null)
            try {
              const r = await sendTest()
              if (r.sent) toast.success('Listo, revisa tus notificaciones')
              else setError(r.errors?.[0] ?? 'No se pudo enviar la notificación.')
            } catch (e) {
              setError((e as Error).message)
            } finally {
              setTesting(false)
            }
          }}
        >
          Enviar prueba
        </Button>
        <button
          type="button"
          onClick={async () => {
            await disablePush().catch(() => {})
            setState('off')
            toast('Notificaciones desactivadas en este dispositivo')
          }}
          className="px-1 text-[13px] font-medium text-muted hover:text-ink"
        >
          Desactivar aquí
        </button>
      </div>
    </div>
  )
}

function Note({ icon: Icon, children }: { icon: typeof Bell; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-line bg-bg p-4 text-[13.5px] leading-relaxed text-ink-2">
      <Icon className="mt-0.5 size-[18px] shrink-0 text-muted" aria-hidden />
      <p className="min-w-0">{children}</p>
    </div>
  )
}
