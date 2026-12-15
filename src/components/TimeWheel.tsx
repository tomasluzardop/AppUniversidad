import { ChevronDown } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { formatTime } from '../lib/time'

/* ─── Ruedita de horas (estilo iPhone) ───────────────────────
   Una casilla con la hora; al tocarla se despliega debajo una
   ruedita con tres columnas: hora · minutos · a. m./p. m.
   Se gira con el dedo, la rueda del mouse o el trackpad, y
   también se puede tocar un número para ir directo a él.       */

const ROW = 36 // alto de cada fila
const VISIBLE = 5 // filas visibles (la del centro es la escogida)
const PAD = ((VISIBLE - 1) / 2) * ROW

interface Item<T> {
  value: T
  label: string
}

function Wheel<T extends string | number>({ items, value, onChange, label, className = '' }: { items: Item<T>[]; value: T; onChange: (v: T) => void; label: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const settle = useRef<number | undefined>(undefined)
  const frame = useRef(0)
  const mounted = useRef(false)
  const latest = useRef({ items, value, onChange })
  useEffect(() => {
    latest.current = { items, value, onChange }
  })
  const index = Math.max(0, items.findIndex((i) => i.value === value))

  // Efecto de tambor: los números se desvanecen y se inclinan al alejarse del centro
  const paint = () => {
    const el = ref.current
    if (!el) return
    const center = el.scrollTop + PAD + ROW / 2
    el.querySelectorAll<HTMLElement>('[data-i]').forEach((child) => {
      const d = (child.offsetTop + ROW / 2 - center) / ROW
      const a = Math.min(Math.abs(d), 2.6)
      child.style.opacity = String(Math.max(0.18, 1 - a * 0.3))
      child.style.transform = `rotateX(${Math.max(-62, Math.min(62, -d * 22))}deg) scale(${1 - a * 0.035})`
    })
  }

  // Llevar la ruedita a la hora escogida (al abrir, o si cambia desde afuera)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const target = index * ROW
    if (Math.abs(el.scrollTop - target) > 1) el.scrollTo({ top: target, behavior: mounted.current ? 'smooth' : 'instant' })
    mounted.current = true
    paint()
  }, [index])

  useEffect(() => () => {
    clearTimeout(settle.current)
    cancelAnimationFrame(frame.current)
  }, [])

  const onScroll = () => {
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(paint)
    clearTimeout(settle.current)
    // Cuando la ruedita se detiene, se guarda lo que quedó en el centro
    settle.current = window.setTimeout(() => {
      const el = ref.current
      if (!el) return
      const { items, value, onChange } = latest.current
      const i = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollTop / ROW)))
      if (items[i].value !== value) onChange(items[i].value)
    }, 110)
  }

  return (
    <div
      ref={ref}
      onScroll={onScroll}
      data-vaul-no-drag
      role="listbox"
      aria-label={label}
      className={`relative z-10 snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none] [mask-image:linear-gradient(to_bottom,transparent,black_32%,black_68%,transparent)] [&::-webkit-scrollbar]:hidden ${className}`}
      style={{ height: VISIBLE * ROW, perspective: 420, touchAction: 'pan-y' }}
    >
      <div style={{ height: PAD }} aria-hidden />
      {items.map((it, i) => (
        <button
          key={String(it.value)}
          type="button"
          data-i={i}
          role="option"
          aria-selected={i === index}
          tabIndex={-1}
          onClick={() => ref.current?.scrollTo({ top: i * ROW, behavior: 'smooth' })}
          className={`tabular flex w-full snap-center items-center justify-center text-[20px] select-none ${i === index ? 'font-semibold text-ink' : 'font-medium text-ink-2'}`}
          style={{ height: ROW, transformOrigin: 'center', willChange: 'transform, opacity' }}
        >
          {it.label}
        </button>
      ))}
      <div style={{ height: PAD }} aria-hidden />
    </div>
  )
}

const HOURS: Item<number>[] = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: String(i + 1) }))
const PERIODS: Item<string>[] = [
  { value: 'am', label: 'a. m.' },
  { value: 'pm', label: 'p. m.' },
]
const pad = (n: number) => String(n).padStart(2, '0')

export function TimeField({
  label,
  value,
  onChange,
  open,
  onToggle,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  open: boolean
  onToggle: () => void
}) {
  const [h, m] = value.split(':').map(Number)
  const hour12 = h % 12 || 12
  const per = h < 12 ? 'am' : 'pm'
  const minutes: Item<number>[] = Array.from({ length: 12 }, (_, i) => i * 5)
    .concat(m % 5 ? [m] : [])
    .sort((a, b) => a - b)
    .map((x) => ({ value: x, label: pad(x) }))

  // Siempre parte de la hora más reciente (por si dos columnas cambian seguido)
  const latest = useRef(value)
  useEffect(() => {
    latest.current = value
  }, [value])
  const set = (part: { h12?: number; min?: number; per?: string }) => {
    const [H, M] = latest.current.split(':').map(Number)
    const h12 = part.h12 ?? (H % 12 || 12)
    const p = part.per ?? (H < 12 ? 'am' : 'pm')
    const next = `${pad((h12 % 12) + (p === 'pm' ? 12 : 0))}:${pad(part.min ?? M)}`
    latest.current = next
    onChange(next)
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px] font-medium text-ink-2">{label}</span>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-label={`${label}: ${formatTime(value)}`}
          className={`pressable tabular flex h-10 items-center gap-1.5 rounded-[10px] pr-2.5 pl-3.5 text-[15px] font-semibold ring-1 ring-inset ${
            open ? 'bg-mint-soft text-brand ring-mint/60' : 'bg-surface text-ink ring-line hover:ring-line-strong'
          }`}
        >
          {formatTime(value)}
          <ChevronDown className={`size-4 text-muted transition-transform duration-200 ${open ? 'rotate-180' : ''}`} aria-hidden />
        </button>
      </div>

      {/* Se despliega con un movimiento suave, como en el Calendario del iPhone */}
      <div
        className="grid transition-[grid-template-rows,opacity] duration-300"
        style={{ gridTemplateRows: open ? '1fr' : '0fr', opacity: open ? 1 : 0, transitionTimingFunction: 'var(--ease-drawer)' }}
        inert={!open}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="relative mt-2.5 flex justify-center gap-1 rounded-xl bg-surface px-3 ring-1 ring-line">
            {/* Franja de la selección */}
            <div className="pointer-events-none absolute inset-x-2.5 rounded-[10px] bg-sunken" style={{ top: PAD, height: ROW }} aria-hidden />
            <Wheel label={`${label}: hora`} items={HOURS} value={hour12} onChange={(v) => set({ h12: v })} className="w-16" />
            <Wheel label={`${label}: minutos`} items={minutes} value={m} onChange={(v) => set({ min: v })} className="w-16" />
            <Wheel label={`${label}: a. m. o p. m.`} items={PERIODS} value={per} onChange={(v) => set({ per: v })} className="w-20" />
          </div>
        </div>
      </div>
    </div>
  )
}
