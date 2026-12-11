import { AlertTriangle, Check, ChevronDown, MapPin, Plus, Trash2, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { nextColor, SUBJECT_COLORS, tint } from '../lib/colors'
import { db } from '../lib/db'
import { iconFor, SUBJECT_ICONS, SubjectIcon } from '../lib/icons'
import { addMinutes, formatDays, formatDuration } from '../lib/schedule'
import { toMinutes, WEEKDAYS } from '../lib/time'
import type { ClassSession, Subject } from '../lib/types'
import { Button, ErrorNote, Field, IconButton, Input, Sheet, SheetActions } from './ui'

/* ─── Bloques de horario ──────────────────────────────────────
   Un bloque = mismos horarios en uno o varios días
   (p. ej. lunes y miércoles de 8:00 a 9:20 a. m.). Al guardar se
   convierte en una clase por cada día.                         */

interface Block {
  key: string
  days: number[]
  start: string
  end: string
  room: string
  showRoom: boolean
  /** id de la clase ya guardada para cada día */
  ids: Record<number, string>
}

const DEFAULT_DURATION = 80 // 1 h 20

let counter = 0
const newKey = () => `b${++counter}`

function emptyBlock(prev?: Block): Block {
  const start = prev?.start ?? '08:00'
  return { key: newKey(), days: [], start, end: prev?.end ?? addMinutes(start, DEFAULT_DURATION), room: '', showRoom: false, ids: {} }
}

function toBlocks(sessions: ClassSession[]): Block[] {
  const map = new Map<string, Block>()
  const sorted = [...sessions].sort((a, b) => a.weekday - b.weekday || toMinutes(a.start_time) - toMinutes(b.start_time))
  for (const s of sorted) {
    const start = s.start_time.slice(0, 5)
    const end = s.end_time.slice(0, 5)
    const room = s.room ?? ''
    const k = `${start}|${end}|${room}`
    let b = map.get(k)
    if (!b) {
      b = { key: newKey(), days: [], start, end, room, showRoom: !!room, ids: {} }
      map.set(k, b)
    }
    if (!b.days.includes(s.weekday)) {
      b.days.push(s.weekday)
      b.ids[s.weekday] = s.id
    }
  }
  return [...map.values()]
}

/** "14:00" → "2:00 p. m." */
function format12(t: string) {
  const [h, m] = t.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'a. m.' : 'p. m.'}`
}

/** Sugiere un ícono a partir del nombre mientras la persona no escoja uno */
const HINTS: [RegExp, string][] = [
  [/finanz|inversi|banca|bolsa/i, 'trending'],
  [/contab|costos|tribut/i, 'wallet'],
  [/c[aá]lculo|matem|[aá]lgebra|ecuacion/i, 'sigma'],
  [/estad[ií]st|probabil|econometr/i, 'chart-pie'],
  [/mercad|marketing|publicidad|marca/i, 'megaphone'],
  [/econom|macro|micro/i, 'landmark'],
  [/derecho|legal|constituc/i, 'scale'],
  [/program|software|algoritm|computa/i, 'code'],
  [/datos|anal[ií]tica|base/i, 'database'],
  [/f[ií]sica/i, 'atom'],
  [/qu[ií]mica/i, 'flask'],
  [/biolog|gen[eé]t/i, 'dna'],
  [/psicolog|mente|neuro/i, 'brain'],
  [/ingl[eé]s|franc[eé]s|alem[aá]n|idioma|lengua/i, 'languages'],
  [/escritura|literat|redacci/i, 'feather'],
  [/negoci|estrateg|gerencia|administra|empresa/i, 'briefcase'],
  [/liderazgo|organizacion|talento|humano/i, 'users'],
  [/dise[nñ]o/i, 'compass'],
  [/arte|pintura/i, 'palette'],
  [/m[uú]sica/i, 'music'],
  [/medicina|cl[ií]nica/i, 'stethoscope'],
  [/salud|anatom/i, 'heart-pulse'],
  [/arquitect/i, 'building'],
  [/ambient|ecolog|sostenib/i, 'leaf'],
  [/emprend|innova/i, 'rocket'],
  [/comunicaci|periodis/i, 'newspaper'],
  [/global|internacional|pol[ií]tica/i, 'globe'],
]
const suggestIcon = (name: string) => HINTS.find(([re]) => re.test(name))?.[1] ?? 'book'

const DAY_LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const WEEK_DAYS = [1, 2, 3, 4, 5] // de lunes a viernes

export function SubjectForm({
  open,
  subject,
  semesterId,
  subjects,
  sessions,
  onClose,
  onSaved,
  onDelete,
}: {
  open: boolean
  subject: Subject | null
  semesterId: string
  subjects: Subject[]
  sessions: ClassSession[]
  onClose: () => void
  onSaved: () => Promise<void>
  onDelete: (s: Subject) => void
}) {
  const [name, setName] = useState('')
  const [color, setColor] = useState(SUBJECT_COLORS[0])
  const [icon, setIcon] = useState<string | null>(null)
  const [pickingIcon, setPickingIcon] = useState(false)
  const [professor, setProfessor] = useState('')
  const [room, setRoom] = useState('')
  const [credits, setCredits] = useState('')
  const [blocks, setBlocks] = useState<Block[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastKey, setLastKey] = useState<string | null>(null)

  const existing = subject ? sessions.filter((c) => c.subject_id === subject.id) : []

  // Rellenar el formulario cada vez que se abre
  const formKey = open ? subject?.id ?? 'new' : null
  if (formKey !== lastKey) {
    setLastKey(formKey)
    if (open) {
      setName(subject?.name ?? '')
      setColor(subject?.color ?? nextColor(subjects.map((s) => s.color)))
      setIcon(subject?.icon ?? null)
      setPickingIcon(false)
      setProfessor(subject?.professor ?? '')
      setRoom(subject?.room ?? '')
      setCredits(subject?.credits != null ? String(subject.credits) : '')
      const b = toBlocks(existing)
      setBlocks(b.length ? b : [emptyBlock()])
      setError(null)
    }
  }

  const shownIcon = icon ?? suggestIcon(name)
  const patch = (k: string, p: Partial<Block>) => setBlocks((bs) => bs.map((b) => (b.key === k ? { ...b, ...p } : b)))

  // Al mover la hora de inicio, la de fin se mueve igual (se mantiene la duración)
  const setStart = (b: Block, start: string) => {
    const dur = toMinutes(b.end) - toMinutes(b.start)
    patch(b.key, { start, end: addMinutes(start, dur > 0 ? dur : DEFAULT_DURATION) })
  }

  const toggleDay = (b: Block, d: number) => patch(b.key, { days: b.days.includes(d) ? b.days.filter((x) => x !== d) : [...b.days, d] })

  // Clases de otras materias que se cruzan con las de esta
  const others = sessions.filter((c) => c.subject_id !== subject?.id)
  const clashes: string[] = []
  for (const b of blocks) {
    for (const d of b.days) {
      const hit = others.find((o) => o.weekday === d && toMinutes(o.start_time) < toMinutes(b.end) && toMinutes(o.end_time) > toMinutes(b.start))
      const other = hit && subjects.find((s) => s.id === hit.subject_id)
      if (other) clashes.push(`${other.name} el ${WEEKDAYS[d - 1].toLowerCase()}`)
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const used = blocks.filter((b) => b.days.length || blocks.length > 1)
    const noDays = used.find((b) => b.days.length === 0)
    if (noDays) {
      setError('Escoge al menos un día en cada horario, o quita el que no uses.')
      return
    }
    const bad = used.find((b) => toMinutes(b.end) <= toMinutes(b.start))
    if (bad) {
      setError(`Revisa el horario de ${formatDays(bad.days, true).toLowerCase()}: la hora de fin debe ser después de la de inicio.`)
      return
    }
    const creditsNum = credits.trim() === '' ? null : Number(credits)
    if (creditsNum != null && (!Number.isInteger(creditsNum) || creditsNum < 0 || creditsNum > 30)) {
      setError('Los créditos deben ser un número entero entre 0 y 30.')
      return
    }

    setBusy(true)
    setError(null)
    try {
      const values = {
        semester_id: semesterId,
        name: name.trim(),
        color,
        icon: shownIcon,
        professor: professor.trim() || null,
        room: room.trim() || null,
        credits: creditsNum,
      }
      const saved = subject ? await db.update('subjects', subject.id, values) : await db.insert('subjects', values)

      // Sincronizar las clases: cada día de cada bloque es una clase
      const kept = new Set<string>()
      for (const b of used) {
        for (const d of b.days) {
          const row = { subject_id: saved.id, weekday: d, start_time: b.start, end_time: b.end, room: (b.showRoom && b.room.trim()) || null }
          const id = b.ids[d]
          const old = id ? existing.find((o) => o.id === id) : undefined
          if (old) {
            kept.add(old.id)
            const changed = old.start_time.slice(0, 5) !== row.start_time || old.end_time.slice(0, 5) !== row.end_time || (old.room ?? null) !== row.room
            if (changed) await db.update('class_sessions', old.id, row)
          } else {
            await db.insert('class_sessions', row)
          }
        }
      }
      for (const old of existing) if (!kept.has(old.id)) await db.remove('class_sessions', old.id)

      await onSaved()
      toast.success(subject ? 'Cambios guardados' : 'Materia agregada', { description: values.name })
      onClose()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={subject ? 'Editar materia' : 'Nueva materia'}>
      <form onSubmit={submit} className="space-y-7">
        {/* ── Nombre, ícono y color ── */}
        <section className="space-y-5">
          <div className="flex items-start gap-3.5">
            <button
              type="button"
              onClick={() => setPickingIcon((v) => !v)}
              aria-expanded={pickingIcon}
              className="pressable group flex shrink-0 flex-col items-center gap-1.5"
            >
              <SubjectIcon subject={{ icon: shownIcon, color }} size="xl" className="transition-colors duration-200" />
              <span className="flex items-center gap-0.5 text-[11.5px] font-semibold text-muted group-hover:text-brand">
                Cambiar ícono
                <ChevronDown className={`size-3 transition-transform duration-200 ${pickingIcon ? 'rotate-180' : ''}`} aria-hidden />
              </span>
            </button>
            <Field label="Nombre" className="min-w-0 flex-1">
              <Input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Finanzas corporativas" />
            </Field>
          </div>

          {pickingIcon && (
            <div className="animate-enter rounded-xl border border-line bg-bg/70 p-2.5">
              <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-10" role="radiogroup" aria-label="Ícono de la materia">
                {SUBJECT_ICONS.map(({ key, label }) => {
                  const Icon = iconFor(key)
                  const on = shownIcon === key
                  return (
                    <button
                      key={key}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      aria-label={label}
                      title={label}
                      onClick={() => {
                        setIcon(key)
                        setPickingIcon(false)
                      }}
                      className="pressable flex aspect-square items-center justify-center rounded-[10px]"
                      style={{
                        color,
                        background: on ? tint(color).background : 'var(--color-surface)',
                        boxShadow: on ? `inset 0 0 0 1.5px ${color}` : undefined,
                      }}
                    >
                      <Icon className="size-[18px]" strokeWidth={on ? 2.1 : 1.8} aria-hidden />
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          <div>
            <Label>Color</Label>
            <div className="grid grid-cols-10 gap-2 sm:flex sm:flex-wrap sm:gap-2.5" role="radiogroup" aria-label="Color de la materia">
              {SUBJECT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={color === c}
                  aria-label={`Color ${c}`}
                  onClick={() => setColor(c)}
                  className="pressable relative flex aspect-square w-full items-center justify-center rounded-full sm:size-8"
                  style={{ background: c, boxShadow: color === c ? `0 0 0 2px var(--color-surface), 0 0 0 4px ${c}` : undefined }}
                >
                  {color === c && <Check className="animate-pop size-4 text-white" strokeWidth={3} aria-hidden />}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* ── Detalles ── */}
        <section>
          <Label>Detalles</Label>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_1fr_110px]">
            <Field label="Profesor(a)" className="col-span-2 sm:col-span-1">
              <Input value={professor} onChange={(e) => setProfessor(e.target.value)} placeholder="Opcional" autoComplete="off" />
            </Field>
            <Field label="Salón">
              <Input value={room} onChange={(e) => setRoom(e.target.value)} placeholder="Ej. ML-517" autoComplete="off" />
            </Field>
            <Field label="Créditos">
              <Input type="number" inputMode="numeric" min={0} max={30} value={credits} onChange={(e) => setCredits(e.target.value)} placeholder="—" />
            </Field>
          </div>
        </section>

        {/* ── Horario ── */}
        <section>
          <Label hint="Escoge los días y la hora de inicio. La de fin se pone sola y la puedes cambiar.">Horario</Label>
          <div className="space-y-3">
            {blocks.map((b, i) => (
              <BlockEditor
                key={b.key}
                block={b}
                index={i}
                canRemove={blocks.length > 1}
                defaultRoom={room}
                onToggleDay={(d) => toggleDay(b, d)}
                onStart={(s) => setStart(b, s)}
                onPatch={(p) => patch(b.key, p)}
                onRemove={() => setBlocks((bs) => bs.filter((x) => x.key !== b.key))}
              />
            ))}
            <button
              type="button"
              onClick={() => setBlocks((bs) => [...bs, emptyBlock(bs[bs.length - 1])])}
              className="pressable flex h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-line-strong text-sm font-medium text-ink-2 hover:border-mint hover:bg-mint-soft/50 hover:text-brand"
            >
              <Plus className="size-4" aria-hidden />
              Agregar otro horario
            </button>
            <p className="px-1 text-xs leading-relaxed text-muted">Úsalo si un día la clase es a otra hora (por ejemplo, el laboratorio).</p>
          </div>

          <WeekPreview blocks={blocks} color={color} others={others} />
          {clashes.length > 0 && (
            <p className="animate-fade mt-2.5 flex items-start gap-2 rounded-md bg-gold-soft px-3 py-2 text-[13px] text-ink-2">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-[#b4862f]" aria-hidden />
              Se cruza con {clashes.slice(0, 2).join(' y ')}
              {clashes.length > 2 ? ' y otras' : ''}.
            </p>
          )}
        </section>

        <ErrorNote message={error} />
        <SheetActions
          start={
            subject && (
              <Button type="button" variant="danger-ghost" icon={Trash2} onClick={() => onDelete(subject)}>
                Eliminar
              </Button>
            )
          }
        >
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={busy} disabled={!name.trim()}>
            Guardar
          </Button>
        </SheetActions>
      </form>
    </Sheet>
  )
}

function Label({ children, hint }: { children: string; hint?: string }) {
  return (
    <div className="mb-2.5">
      <span className="block text-[13px] font-semibold text-ink">{children}</span>
      {hint && <span className="mt-0.5 block text-xs text-muted">{hint}</span>}
    </div>
  )
}

/* ─── Selector de hora ────────────────────────────────────────
   Dos listas (hora y minutos). En el iPhone se abren como la
   ruedita del sistema; nada se escribe a mano.                 */

const selectClass =
  'h-11 appearance-none rounded-md border border-line bg-surface pr-7 pl-3 text-ink shadow-xs outline-none transition-[border-color,box-shadow] duration-150 hover:border-line-strong focus:border-mint focus:ring-4 focus:ring-mint/15 md:h-10 bg-[url("data:image/svg+xml,%3Csvg%20xmlns=\'http://www.w3.org/2000/svg\'%20width=\'14\'%20height=\'14\'%20fill=\'none\'%20stroke=\'%236a7d75\'%20stroke-width=\'2\'%20stroke-linecap=\'round\'%20stroke-linejoin=\'round\'%3E%3Cpath%20d=\'m3.5%205.5%203.5%203.5%203.5-3.5\'/%3E%3C/svg%3E")] bg-[position:right_8px_center] bg-no-repeat'

const HOURS = Array.from({ length: 24 }, (_, h) => h)
const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? 'a. m.' : 'p. m.'}`

function TimePicker({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const [h, m] = value.split(':').map(Number)
  const minutes = Array.from({ length: 12 }, (_, i) => i * 5)
  if (!minutes.includes(m)) minutes.push(m)
  minutes.sort((a, b) => a - b)
  const set = (hh: number, mm: number) => onChange(`${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`)

  return (
    <div className="flex items-center gap-1.5" role="group" aria-label={label}>
      <select value={h} onChange={(e) => set(Number(e.target.value), m)} aria-label={`${label}: hora`} className={`${selectClass} tabular w-[104px]`}>
        {HOURS.map((x) => (
          <option key={x} value={x}>
            {hourLabel(x)}
          </option>
        ))}
      </select>
      <span className="font-semibold text-faint" aria-hidden>
        :
      </span>
      <select value={m} onChange={(e) => set(h, Number(e.target.value))} aria-label={`${label}: minutos`} className={`${selectClass} tabular w-[72px]`}>
        {minutes.map((x) => (
          <option key={x} value={x}>
            {String(x).padStart(2, '0')}
          </option>
        ))}
      </select>
    </div>
  )
}

function BlockEditor({
  block: b,
  index,
  canRemove,
  defaultRoom,
  onToggleDay,
  onStart,
  onPatch,
  onRemove,
}: {
  block: Block
  index: number
  canRemove: boolean
  defaultRoom: string
  onToggleDay: (d: number) => void
  onStart: (s: string) => void
  onPatch: (p: Partial<Block>) => void
  onRemove: () => void
}) {
  const dur = toMinutes(b.end) - toMinutes(b.start)
  const valid = dur > 0
  // Si una clase vieja quedó en sábado o domingo, se muestra para poder quitarla
  const days = [...WEEK_DAYS, ...b.days.filter((d) => d > 5).sort()]

  return (
    <div className="animate-enter rounded-xl border border-line bg-bg/70 p-3.5">
      <div className="mb-3 flex min-h-8 items-center justify-between gap-2">
        <p className="min-w-0 truncate text-[13px] text-muted">
          {b.days.length ? (
            <>
              <b className="font-semibold text-ink">{formatDays(b.days)}</b>
              {valid && (
                <span className="tabular">
                  {' · '}
                  {format12(b.start)} – {format12(b.end)}
                </span>
              )}
            </>
          ) : (
            <span className="font-medium text-ink-2">{index === 0 ? '¿Qué días la ves?' : 'Otro horario'}</span>
          )}
        </p>
        {canRemove && <IconButton type="button" icon={X} label="Quitar este horario" onClick={onRemove} className="-mr-1.5 size-8" />}
      </div>

      {/* Días */}
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }} role="group" aria-label="Días">
        {days.map((d) => {
          const on = b.days.includes(d)
          return (
            <button
              key={d}
              type="button"
              aria-pressed={on}
              aria-label={WEEKDAYS[d - 1]}
              onClick={() => onToggleDay(d)}
              className={`pressable flex h-10 items-center justify-center rounded-[10px] text-[14px] font-semibold select-none md:h-9 md:text-[13px] ${
                on ? 'bg-brand text-white shadow-xs' : 'bg-surface text-ink-2 ring-1 ring-line ring-inset hover:ring-line-strong'
              }`}
            >
              {DAY_LETTERS[d - 1]}
            </button>
          )
        })}
      </div>

      {/* Horas */}
      <div className="mt-4 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13px] font-medium text-ink-2">Empieza</span>
          <TimePicker label="Empieza" value={b.start} onChange={onStart} />
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13px] font-medium text-ink-2">Termina</span>
          <TimePicker label="Termina" value={b.end} onChange={(end) => onPatch({ end })} />
        </div>
        <p className={`text-right text-xs ${valid ? 'text-muted' : 'font-medium text-danger'}`}>
          {valid ? `Dura ${formatDuration(dur)}` : 'La hora de fin debe ser después de la de inicio'}
        </p>
      </div>

      {/* Salón de este horario */}
      {b.showRoom ? (
        <div className="animate-enter mt-2 flex items-center gap-2">
          <MapPin className="size-4 shrink-0 text-muted" aria-hidden />
          <Input value={b.room} onChange={(e) => onPatch({ room: e.target.value })} placeholder="Salón de este horario" aria-label="Salón de este horario" autoComplete="off" />
          <IconButton type="button" icon={X} label="Usar el salón de la materia" onClick={() => onPatch({ showRoom: false, room: '' })} className="size-9" />
        </div>
      ) : (
        <button type="button" onClick={() => onPatch({ showRoom: true })} className="mt-1 flex items-center gap-1.5 px-0.5 text-[13px] font-medium text-muted hover:text-brand">
          <MapPin className="size-3.5" aria-hidden />
          {defaultRoom.trim() ? `Salón: ${defaultRoom.trim()} · cambiar para este horario` : 'Salón distinto para este horario'}
        </button>
      )}
    </div>
  )
}

