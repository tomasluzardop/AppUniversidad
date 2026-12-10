import type { Session } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase } from './supabase'

interface AuthState {
  /** undefined = cargando; null = sin sesión */
  session: Session | null | undefined
  email: string | null
  /** Nombre que el estudiante escribió al registrarse */
  name: string | null
  signOut: () => Promise<void>
}

const AuthCtx = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const signOut = async () => {
    await supabase?.auth.signOut()
  }

  const rawName = session?.user.user_metadata?.full_name
  const name = typeof rawName === 'string' && rawName.trim() ? rawName.trim() : null

  return <AuthCtx.Provider value={{ session, email: session?.user.email ?? null, name, signOut }}>{children}</AuthCtx.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthCtx)
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>')
  return ctx
}

/** "Tomás Luzardo" → "TL" */
export function initials(name: string | null, email: string | null) {
  const src = name ?? email ?? ''
  const parts = src.split(/[\s@._-]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (name ? parts[1]?.[0] ?? '' : '')).toUpperCase() || 'C'
}
