import { CheckCircle2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Logo, LogoMark } from '../components/Logo'
import { Button, ErrorNote, Field, Input } from '../components/ui'
import { supabase } from '../lib/supabase'

type Mode = 'login' | 'signup' | 'reset'

const ERRORS: Record<string, string> = {
  'Invalid login credentials': 'El correo o la contraseña no coinciden.',
  'Email not confirmed': 'Confirma tu correo antes de entrar. Revisa tu bandeja de entrada.',
  'User already registered': 'Ya existe una cuenta con este correo.',
}

const COPY: Record<Mode, { title: string; subtitle: string; cta: string }> = {
  login: { title: 'Bienvenido de nuevo', subtitle: 'Entra para ver tu semana.', cta: 'Entrar' },
  signup: { title: 'Crea tu cuenta', subtitle: 'Toma menos de un minuto.', cta: 'Crear cuenta' },
  reset: { title: 'Recupera tu contraseña', subtitle: 'Te enviaremos un enlace a tu correo.', cta: 'Enviar enlace' },
}

export function Login() {
  const [mode, setMode] = useState<Mode>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<string | null>(null)

  const switchMode = (m: Mode) => {
    setMode(m)
    setError(null)
    setSent(null)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!supabase) return
    setBusy(true)
    setError(null)
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin, data: { full_name: name.trim() } },
        })
        if (error) throw error
        if (!data.session) setSent(`Te enviamos un correo a ${email}. Ábrelo para confirmar tu cuenta y luego entra.`)
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin })
        if (error) throw error
        setSent(`Si existe una cuenta con ${email}, te llegará un enlace para cambiar la contraseña.`)
      }
    } catch (err) {
      const msg = (err as Error).message
      setError(ERRORS[msg] ?? msg)
    } finally {
      setBusy(false)
    }
  }

  const copy = COPY[mode]

  return (
    <div className="flex min-h-dvh">
      {/* Panel de marca (computador) */}
      <aside className="relative hidden w-[44%] max-w-[560px] flex-col justify-between overflow-hidden bg-brand p-12 text-white lg:flex">
        <span className="flex items-center gap-2.5">
          <LogoMark className="size-9 rounded-[9px] ring-1 ring-white/15" />
          <span className="text-[22px] font-semibold tracking-[-0.035em]">campus</span>
        </span>
        <div className="relative z-10">
          <h1 className="max-w-sm text-[40px] leading-[1.08] font-semibold tracking-[-0.03em]">Tu vida universitaria, en un solo lugar.</h1>
          <p className="mt-4 max-w-xs text-[15px] leading-relaxed text-white/65">Horario, materias y semestres organizados para que te enfoques en lo importante.</p>
        </div>
        <p className="text-xs text-white/40">© {new Date().getFullYear()} Campus</p>
        {/* Arcos decorativos, eco del logo */}
        <svg className="pointer-events-none absolute -right-24 -bottom-24 size-[420px] text-mint/10" viewBox="0 0 100 100" aria-hidden>
          <path d="M10 100V50a40 40 0 0 1 80 0v50" fill="none" stroke="currentColor" strokeWidth="10" />
          <path d="M30 100V50a20 20 0 0 1 40 0v50" fill="none" stroke="currentColor" strokeWidth="10" />
        </svg>
      </aside>

      {/* Formulario */}
      <main className="pt-safe flex flex-1 items-center justify-center px-5 py-12">
        <div key={mode} className="animate-enter w-full max-w-[360px]">
          <Logo size="lg" className="mb-10 lg:hidden" />

          {sent ? (
            <div className="text-center lg:text-left">
              <CheckCircle2 className="mx-auto mb-4 size-10 text-mint lg:mx-0" strokeWidth={1.75} aria-hidden />
              <h2 className="text-2xl font-semibold tracking-[-0.02em]">Revisa tu correo</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">{sent}</p>
              <Button variant="secondary" size="lg" className="mt-8 w-full" onClick={() => switchMode('login')}>
                Volver a entrar
              </Button>
            </div>
          ) : (
            <>
              <h2 className="text-[28px] leading-tight font-semibold tracking-[-0.025em]">{copy.title}</h2>
              <p className="mt-1.5 text-[15px] text-muted">{copy.subtitle}</p>

              <form onSubmit={submit} className="mt-8 space-y-4">
                {mode === 'signup' && (
                  <Field label="Nombre">
                    <Input autoComplete="given-name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="¿Cómo te llamas?" />
                  </Field>
                )}
                <Field label="Correo">
                  <Input type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@correo.com" />
                </Field>
                {mode !== 'reset' && (
                  <Field label="Contraseña" hint={mode === 'signup' ? 'Mínimo 8 caracteres.' : undefined}>
                    <Input
                      type="password"
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      required
                      minLength={mode === 'signup' ? 8 : undefined}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </Field>
                )}
                {mode === 'login' && (
                  <div className="-mt-1 text-right">
                    <button type="button" className="text-[13px] font-medium text-muted hover:text-ink" onClick={() => switchMode('reset')}>
                      ¿Olvidaste tu contraseña?
                    </button>
                  </div>
                )}
                <ErrorNote message={error} />
                <Button type="submit" size="lg" loading={busy} className="w-full">
                  {copy.cta}
                </Button>
              </form>

              <p className="mt-8 text-center text-sm text-muted">
                {mode === 'login' ? '¿Primera vez en Campus? ' : '¿Ya tienes cuenta? '}
                <button className="font-semibold text-brand hover:underline" onClick={() => switchMode(mode === 'login' ? 'signup' : 'login')}>
                  {mode === 'login' ? 'Crea tu cuenta' : 'Entra'}
                </button>
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
