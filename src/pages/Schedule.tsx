import { BookOpen, Clock, GraduationCap, MapPin, Pencil, User } from 'lucide-react'
import { useEffect, useRef, useState, type Ref, type RefObject, type TouchEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { joinSessions, roomOf, type ClassItem } from '../components/ClassList'
import { Button, EmptyState, ErrorNote, Segmented, Sheet, Skeleton, Toolbar } from '../components/ui'
import { tint } from '../lib/colors'
import { iconFor, SubjectIcon } from '../lib/icons'
import { dayLabel, formatDuration, inTime } from '../lib/schedule'
import { useSemesters } from '../lib/semester'
import { clock, formatRange, formatTime, hourLabel, nowMinutes, todayWeekday, toMinutes, WEEKDAYS, WEEKDAYS_SHORT } from '../lib/time'
import { useIsMobile } from '../lib/useMediaQuery'
import { useNow } from '../lib/useNow'
import { useSemesterData } from '../lib/useSemesterData'

/** Fecha (día del mes) de cada día de la semana actual */
function weekDates(now: Date) {
  const monday = new Date(now)
  monday.setDate(now.getDate() - (todayWeekday(now) - 1))
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday)
    d.setDate(monday.getDate() + i)
    return d.getDate()
  })
}

/** Reparte clases que se cruzan en columnas para que no se tapen */
function layoutDay(items: ClassItem[]) {
  const placed: { item: ClassItem; lane: number; lanes: number }[] = []
  let group: typeof placed = []
  let groupEnd = -1
  const flush = () => {
    const lanes = Math.max(...group.map((g) => g.lane)) + 1
    group.forEach((g) => (g.lanes = lanes))
    group = []
  }
  for (const item of items) {
    const s = toMinutes(item.session.start_time)
    const e = toMinutes(item.session.end_time)
    if (group.length && s >= groupEnd) flush()
    const taken = new Set(group.filter((g) => toMinutes(g.item.session.end_time) > s).map((g) => g.lane))
    let lane = 0
    while (taken.has(lane)) lane++
    const p = { item, lane, lanes: 1 }
    group.push(p)
    placed.push(p)
    groupEnd = Math.max(groupEnd, e)
  }
  if (group.length) flush()
  return placed
}

/** Estado de una clase respecto a este momento (solo aplica si es hoy) */
function statusOf(item: ClassItem, now: Date) {
  if (item.session.weekday !== todayWeekday(now)) return 'other' as const
  const m = nowMinutes(now)
  const s = toMinutes(item.session.start_time)
  const e = toMinutes(item.session.end_time)
  return m >= e ? ('past' as const) : m >= s ? ('live' as const) : ('soon' as const)
}

function hourRange(items: ClassItem[]) {
  // Desde la primera clase de la semana hasta la última (mínimo 8 horas visibles)
  const first = items.length ? Math.min(...items.map((i) => Math.floor(toMinutes(i.session.start_time) / 60))) : 7
  const last = items.length ? Math.max(...items.map((i) => Math.ceil(toMinutes(i.session.end_time) / 60))) : 18
  const startHour = Math.max(0, first)
  const endHour = Math.min(24, Math.max(last, startHour + 8))
  return { startHour, endHour, hours: Array.from({ length: endHour - startHour }, (_, i) => startHour + i) }
}

/** Línea dorada de la hora actual */
function NowLine({ top, innerRef }: { top: number; innerRef?: Ref<HTMLDivElement> }) {
  return (
    <div ref={innerRef} className="pointer-events-none absolute inset-x-0 z-0" style={{ top }} aria-hidden>
      <div className="absolute -top-[4px] -left-[4px] size-2.5 rounded-full bg-gold ring-2 ring-surface" />
      <div className="h-[2px] bg-gold" />
    </div>
  )
}

