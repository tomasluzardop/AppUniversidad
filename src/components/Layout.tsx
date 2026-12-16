import { CalendarRange, ChevronsLeft, ChevronsRight, House, ListChecks, LogOut, NotebookPen, Settings, type LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { initials, useAuth } from '../lib/auth'
import { useSemesters } from '../lib/semester'
import { isDemo } from '../lib/supabase'
import { usePanel } from '../lib/usePanel'
import { Logo, LogoMark } from './Logo'
import { Notifications } from './Notifications'
import { Button, Segmented, Sheet, SidePanel } from './ui'
import { useTheme, type Theme } from '../lib/theme'

const NAV: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/', label: 'Hoy', icon: House },
  { to: '/planner', label: 'Planner', icon: CalendarRange },
  { to: '/pendientes', label: 'Pendientes', icon: ListChecks },
  { to: '/cuaderno', label: 'Cuaderno', icon: NotebookPen },
]

/** Cuánto se ha bajado en la página (para el encabezado estilo iPhone) */
function useScrollY() {
  const [y, setY] = useState(0)
  useEffect(() => {
    let frame = 0
    const onScroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => setY(window.scrollY))
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
    }
  }, [])
  return y
}

function Avatar({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const { name, email } = useAuth()
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-mint-soft font-semibold text-brand ${
        size === 'sm' ? 'size-8 text-xs' : 'size-9 text-[13px]'
      }`}
      aria-hidden
    >
      {isDemo ? 'D' : initials(name, email)}
    </span>
  )
}

export function Layout() {
  const { name, email, signOut } = useAuth()
  const { active, current, viewArchived } = useSemesters()
  const { pathname } = useLocation()
  const [profileOpen, setProfileOpen] = useState(false)
  const viewingArchived = active && current?.id !== active.id
  // Solo se anima al cambiar de sección (Hoy ↔ Planner), no entre pestañas
  const section = pathname.split('/')[1] || 'hoy'
  const scrollY = useScrollY()
  const sectionTitle = section === 'planner' ? 'Planner' : section === 'pendientes' ? 'Pendientes' : section === 'cuaderno' ? 'Cuaderno' : 'Hoy'
  // Escribiendo en una página: la hoja ocupa toda la pantalla en el celular
  const writing = /^\/cuaderno\/[^/]+\/[^/]+/.test(pathname)
  // Menú de la izquierda (computador): se puede esconder para tener la pantalla completa
  const [menuOpen, setMenuOpen] = usePanel('campus:menu', true)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault()
        setMenuOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [setMenuOpen])

  return (
    <div className="min-h-dvh lg:flex">
      {/* ─── Barra lateral (computador y tablet) ─── */}
      <SidePanel open={menuOpen} width={248}>
        <div className="flex items-center justify-between pt-7 pr-3 pb-8 pl-6">
          <Logo />
          <button
            onClick={() => setMenuOpen(false)}
            className="pressable inline-flex size-8 items-center justify-center rounded-md text-faint hover:bg-sunken hover:text-ink"
            aria-label="Esconder menú"
            title="Esconder menú (Cmd + \)"
          >
            <ChevronsLeft className="size-[18px]" strokeWidth={2} aria-hidden />
          </button>
        </div>
        <nav className="flex flex-col gap-1 px-3" aria-label="Principal">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `pressable flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium ${
                  isActive ? 'bg-brand text-white shadow-xs' : 'text-ink-2 hover:bg-sunken hover:text-ink'
                }`
              }
            >
              <Icon className="size-[18px]" strokeWidth={1.9} aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto p-3">
          {current && (
            <div className="mb-3 rounded-lg bg-bg px-3.5 py-3">
              <p className="text-[11px] font-medium tracking-wide text-muted uppercase">Semestre actual</p>
              <p className="mt-0.5 text-sm font-semibold text-ink">{current.name}</p>
            </div>
          )}
          <div className="flex items-center gap-3 rounded-lg px-2 py-2">
            <Avatar />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink">{isDemo ? 'Modo demo' : name ?? 'Mi cuenta'}</p>
              <p className="truncate text-xs text-muted">{isDemo ? 'Datos solo en este navegador' : email}</p>
            </div>
            <button
              onClick={() => setProfileOpen(true)}
              className="pressable inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-sunken hover:text-ink"
              aria-label="Ajustes"
              title="Ajustes"
            >
              <Settings className="size-4" aria-hidden />
            </button>
            {!isDemo && (
              <button
                onClick={signOut}
                className="pressable inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-sunken hover:text-ink"
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
              >
                <LogOut className="size-4" aria-hidden />
              </button>
            )}
          </div>
        </div>
      </SidePanel>

      {/* Menú escondido: botón para volver a abrirlo */}
      {!menuOpen && (
        <button
          onClick={() => setMenuOpen(true)}
          className="pressable animate-fade fixed top-2 left-2 z-40 hidden h-8 items-center gap-1 rounded-md pr-1.5 pl-1 text-faint hover:bg-sunken hover:text-ink lg:inline-flex"
          aria-label="Mostrar menú"
          title="Mostrar menú (Cmd + \)"
        >
          <LogoMark className="size-6" />
          <ChevronsRight className="size-4" strokeWidth={2} aria-hidden />
        </button>
      )}

      <div className="min-w-0 flex-1">
        {/* ─── Encabezado (celular) ─── */}
        <header
          className={`pt-safe sticky top-0 z-30 border-b transition-[background-color,border-color] duration-200 lg:hidden ${writing ? 'hidden' : ''} ${
            scrollY > 4 ? 'border-line/70 bg-page/80 backdrop-blur-xl' : 'border-transparent bg-page'
          }`}
        >
          <div className="relative flex h-14 items-center justify-between px-4">
            <span className="flex items-center gap-2">
              <LogoMark className="size-7" />
              <span
                className="text-[18px] font-bold tracking-[-0.03em] text-brand transition-opacity duration-200"
                style={{ opacity: scrollY > 56 ? 0 : 1 }}
              >
                Lumo
              </span>
            </span>
            {/* Título compacto: aparece cuando el título grande sale de la pantalla */}
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-0 text-center text-[16px] font-semibold tracking-[-0.01em] text-ink transition-[opacity,transform] duration-200"
              style={{
                opacity: scrollY > 56 ? 1 : 0,
                transform: scrollY > 56 ? 'translateY(0)' : 'translateY(6px)',
                transitionTimingFunction: 'var(--ease-out)',
              }}
            >
              {sectionTitle}
            </span>
            <button onClick={() => setProfileOpen(true)} className="pressable rounded-full" aria-label="Ajustes">
              <Avatar size="sm" />
            </button>
          </div>
        </header>

        {viewingArchived && (
          <div className="animate-fade border-b border-gold/40 bg-gold-soft">
            <div className="mx-auto flex max-w-[1080px] flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5 text-sm md:px-10">
              <span className="text-ink-2">
                Estás viendo <b className="font-semibold text-ink">{active.name}</b>, un semestre archivado.
              </span>
              <button onClick={() => viewArchived(null)} className="font-semibold text-brand hover:underline">
                Volver al actual
              </button>
            </div>
          </div>
        )}

        <main
          key={section}
          className={`mx-auto max-w-[1080px] px-4 md:px-10 ${writing ? 'pt-0 pb-10 md:pt-4 lg:max-w-none lg:px-0 lg:py-0' : 'animate-page pt-6 pb-32 md:pt-10 lg:pb-14'}`}
        >
          <Outlet />
        </main>
      </div>

      {/* ─── Barra inferior (celular) ─── */}
      <nav
        className={`pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line/70 bg-surface/90 backdrop-blur-xl lg:hidden ${writing ? 'hidden' : ''}`}
        aria-label="Principal"
      >
        <div className="mx-auto grid max-w-md grid-cols-4">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `pressable relative flex h-[58px] flex-col items-center justify-center gap-1 text-[11px] font-semibold select-none ${
                  isActive ? 'text-brand' : 'text-faint'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    key={isActive ? 'on' : 'off'}
                    className={`size-[22px] ${isActive ? 'animate-tab' : ''}`}
                    strokeWidth={isActive ? 2.2 : 1.8}
                    aria-hidden
                  />
                  {label}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      {/* ─── Ajustes: cuenta, apariencia y notificaciones ─── */}
      <Sheet open={profileOpen} onClose={() => setProfileOpen(false)} title="Ajustes">
        <div className="flex items-center gap-3 rounded-lg bg-bg p-4">
          <Avatar />
          <div className="min-w-0">
            <p className="truncate font-semibold">{isDemo ? 'Modo demo' : name ?? 'Mi cuenta'}</p>
            <p className="truncate text-sm text-muted">{isDemo ? 'Los datos se guardan solo en este navegador.' : email}</p>
          </div>
        </div>
        {current && (
          <p className="mt-4 text-sm text-muted">
            Semestre actual: <b className="font-semibold text-ink">{current.name}</b>
          </p>
        )}
        <h3 className="mt-7 mb-2.5 text-[13px] font-semibold text-ink-2">Apariencia</h3>
        <Appearance />
        <h3 className="mt-7 mb-2.5 text-[13px] font-semibold text-ink-2">Notificaciones</h3>
        <Notifications />
        {!isDemo && (
          <Button variant="secondary" icon={LogOut} className="mt-6 w-full" size="lg" onClick={signOut}>
            Cerrar sesión
          </Button>
        )}
      </Sheet>
    </div>
  )
}

function Appearance() {
  const [theme, setTheme] = useTheme()
  return (
    <div>
      <Segmented<Theme>
        label="Apariencia"
        value={theme}
        onChange={setTheme}
        options={[
          { value: 'claro', label: 'Claro' },
          { value: 'oscuro', label: 'Oscuro' },
          { value: 'auto', label: 'Automático' },
        ]}
      />
      <p className="mt-2 text-[12.5px] text-muted">
        {theme === 'auto' ? 'Sigue el modo de tu celular o computador.' : 'Las hojas del cuaderno siempre se ven blancas, como papel.'}
      </p>
    </div>
  )
}
