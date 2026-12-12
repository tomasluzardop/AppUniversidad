import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useSemesters } from '../lib/semester'

const TABS = [
  { to: 'horario', label: 'Horario' },
  { to: 'materias', label: 'Materias' },
  { to: 'semestre', label: 'Semestre' },
]

/** Planner: agrupa Horario, Materias y Semestre bajo pestañas */
export function Planner() {
  const { pathname } = useLocation()
  const { active } = useSemesters()
  const sub = pathname.split('/')[2] ?? 'horario'
  const idx = Math.max(0, TABS.findIndex((t) => t.to === sub))

  // Dirección del cambio de pestaña (para deslizar hacia el lado correcto)
  const [last, setLast] = useState({ idx, dir: 0 })
  if (last.idx !== idx) setLast({ idx, dir: idx > last.idx ? 1 : -1 })
  const slide = last.dir === 1 ? 'animate-slide-left' : last.dir === -1 ? 'animate-slide-right' : 'animate-fade'

  return (
    <>
      <header className="mb-5 md:mb-7">
        <div className="flex items-baseline justify-between gap-4">
          <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.025em] text-ink md:text-[32px]">Planner</h1>
          {active && <span className="truncate text-sm font-medium text-muted">{active.name}</span>}
        </div>

        <nav
          aria-label="Secciones del planner"
          className="relative mt-4 grid w-full grid-cols-3 rounded-[13px] bg-sunken p-1 sm:w-[380px] md:mt-5"
        >
          <span
            aria-hidden
            className="absolute inset-y-1 left-1 rounded-[10px] bg-surface shadow-sm transition-transform duration-[260ms]"
            style={{ width: 'calc((100% - 8px) / 3)', transform: `translateX(${idx * 100}%)`, transitionTimingFunction: 'var(--ease-out)' }}
          />
          {TABS.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              replace
              className={({ isActive }) =>
                `relative z-10 flex h-9 items-center justify-center text-[14px] font-semibold transition-colors duration-150 select-none ${
                  isActive ? 'text-ink' : 'text-muted hover:text-ink-2'
                }`
              }
            >
              {t.label}
            </NavLink>
          ))}
        </nav>
      </header>

      <div key={sub} className={slide}>
        <Outlet />
      </div>
    </>
  )
}