/** Desplaza la página hasta la hora actual al abrir, si no se ve */
function useScrollIntoView(ref: RefObject<HTMLElement | null>, enabled: boolean) {
  useEffect(() => {
    if (!enabled || !ref.current) return
    const r = ref.current.getBoundingClientRect()
    if (r.top > window.innerHeight - 140 || r.top < 80) {
      window.scrollTo({ top: window.scrollY + r.top - window.innerHeight * 0.45, behavior: 'smooth' })
    }
    // Solo al montar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}

/* ─── Semana ───────────────────────────────────────────────── */

/**
 * Reparte el nombre en renglones de palabras completas (sin partirlas con guiones).
 * Si una palabra no cabe en el renglón, se corta con "…".
 */
function packLines(name: string, maxChars: number) {
  const lines: string[] = []
  for (const w of name.split(/\s+/).filter(Boolean)) {
    const last = lines[lines.length - 1]
    if (last !== undefined && (last + ' ' + w).length <= maxChars) lines[lines.length - 1] = last + ' ' + w
    else lines.push(w)
  }
  return lines
}

function WeekGrid({
  items,
  days,
  now,
  onSelect,
  onPickDay,
}: {
  items: ClassItem[]
  days: number[]
  now: Date
  onSelect: (i: ClassItem) => void
  onPickDay: (d: number) => void
}) {
  const mobile = useIsMobile()
  const HOUR = mobile ? 62 : 64
  const today = todayWeekday(now)
  const dates = weekDates(now)
  const nowMin = nowMinutes(now)
  const { startHour, endHour, hours } = hourRange(items)
  const showNow = days.includes(today) && nowMin >= startHour * 60 && nowMin <= endHour * 60
  const nowTop = ((nowMin - startHour * 60) / 60) * HOUR
  const gutter = mobile ? 30 : 64
  const cols = `${gutter}px repeat(${days.length}, minmax(0, 1fr))`
  // Caracteres que caben en un renglón de un bloque (celular)
  const maxChars = Math.max(5, Math.floor((((typeof window !== 'undefined' ? window.innerWidth : 375) - gutter) / days.length - 9) / 5.3))
  const nowRef = useRef<HTMLDivElement>(null)
  useScrollIntoView(nowRef, showNow)

  return (
    // En el celular ocupa todo el ancho de la pantalla para que quepa más texto en cada día
    <div className="-mx-4 border-y border-line bg-surface md:mx-0 md:rounded-xl md:border md:shadow-xs">
      {/* Encabezado de días: tocar un día abre su vista */}
      <div
        className="sticky top-[calc(env(safe-area-inset-top)+56px)] z-20 grid border-b border-line bg-surface/95 backdrop-blur md:rounded-t-xl lg:top-0"
        style={{ gridTemplateColumns: cols }}
      >
        <div />
        {days.map((d) => {
          const isToday = d === today
          return (
            <button
              key={d}
              onClick={() => onPickDay(d)}
              aria-label={`Ver ${WEEKDAYS[d - 1]}`}
              className="flex flex-col items-center gap-1 py-2.5 select-none md:flex-row md:justify-center md:gap-2 md:py-3.5"
            >
              <span className={`text-[11px] font-semibold md:text-[13px] md:font-medium ${isToday ? 'text-brand' : 'text-muted'}`}>
                {mobile ? WEEKDAYS_SHORT[d - 1] : WEEKDAYS[d - 1]}
              </span>
              <span
                className={`tabular inline-flex size-7 items-center justify-center rounded-full text-[13px] font-semibold ${
                  isToday ? 'bg-brand text-white shadow-xs' : 'text-ink'
                }`}
              >
                {dates[d - 1]}
              </span>
            </button>
          )
        })}
      </div>

      {/* Cuadrícula */}
      <div className="relative grid overflow-hidden md:rounded-b-xl" style={{ gridTemplateColumns: cols }}>
        <div>
          {hours.map((h) => (
            <div key={h} className="tabular relative text-right text-[10px] text-faint md:text-[11px]" style={{ height: HOUR }}>
              <span className={`absolute right-1 text-[9.5px] whitespace-nowrap md:right-3 md:text-[11px] ${h === startHour ? 'top-1' : '-top-[7px]'}`}>{hourLabel(h, mobile)}</span>
            </div>
          ))}
        </div>

        {days.map((d) => (
          <div key={d} className={`relative border-l border-line ${d === today ? 'bg-mint-soft/40' : ''}`}>
            {hours.map((h, i) => (
              <div key={h} className={i ? 'border-t border-line/70' : ''} style={{ height: HOUR }} />
            ))}

            {layoutDay(items.filter((i) => i.session.weekday === d)).map(({ item, lane, lanes }, idx) => {
              const s = toMinutes(item.session.start_time)
              const e = toMinutes(item.session.end_time)
              const top = ((s - startHour * 60) / 60) * HOUR
              const height = ((e - s) / 60) * HOUR
              const t = tint(item.subject.color)
              const room = roomOf(item)
              const status = statusOf(item, now)
              const live = status === 'live'
              const Icon = iconFor(item.subject.icon)
              return (
                <button
                  key={item.session.id}
                  onClick={() => onSelect(item)}
                  className={`pressable animate-pop absolute flex flex-col overflow-hidden rounded-[8px] border text-left ${live ? 'z-[5]' : 'z-[1]'}`}
                  style={{
                    top: top + 1.5,
                    height: height - 3,
                    left: `calc(${(lane / lanes) * 100}% + 2px)`,
                    width: `calc(${100 / lanes}% - 4px)`,
                    background: t.background,
                    borderColor: live ? t.accent : t.borderColor,
                    boxShadow: live ? `0 0 0 1px ${t.accent}, var(--shadow-md)` : undefined,
                    color: t.color,
                    opacity: status === 'past' ? 0.5 : 1,
                    animationDelay: `${Math.min(idx, 6) * 30}ms`,
                  }}
                  aria-label={`${item.subject.name}, ${WEEKDAYS[d - 1]} de ${formatTime(item.session.start_time)} a ${formatTime(item.session.end_time)}${room ? `, salón ${room}` : ''}`}
                >
                  <span className={`absolute inset-y-0 left-0 ${mobile ? 'w-[2.5px]' : 'w-[3px]'}`} style={{ background: t.accent }} />
                  {mobile && lanes > 1 ? (
                    // Clases que se cruzan: columna muy angosta, solo el ícono (al tocar se ve todo)
                    <span className="flex h-full w-full justify-center pt-1.5 pl-[3px]">
                      <Icon className="size-3.5" strokeWidth={2.2} style={{ color: t.accent }} aria-hidden />
                    </span>
                  ) : mobile ? (
                    <span className="flex h-full min-h-0 w-full flex-col py-[5px] pr-[3px] pl-[5px]">
                      {packLines(item.subject.name, maxChars)
                        .slice(0, Math.max(1, Math.floor((height - 12 - (room ? 13 : 0)) / 12.2)))
                        .map((line, li) => (
                          <span key={li} className="block truncate text-[10px] leading-[12.2px] font-semibold tracking-[-0.02em]">
                            {line}
                          </span>
                        ))}
                      {room && height > 40 && (
                        <span className="mt-auto block truncate pt-0.5 text-[9.5px] leading-[12px] font-bold tracking-[-0.02em]" style={{ color: t.accent }}>
                          {room}
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="flex h-full min-h-0 w-full flex-col py-1.5 pr-2 pl-2.5">
                      <span className="flex items-start gap-1.5">
                        <Icon className="mt-[2px] size-3.5 shrink-0" strokeWidth={2} style={{ color: t.accent }} aria-hidden />
                        <span className="line-clamp-2 min-w-0 text-[12.5px] leading-[1.25] font-semibold hyphens-auto [overflow-wrap:anywhere]">{item.subject.name}</span>
                      </span>
                      <span className="tabular mt-0.5 block text-[11px] opacity-80">
                        {formatRange(item.session.start_time, item.session.end_time)}
                      </span>
                      {room && height > 58 && (
                        <span className="mt-auto flex items-center gap-1 truncate text-[11px] font-semibold" style={{ color: t.accent }}>
                          <MapPin className="size-3 shrink-0" aria-hidden />
                          {room}
                        </span>
                      )}
                    </span>
                  )}
                </button>
              )
            })}

            {showNow && d === today && <NowLine top={nowTop} innerRef={nowRef} />}
          </div>
        ))}
      </div>
    </div>
  )
}

/* ─── Día ──────────────────────────────────────────────────── */

function DayView({
  items,
  days,
  now,
  day,
  onDay,
  onSelect,
}: {
  items: ClassItem[]
  days: number[]
  now: Date
  day: number
  onDay: (d: number) => void
  onSelect: (i: ClassItem) => void
}) {
  const mobile = useIsMobile()
  const today = todayWeekday(now)
  const dates = weekDates(now)
  const dayItems = items.filter((i) => i.session.weekday === day)
  const [dir, setDir] = useState<1 | -1>(1)
  const touch = useRef<{ x: number; y: number } | null>(null)

  const go = (d: number) => {
    if (d === day) return
    setDir(days.indexOf(d) > days.indexOf(day) ? 1 : -1)
    onDay(d)
  }
  const step = (delta: number) => {
    const i = days.indexOf(day) + delta
    if (i >= 0 && i < days.length) go(days[i])
  }

  const onTouchStart = (e: TouchEvent) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })
  const onTouchEnd = (e: TouchEvent) => {
    if (!touch.current) return
    const dx = e.changedTouches[0].clientX - touch.current.x
    const dy = e.changedTouches[0].clientY - touch.current.y
    touch.current = null
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) step(dx < 0 ? 1 : -1)
  }

  const HOUR = mobile ? 72 : 76
  const { startHour, endHour, hours } = hourRange(items)
  const nowMin = nowMinutes(now)
  const showNow = day === today && nowMin >= startHour * 60 && nowMin <= endHour * 60
  const nowRef = useRef<HTMLDivElement>(null)
  useScrollIntoView(nowRef, showNow)

  return (
    <div>
      {/* Días */}
      <div className="mb-4 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
        {days.map((d) => {
          const selected = d === day
          const count = items.filter((i) => i.session.weekday === d).length
          return (
            <button
              key={d}
              onClick={() => go(d)}
              aria-pressed={selected}
              aria-label={`${WEEKDAYS[d - 1]}, ${count} ${count === 1 ? 'clase' : 'clases'}`}
              className={`pressable flex flex-col items-center gap-0.5 rounded-[12px] py-2.5 select-none ${
                selected ? 'bg-brand text-white shadow-sm' : 'bg-surface text-ink-2 ring-1 ring-line'
              }`}
            >
              <span className={`text-[11px] font-semibold ${selected ? 'text-white/70' : d === today ? 'text-brand' : 'text-muted'}`}>{WEEKDAYS_SHORT[d - 1]}</span>
              <span className="tabular text-[16px] font-semibold">{dates[d - 1]}</span>
              <span className="flex h-1 gap-0.5">
                {Array.from({ length: Math.min(count, 4) }, (_, i) => (
                  <span key={i} className={`size-1 rounded-full ${selected ? 'bg-mint' : 'bg-line-strong'}`} />
                ))}
              </span>
            </button>
          )
        })}
      </div>

      <div className="mb-3 flex items-baseline justify-between gap-3 px-0.5">
        <p className="text-[17px] font-semibold tracking-[-0.01em]">
          {WEEKDAYS[day - 1]}
          {day === today && <span className="ml-1.5 font-normal text-muted">· hoy</span>}
        </p>
        <p className="text-[13px] text-muted">{dayItems.length ? `${dayItems.length} ${dayItems.length === 1 ? 'clase' : 'clases'}` : 'Libre'}</p>
      </div>

      {/* Línea de tiempo: se desliza con el dedo para cambiar de día */}
      <div onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} className="touch-pan-y">
        <div key={day} className={dir === 1 ? 'animate-slide-left' : 'animate-slide-right'}>
          {dayItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line-strong bg-surface/60 px-6 py-14 text-center">
              <p className="font-semibold text-ink">Sin clases este día</p>
              <p className="mt-1 text-sm text-muted">{mobile ? 'Desliza para ver otros días.' : 'Escoge otro día arriba.'}</p>
            </div>
          ) : (
            <div className="relative grid rounded-xl border border-line bg-surface shadow-xs" style={{ gridTemplateColumns: `${mobile ? 50 : 64}px 1fr` }}>
              <div>
                {hours.map((h) => (
                  <div key={h} className="tabular relative text-right text-[11px] text-faint" style={{ height: HOUR }}>
                    <span className={`absolute right-2 whitespace-nowrap md:right-3 ${h === startHour ? 'top-1' : '-top-[7px]'}`}>{hourLabel(h)}</span>
                  </div>
                ))}
              </div>
              <div className={`relative overflow-hidden rounded-r-xl border-l border-line ${day === today ? 'bg-mint-soft/30' : ''}`}>
                {hours.map((h, i) => (
                  <div key={h} className={i ? 'border-t border-line/70' : ''} style={{ height: HOUR }} />
                ))}
                {layoutDay(dayItems).map(({ item, lane, lanes }, idx) => {
                  const s = toMinutes(item.session.start_time)
                  const e = toMinutes(item.session.end_time)
                  const top = ((s - startHour * 60) / 60) * HOUR
                  const height = ((e - s) / 60) * HOUR
                  const t = tint(item.subject.color)
                  const room = roomOf(item)
                  const status = statusOf(item, now)
                  const live = status === 'live'
                  // Clases que se cruzan: columnas angostas, se muestra solo lo esencial
                  const narrow = lanes > 1
                  return (
                    <button
                      key={item.session.id}
                      onClick={() => onSelect(item)}
                      className="pressable animate-enter absolute z-[1] overflow-hidden rounded-[12px] border text-left"
                      style={{
                        top: top + 2,
                        height: height - 4,
                        left: `calc(${(lane / lanes) * 100}% + 4px)`,
                        width: `calc(${100 / lanes}% - 8px)`,
                        background: t.background,
                        borderColor: live ? t.accent : t.borderColor,
                        boxShadow: live ? `0 0 0 1px ${t.accent}, var(--shadow-md)` : undefined,
                        color: t.color,
                        opacity: status === 'past' ? 0.55 : 1,
                        animationDelay: `${idx * 40}ms`,
                      }}
                    >
                      <span className="absolute inset-y-0 left-0 w-1" style={{ background: t.accent }} />
                      <span className={`flex h-full ${narrow ? 'gap-2 py-2 pr-2 pl-3' : 'gap-3 py-2.5 pr-3 pl-3.5'}`}>
                        {!narrow && <SubjectIcon subject={item.subject} size={height > 90 ? 'md' : 'sm'} className="bg-surface/70!" />}
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="flex items-start justify-between gap-2">
                            <span
                              lang="es"
                              className={`leading-snug font-semibold hyphens-auto [overflow-wrap:anywhere] ${narrow ? 'text-[14px]' : 'text-[15px]'} ${
                                height > 150 && narrow ? 'line-clamp-3' : height > 120 ? 'line-clamp-2' : 'line-clamp-1'
                              }`}
                            >
                              {item.subject.name}
                            </span>
                            {live && !narrow && (
                              <span className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold text-white" style={{ background: t.accent }}>
                                Ahora
                              </span>
                            )}
                          </span>
                          <span className={`tabular mt-0.5 truncate opacity-80 ${narrow ? 'text-[12px]' : 'text-[13px]'}`}>
                            {narrow ? `${clock(item.session.start_time)} – ${clock(item.session.end_time)}` : formatRange(item.session.start_time, item.session.end_time)}
                          </span>
                          {(room || item.subject.professor) && height > 80 && (
                            <span className={`mt-auto flex min-w-0 items-center gap-3 pt-1 ${narrow ? 'text-[12px]' : 'text-[13px]'}`}>
                              {room && (
                                <span className="flex min-w-0 items-center gap-1 font-bold" style={{ color: t.accent }}>
                                  <MapPin className="size-3.5 shrink-0" aria-hidden />
                                  <span className="truncate">{room}</span>
                                </span>
                              )}
                              {item.subject.professor && !narrow && (!room || room.length < 14) && <span className="min-w-0 truncate opacity-75">{item.subject.professor}</span>}
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                  )
                })}
                {showNow && <NowLine top={((nowMin - startHour * 60) / 60) * HOUR} innerRef={nowRef} />}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/* ─── Estado en vivo (arriba del horario) ─────────────────── */

function Dot({ color, pulse }: { color: string; pulse?: boolean }) {
  return <span className={`size-2 shrink-0 rounded-full ${pulse ? 'animate-shimmer' : ''}`} style={{ background: color }} />
}

function LiveStatus({ items, now }: { items: ClassItem[]; now: Date }) {
  const today = todayWeekday(now)
  const m = nowMinutes(now)
  const todays = items.filter((i) => i.session.weekday === today)
  const live = todays.find((i) => statusOf(i, now) === 'live')
  const next = todays.find((i) => toMinutes(i.session.start_time) > m)

  if (live) {
    const room = roomOf(live)
    return (
      <span className="flex min-w-0 items-center gap-2">
        <Dot color={live.subject.color} pulse />
        <span className="truncate">
          <b className="font-semibold text-ink">{live.subject.name}</b>
          {room && <> · {room}</>} · termina {inTime(toMinutes(live.session.end_time) - m)}
        </span>
      </span>
    )
  }
  if (next) {
    const room = roomOf(next)
    return (
      <span className="flex min-w-0 items-center gap-2">
        <Dot color={next.subject.color} />
        <span className="truncate">
          Sigue <b className="font-semibold text-ink">{next.subject.name}</b>
          {room && <> · {room}</>} · {inTime(toMinutes(next.session.start_time) - m)}
        </span>
      </span>
    )
  }
  return <span>{todays.length ? 'Terminaste las clases de hoy' : 'Hoy no tienes clases'}</span>
}

/* ─── Página ──────────────────────────────────────────────── */

export function Schedule() {
  const { active, loading: loadingSem } = useSemesters()
  const { subjects, sessions, loading, error } = useSemesterData(active?.id)
  const now = useNow()
  const navigate = useNavigate()
  const [view, setView] = useState<'semana' | 'dia'>('semana')
  const [day, setDay] = useState<number | null>(null)
  const [selected, setSelected] = useState<ClassItem | null>(null)

  if (loadingSem || loading) {
    return (
      <>
        <Toolbar />
        <Skeleton className="h-[620px] rounded-xl" />
      </>
    )
  }

  if (!active || subjects.length === 0) {
    return (
      <EmptyState
        icon={active ? BookOpen : GraduationCap}
        title={active ? 'Tu semana está vacía' : 'Primero, un semestre'}
        text={active ? 'Agrega tus materias con sus días y horas y aquí verás tu semana.' : 'Tu horario se arma con las materias de tu semestre.'}
        action={
          <Link to={active ? '/planner/materias' : '/planner/semestre'}>
            <Button>{active ? 'Agregar materias' : 'Crear semestre'}</Button>
          </Link>
        }
      />
    )
  }

  const items = joinSessions(sessions, subjects)
  const days = [1, 2, 3, 4, 5, ...(items.some((i) => i.session.weekday === 6) ? [6] : []), ...(items.some((i) => i.session.weekday === 7) ? [7] : [])]
  const today = todayWeekday(now)
  const currentDay = day && days.includes(day) ? day : days.includes(today) ? today : days[0]

  return (
    <>
      <Toolbar
        action={
          <Segmented
            label="Vista del horario"
            value={view}
            onChange={setView}
            options={[
              { value: 'semana', label: 'Semana' },
              { value: 'dia', label: 'Día' },
            ]}
          />
        }
      >
        <LiveStatus items={items} now={now} />
      </Toolbar>
      <ErrorNote message={error} />

      <div key={view} className={view === 'dia' ? 'animate-slide-left' : 'animate-slide-right'}>
        {view === 'dia' ? (
          <DayView items={items} days={days} now={now} day={currentDay} onDay={setDay} onSelect={setSelected} />
        ) : (
          <WeekGrid
            items={items}
            days={days}
            now={now}
            onSelect={setSelected}
            onPickDay={(d) => {
              setDay(d)
              setView('dia')
            }}
          />
        )}
      </div>

      <Sheet open={!!selected} onClose={() => setSelected(null)} title={selected?.subject.name ?? ''}>
        {selected && <ClassDetail item={selected} all={items} now={now} onEdit={() => navigate(`/planner/materias?editar=${selected.subject.id}`)} />}
      </Sheet>
    </>
  )
}

function ClassDetail({ item, all, now, onEdit }: { item: ClassItem; all: ClassItem[]; now: Date; onEdit: () => void }) {
  const t = tint(item.subject.color)
  const room = roomOf(item)
  const status = statusOf(item, now)
  const m = nowMinutes(now)
  const s = toMinutes(item.session.start_time)
  const e = toMinutes(item.session.end_time)
  const offset = (item.session.weekday - todayWeekday(now) + 7) % 7

  const when =
    status === 'live'
      ? `En curso · termina ${inTime(e - m)}`
      : status === 'soon'
        ? `Hoy · empieza ${inTime(s - m)}`
        : status === 'past'
          ? 'Hoy · ya terminó'
          : `${dayLabel(offset, item.session.weekday)} a las ${formatTime(item.session.start_time)}`
  const progress = status === 'live' ? (m - s) / (e - s) : 0
  const siblings = all.filter((i) => i.subject.id === item.subject.id && i.session.id !== item.session.id)

  return (
    <>
      <div className="rounded-xl border p-4" style={{ background: t.background, borderColor: t.borderColor }}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[12px] font-semibold tracking-wide uppercase" style={{ color: t.accent }}>
              Salón
            </p>
            <p className={`mt-0.5 line-clamp-2 leading-tight font-semibold tracking-[-0.02em] [overflow-wrap:anywhere] ${(room ?? '').length > 12 ? 'text-[22px]' : 'text-[30px]'}`} style={{ color: t.color }}>
              {room ?? 'Sin salón'}
            </p>
          </div>
          <SubjectIcon subject={item.subject} size="lg" className="bg-surface/70!" />
        </div>
        <p className="mt-3 text-[14px] font-medium" style={{ color: t.color }}>
          {when}
        </p>
        {status === 'live' && (
          <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-surface/70">
            <div className="h-full rounded-full" style={{ width: `${progress * 100}%`, background: t.accent }} />
          </div>
        )}
      </div>

      <dl className="mt-5 space-y-3.5 text-[15px] leading-snug">
        <div className="flex items-start gap-3">
          <Clock className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
          <dt className="sr-only">Horario</dt>
          <dd className="tabular">
            {WEEKDAYS[item.session.weekday - 1]}, {formatRange(item.session.start_time, item.session.end_time)}
            <span className="text-muted"> · {formatDuration(e - s)}</span>
          </dd>
        </div>
        {item.subject.professor && (
          <div className="flex items-start gap-3">
            <User className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
            <dt className="sr-only">Profesor</dt>
            <dd>{item.subject.professor}</dd>
          </div>
        )}
        {item.subject.credits != null && (
          <div className="flex items-start gap-3">
            <GraduationCap className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
            <dt className="sr-only">Créditos</dt>
            <dd>
              {item.subject.credits} {item.subject.credits === 1 ? 'crédito' : 'créditos'}
            </dd>
          </div>
        )}
      </dl>

      {siblings.length > 0 && (
        <div className="mt-5">
          <p className="mb-2 text-[13px] font-medium text-muted">También esta semana</p>
          <div className="flex flex-wrap gap-1.5">
            {siblings.map((i) => (
              <span key={i.session.id} className="tabular rounded-md bg-sunken px-2.5 py-1.5 text-[13px] font-medium text-ink-2">
                {WEEKDAYS_SHORT[i.session.weekday - 1]} {formatTime(i.session.start_time)}
                {roomOf(i) && roomOf(i) !== room && <span className="text-muted"> · {roomOf(i)}</span>}
              </span>
            ))}
          </div>
        </div>
      )}

      <Button variant="secondary" icon={Pencil} size="lg" className="mt-6 w-full" onClick={onEdit}>
        Editar materia
      </Button>
    </>
  )
}
