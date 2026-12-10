import { BookOpen, Clock, GraduationCap, MapPin, Pencil, User } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ClassList, joinSessions, roomOf, type ClassItem } from '../components/ClassList'
import { Button, EmptyState, ErrorNote, PageHeader, Segmented, Sheet, Skeleton } from '../components/ui'
import { tint } from '../lib/colors'
import { useSemesters } from '../lib/semester'
import { formatTime, nowMinutes, todayWeekday, toMinutes, WEEKDAYS, WEEKDAYS_SHORT } from '../lib/time'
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

function WeekGrid({ items, days, now, onSelect }: { items: ClassItem[]; days: number[]; now: Date; onSelect: (i: ClassItem) => void }) {
  const mobile = useIsMobile()
  const HOUR = mobile ? 54 : 60
  const today = todayWeekday(now)
  const dates = weekDates(now)
  const nowMin = nowMinutes(now)

  const startHour = Math.min(7, ...items.map((i) => Math.floor(toMinutes(i.session.start_time) / 60)))
  const endHour = Math.max(18, ...items.map((i) => Math.ceil(toMinutes(i.session.end_time) / 60)))
  const hours = Array.from({ length: endHour - startHour }, (_, i) => startHour + i)
  const showNow = days.includes(today) && nowMin >= startHour * 60 && nowMin <= endHour * 60
  const nowTop = ((nowMin - startHour * 60) / 60) * HOUR
  const cols = `${mobile ? 34 : 56}px repeat(${days.length}, minmax(0, 1fr))`

  return (
    <div className="animate-enter rounded-xl border border-line bg-surface shadow-xs">
      {/* Encabezado de días */}
      <div className="sticky top-[calc(env(safe-area-inset-top)+56px)] z-20 grid rounded-t-xl border-b border-line bg-surface/95 backdrop-blur lg:top-0" style={{ gridTemplateColumns: cols }}>
        <div />
        {days.map((d) => {
          const isToday = d === today
          return (
            <div key={d} className="flex flex-col items-center gap-1 py-2.5 md:flex-row md:justify-center md:gap-2 md:py-3.5">
              <span className={`text-[11px] font-medium md:text-[13px] ${isToday ? 'text-brand' : 'text-muted'}`}>
                {mobile ? WEEKDAYS_SHORT[d - 1] : WEEKDAYS[d - 1]}
              </span>
              <span
                className={`tabular inline-flex size-6 items-center justify-center rounded-full text-[12px] font-semibold md:size-7 md:text-[13px] ${
                  isToday ? 'bg-brand text-white' : 'text-ink'
                }`}
              >
                {dates[d - 1]}
              </span>
            </div>
          )
        })}
      </div>

      {/* Cuadrícula */}
      <div className="relative grid overflow-hidden rounded-b-xl" style={{ gridTemplateColumns: cols }}>
        <div>
          {hours.map((h) => (
            <div key={h} className="tabular relative pr-1.5 text-right text-[10px] text-faint md:pr-3 md:text-[11px]" style={{ height: HOUR }}>
              {h !== startHour && <span className="absolute -top-[7px] right-1.5 md:right-3">{h}:00</span>}
            </div>
          ))}
        </div>

        {days.map((d) => (
          <div key={d} className={`relative border-l border-line ${d === today ? 'bg-mint-soft/35' : ''}`}>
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
              return (
                <button
                  key={item.session.id}
                  onClick={() => onSelect(item)}
                  className="pressable animate-pop absolute overflow-hidden rounded-[7px] border text-left md:rounded-md"
                  style={{
                    top: top + 1.5,
                    height: height - 3,
                    left: `calc(${(lane / lanes) * 100}% + 2px)`,
                    width: `calc(${100 / lanes}% - 4px)`,
                    background: t.background,
                    borderColor: t.borderColor,
                    color: t.color,
                    animationDelay: `${idx * 30}ms`,
                  }}
                  aria-label={`${item.subject.name}, ${WEEKDAYS[d - 1]} de ${formatTime(item.session.start_time)} a ${formatTime(item.session.end_time)}`}
                >
                  <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: t.accent }} />
                  <span className="block py-1 pr-0.5 pl-[6px] md:py-1.5 md:pr-2 md:pl-2.5">
                    <span className={`block leading-[1.2] font-semibold ${mobile ? 'line-clamp-4 text-[10px] hyphens-auto [overflow-wrap:anywhere]' : 'line-clamp-2 text-[12.5px]'}`}>{item.subject.name}</span>
                    {!mobile && (
                      <span className="tabular mt-0.5 block text-[11px] opacity-80">
                        {formatTime(item.session.start_time)} – {formatTime(item.session.end_time)}
                      </span>
                    )}
                    {!mobile && height > 64 && room && <span className="mt-0.5 block truncate text-[11px] opacity-70">{room}</span>}
                  </span>
                </button>
              )
            })}

            {showNow && d === today && (
              <div className="pointer-events-none absolute inset-x-0 z-10" style={{ top: nowTop }} aria-hidden>
                <div className="absolute -top-[4px] -left-[4px] size-2 rounded-full bg-gold" />
                <div className="h-[2px] bg-gold" />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

function DayView({ items, days, now, onSelect }: { items: ClassItem[]; days: number[]; now: Date; onSelect: (i: ClassItem) => void }) {
  const today = todayWeekday(now)
  const [day, setDay] = useState(days.includes(today) ? today : days[0])
  const dates = weekDates(now)
  const dayItems = items.filter((i) => i.session.weekday === day)

  return (
    <div>
      <div className="mb-5 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
        {days.map((d) => {
          const selected = d === day
          const has = items.some((i) => i.session.weekday === d)
          return (
            <button
              key={d}
              onClick={() => setDay(d)}
              aria-pressed={selected}
              className={`pressable flex flex-col items-center gap-0.5 rounded-lg py-2.5 ${selected ? 'bg-brand text-white shadow-xs' : 'bg-surface text-ink-2 ring-1 ring-line'}`}
            >
              <span className={`text-[11px] font-medium ${selected ? 'text-white/70' : d === today ? 'text-brand' : 'text-muted'}`}>{WEEKDAYS_SHORT[d - 1]}</span>
              <span className="tabular text-[15px] font-semibold">{dates[d - 1]}</span>
              <span className={`size-1 rounded-full ${has ? (selected ? 'bg-mint' : 'bg-line-strong') : 'bg-transparent'}`} />
            </button>
          )
        })}
      </div>
      <p className="mb-3 text-[15px] font-semibold">
        {WEEKDAYS[day - 1]}
        {day === today && <span className="ml-1.5 font-normal text-muted">· hoy</span>}
      </p>
      <div key={day}>
        {dayItems.length ? (
          <ClassList items={dayItems} now={day === today ? now : undefined} onSelect={onSelect} />
        ) : (
          <div className="animate-fade rounded-xl border border-dashed border-line-strong px-6 py-10 text-center text-sm text-muted">Sin clases este día</div>
        )}
      </div>
    </div>
  )
}

export function Schedule() {
  const { active, loading: loadingSem } = useSemesters()
  const { subjects, sessions, loading, error } = useSemesterData(active?.id)
  const mobile = useIsMobile()
  const now = useNow()
  const navigate = useNavigate()
  const [view, setView] = useState<'semana' | 'dia'>('semana')
  const [selected, setSelected] = useState<ClassItem | null>(null)

  if (loadingSem || loading) {
    return (
      <>
        <PageHeader title="Horario" />
        <Skeleton className="h-[560px] rounded-xl" />
      </>
    )
  }

  if (!active || subjects.length === 0) {
    return (
      <>
        <PageHeader title="Horario" />
        <EmptyState
          icon={active ? BookOpen : GraduationCap}
          title={active ? 'Tu semana está vacía' : 'Primero, un semestre'}
          text={active ? 'Agrega tus materias con sus días y horas y aquí verás tu semana.' : 'Tu horario se arma con las materias de tu semestre.'}
          action={
            <Link to={active ? '/materias' : '/semestres'}>
              <Button>{active ? 'Agregar materias' : 'Crear semestre'}</Button>
            </Link>
          }
        />
      </>
    )
  }

  const items = joinSessions(sessions, subjects)
  const days = [1, 2, 3, 4, 5, ...(items.some((i) => i.session.weekday === 6) ? [6] : []), ...(items.some((i) => i.session.weekday === 7) ? [7] : [])]
  const showDay = mobile && view === 'dia'

  return (
    <>
      <PageHeader
        title="Horario"
        subtitle={active.name}
        action={
          mobile && (
            <Segmented
              label="Vista del horario"
              value={view}
              onChange={setView}
              options={[
                { value: 'semana', label: 'Semana' },
                { value: 'dia', label: 'Día' },
              ]}
            />
          )
        }
      />
      <ErrorNote message={error} />

      {showDay ? (
        <DayView items={items} days={days} now={now} onSelect={setSelected} />
      ) : (
        <WeekGrid items={items} days={days} now={now} onSelect={setSelected} />
      )}

      <Sheet open={!!selected} onClose={() => setSelected(null)} title={selected?.subject.name ?? ''}>
        {selected && (
          <>
            <dl className="space-y-3.5 text-sm">
              <div className="flex items-center gap-3">
                <Clock className="size-4 text-muted" aria-hidden />
                <dt className="sr-only">Horario</dt>
                <dd className="tabular">
                  {WEEKDAYS[selected.session.weekday - 1]}, {formatTime(selected.session.start_time)} – {formatTime(selected.session.end_time)}
                </dd>
              </div>
              {roomOf(selected) && (
                <div className="flex items-center gap-3">
                  <MapPin className="size-4 text-muted" aria-hidden />
                  <dt className="sr-only">Salón</dt>
                  <dd>{roomOf(selected)}</dd>
                </div>
              )}
              {selected.subject.professor && (
                <div className="flex items-center gap-3">
                  <User className="size-4 text-muted" aria-hidden />
                  <dt className="sr-only">Profesor</dt>
                  <dd>{selected.subject.professor}</dd>
                </div>
              )}
            </dl>
            <div className="mt-6 flex items-center gap-2 rounded-lg px-3 py-2.5" style={{ background: tint(selected.subject.color).background }}>
              <span className="size-2.5 rounded-full" style={{ background: selected.subject.color }} />
              <span className="text-[13px] font-medium" style={{ color: tint(selected.subject.color).color }}>
                {selected.subject.credits != null ? `${selected.subject.credits} créditos` : 'Materia'}
              </span>
            </div>
            <Button variant="secondary" icon={Pencil} className="mt-6 w-full" onClick={() => navigate(`/materias?editar=${selected.subject.id}`)}>
              Editar materia
            </Button>
          </>
        )}
      </Sheet>
    </>
  )
}