/** Mini semana: muestra cómo queda la materia junto a las demás */
function WeekPreview({ blocks, color, others }: { blocks: Block[]; color: string; others: ClassSession[] }) {
  const mine = blocks.flatMap((b) => (toMinutes(b.end) > toMinutes(b.start) ? b.days.map((d) => ({ d, s: toMinutes(b.start), e: toMinutes(b.end) })) : []))
  const rest = others.map((o) => ({ d: o.weekday, s: toMinutes(o.start_time), e: toMinutes(o.end_time) }))
  const all = [...mine, ...rest]
  const days = [1, 2, 3, 4, 5, ...(all.some((x) => x.d === 6) ? [6] : []), ...(all.some((x) => x.d === 7) ? [7] : [])]
  const from = Math.min(7 * 60, ...all.map((x) => Math.floor(x.s / 60) * 60))
  const to = Math.max(19 * 60, ...all.map((x) => Math.ceil(x.e / 60) * 60))
  const H = 132
  const y = (m: number) => ((m - from) / (to - from)) * H
  const t = tint(color)

  return (
    <div className="mt-4 rounded-xl border border-line bg-surface p-3" aria-hidden>
      <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-faint">
        <span>Así queda tu semana</span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ background: color }} /> Esta materia
          <span className="ml-2 size-2 rounded-full bg-line-strong" /> Otras
        </span>
      </div>
      <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
        {days.map((d) => (
          <div key={d}>
            <p className="mb-1 text-center text-[10px] font-semibold text-muted">{DAY_LETTERS[d - 1]}</p>
            <div className="relative rounded-md bg-bg" style={{ height: H }}>
              {rest
                .filter((x) => x.d === d)
                .map((x, i) => (
                  <span key={`o${i}`} className="absolute inset-x-0.5 rounded-[3px] bg-line-strong/60" style={{ top: y(x.s), height: Math.max(3, y(x.e) - y(x.s)) }} />
                ))}
              {mine
                .filter((x) => x.d === d)
                .map((x, i) => (
                  <span
                    key={`m${i}`}
                    className="animate-pop absolute inset-x-0.5 rounded-[3px] border"
                    style={{ top: y(x.s), height: Math.max(3, y(x.e) - y(x.s)), background: t.background, borderColor: color }}
                  />
                ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
