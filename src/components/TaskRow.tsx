import { Check, Clock } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { relativeDay } from '../lib/dates'
import { tint } from '../lib/colors'
import { iconFor } from '../lib/icons'
import { kindLabel } from '../lib/tasks'
import { formatTime } from '../lib/time'
import type { Subject, Task, TaskKind } from '../lib/types'

const KIND_STYLE: Record<TaskKind, string> = {
  examen: 'bg-gold-soft text-[#8a5a12] ring-gold/40',
  quiz: 'bg-mint-soft text-mint-ink ring-mint/30',
  tarea: 'bg-sunken text-muted ring-line',
}

export function KindBadge({ kind, className = '' }: { kind: TaskKind; className?: string }) {
  return (
    <span className={`inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-[11.5px] font-semibold ring-1 ring-inset ${KIND_STYLE[kind]} ${className}`}>
      {kindLabel(kind)}
    </span>
  )
}

/** Chulito: se llena con un pequeño rebote al marcar */
function CheckButton({ done, late, onClick, label }: { done: boolean; late: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={done}
      aria-label={label}
      className="group -m-2 flex size-11 shrink-0 items-center justify-center rounded-full select-none"
    >
      <span
        key={done ? 'on' : 'off'}
        className={`flex size-[22px] items-center justify-center rounded-full transition-[background-color,box-shadow] duration-150 ${
          done
            ? 'animate-check bg-mint text-white'
            : `ring-[1.75px] ring-inset group-hover:bg-mint-soft ${late ? 'ring-danger/70' : 'ring-line-strong group-hover:ring-mint'}`
        }`}
      >
        {done && <Check className="size-3.5" strokeWidth={3.2} aria-hidden />}
      </span>
    </button>
  )
}

export function TaskRow({
  task: t,
  subject,
  today,
  showDate = true,
  compact = false,
  onToggle,
  onOpen,
}: {
  task: Task
  subject: Subject | undefined
  today: string
  showDate?: boolean
  compact?: boolean
  onToggle: (done: boolean) => void
  onOpen?: () => void
}) {
  const done = !!t.done_at
  // Al marcar, se ve el chulito un instante antes de que la fila se vaya a "Hechos"
  const [checking, setChecking] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const shownDone = done || checking
  const late = !done && t.due_date < today

  const toggle = () => {
    if (done) return onToggle(false)
    if (checking) {
      clearTimeout(timer.current)
      return setChecking(false)
    }
    setChecking(true)
    timer.current = window.setTimeout(() => {
      setChecking(false)
      onToggle(true)
    }, 420)
  }

  const exam = t.kind === 'examen'
  // Primero la materia (en su color), luego cuándo
  const when = [showDate ? relativeDay(t.due_date, today) : null, t.due_time ? formatTime(t.due_time) : null].filter(Boolean).join(' · ')

  const pad = compact ? 14 : 16
  const Icon = iconFor(subject?.icon)
  const colors = subject ? tint(subject.color) : null

  return (
    <div>
      <div className={`flex items-center gap-3 ${compact ? 'px-3.5 pt-2.5 pb-3' : 'px-4 pt-3 pb-3.5'}`}>
        <CheckButton done={shownDone} late={late} onClick={toggle} label={shownDone ? `Desmarcar ${t.title}` : `Marcar ${t.title} como hecho`} />
        <button type="button" onClick={onOpen} disabled={!onOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:cursor-default">
          <span className="min-w-0 flex-1">
            {/* Materia: arriba, en su color, para que se vea de una */}
            {subject && (
              <span className="block truncate text-[12px] leading-tight font-semibold" style={{ color: shownDone ? 'var(--color-faint)' : colors!.color }}>
                {subject.name}
              </span>
            )}
            <span
              className={`mt-0.5 line-clamp-2 text-[14.5px] leading-snug [overflow-wrap:anywhere] transition-colors duration-200 ${
                shownDone ? 'text-faint line-through decoration-faint/70' : exam ? 'font-semibold text-ink' : 'font-medium text-ink'
              }`}
            >
              {t.title}
            </span>
          </span>
          {!shownDone && <KindBadge kind={t.kind} />}
        </button>
      </div>

      {/* Franja con el color de la materia: cuándo es, y el logo saliendo bajo el chulito */}
      <div
        className="relative flex h-8 items-center text-[12.5px] transition-colors duration-200"
        style={{
          paddingLeft: pad + 28 + 12,
          background: shownDone || !colors ? 'var(--color-sunken)' : `color-mix(in srgb, ${subject!.color} 9%, var(--color-surface))`,
          borderTop: `1px solid ${shownDone || !colors ? 'var(--color-line)' : `color-mix(in srgb, ${subject!.color} 16%, var(--color-surface))`}`,
        }}
      >
        {subject && (
          <span
            className="absolute -top-3 flex size-6 items-center justify-center rounded-[8px] bg-surface shadow-xs ring-1"
            style={{
              left: pad + 2,
              color: shownDone ? 'var(--color-faint)' : subject.color,
              ['--tw-ring-color' as string]: shownDone ? 'var(--color-line)' : `color-mix(in srgb, ${subject.color} 28%, var(--color-surface))`,
            }}
            aria-hidden
          >
            <Icon className="size-3.5" strokeWidth={2} />
          </span>
        )}
        <span
          className={`flex min-w-0 items-center gap-1 ${late ? 'font-semibold text-danger' : 'font-medium'}`}
          style={{ color: late ? undefined : shownDone || !colors ? 'var(--color-faint)' : colors.color }}
        >
          {late && <Clock className="size-3 shrink-0" aria-hidden />}
          <span className="truncate">{when || 'Sin hora'}</span>
        </span>
      </div>
    </div>
  )
}
