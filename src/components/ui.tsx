import type { LucideIcon } from 'lucide-react'
import { AlertCircle, X } from 'lucide-react'
import {
  forwardRef,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react'
import { createPortal } from 'react-dom'
import { Drawer } from 'vaul'
import { useIsMobile } from '../lib/useMediaQuery'

/* ─── Botones ─────────────────────────────────────────────── */

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-ghost'
type Size = 'sm' | 'md' | 'lg'

const variants: Record<Variant, string> = {
  primary: 'bg-brand text-white shadow-xs hover:bg-brand-hover',
  secondary: 'bg-surface text-ink border border-line shadow-xs hover:border-line-strong hover:bg-bg',
  ghost: 'text-ink-2 hover:bg-sunken hover:text-ink',
  danger: 'bg-danger text-white shadow-xs hover:opacity-90',
  'danger-ghost': 'text-danger hover:bg-danger-soft',
}

const sizes: Record<Size, string> = {
  sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-sm',
  md: 'h-10 px-4 text-sm gap-2 rounded-md',
  lg: 'h-12 px-5 text-[15px] gap-2 rounded-md',
}

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; icon?: LucideIcon; loading?: boolean }
>(function Button({ variant = 'primary', size = 'md', icon: Icon, loading, className = '', children, disabled, ...props }, ref) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={`pressable inline-flex shrink-0 items-center justify-center font-semibold whitespace-nowrap select-none disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {loading ? <Spinner /> : Icon && <Icon className="size-4" strokeWidth={2.25} aria-hidden />}
      {children}
    </button>
  )
})

export function IconButton({
  icon: Icon,
  label,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={`pressable inline-flex size-9 shrink-0 items-center justify-center rounded-md text-muted hover:bg-sunken hover:text-ink ${className}`}
      {...props}
    >
      <Icon className="size-[18px]" strokeWidth={2} aria-hidden />
    </button>
  )
}

export function Spinner({ className = 'size-4' }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden style={{ animationDuration: '600ms' }}>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

/* ─── Campos ──────────────────────────────────────────────── */

const fieldClass =
  'block h-11 w-full rounded-md border border-line bg-surface px-3.5 text-ink shadow-xs outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-faint hover:border-line-strong focus:border-mint focus:ring-4 focus:ring-mint/15 md:h-10'

export function Field({ label, hint, children, className = '' }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="mb-1.5 block text-[13px] font-medium text-ink-2">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs text-muted">{hint}</span>}
    </label>
  )
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${fieldClass} ${props.className ?? ''}`} />
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={`${fieldClass} appearance-none bg-[url("data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='16'%20height='16'%20fill='none'%20stroke='%236a7d75'%20stroke-width='2'%20stroke-linecap='round'%20stroke-linejoin='round'%3E%3Cpath%20d='m4%206%204%204%204-4'/%3E%3C/svg%3E")] bg-[position:right_12px_center] bg-no-repeat pr-9 ${props.className ?? ''}`}
    />
  )
}

/* ─── Contenedores ────────────────────────────────────────── */

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-line bg-surface shadow-xs ${className}`}>{children}</div>
}

export function PageHeader({ title, subtitle, action }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-6 flex items-end justify-between gap-4 md:mb-8">
      <div className="min-w-0">
        <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.02em] text-ink md:text-[30px]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </header>
  )
}

/** Fila superior de una sección del planner: información a la izquierda, acción a la derecha */
export function Toolbar({ children, action }: { children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex min-h-10 items-center justify-between gap-3 md:mb-5">
      <div className="min-w-0 text-sm text-muted">{children}</div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{children}</h2>
      {action}
    </div>
  )
}

export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="animate-enter flex flex-col items-center rounded-xl border border-dashed border-line-strong bg-surface/60 px-6 py-12 text-center md:py-16">
      <div className="mb-4 flex size-12 items-center justify-center rounded-lg bg-mint-soft text-brand">
        <Icon className="size-[22px]" strokeWidth={1.75} aria-hidden />
      </div>
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      <p className="mt-1 max-w-xs text-sm leading-relaxed text-muted">{text}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="animate-fade flex items-start gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger">
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
      {message}
    </p>
  )
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-shimmer rounded-md bg-sunken ${className}`} aria-hidden />
}

/** Control segmentado (p. ej. Semana / Día) */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string }[]
  label: string
}) {
  const idx = options.findIndex((o) => o.value === value)
  return (
    <div role="radiogroup" aria-label={label} className="relative inline-grid shrink-0 rounded-md bg-sunken p-0.5" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      <span
        aria-hidden
        className="absolute inset-y-0.5 left-0.5 rounded-[10px] bg-surface shadow-sm transition-transform duration-200"
        style={{ width: `calc((100% - 4px) / ${options.length})`, transform: `translateX(${idx * 100}%)`, transitionTimingFunction: 'var(--ease-out)' }}
      />
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={`relative z-10 h-9 px-4 text-[13px] font-semibold whitespace-nowrap select-none md:h-8 md:px-3.5 transition-colors duration-150 ${o.value === value ? 'text-ink' : 'text-muted hover:text-ink-2'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/* ─── Hoja / Ventana ──────────────────────────────────────────
   En celular: hoja que sube desde abajo (Vaul) y se cierra deslizando.
   En computador: ventana centrada con entrada suave.            */

export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: ReactNode
}) {
  const mobile = useIsMobile()
  if (mobile) {
    return (
      <Drawer.Root open={open} onOpenChange={(o) => !o && onClose()} repositionInputs={false}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-50 bg-[#0b1118]/40" />
          <Drawer.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[94dvh] flex-col rounded-t-[24px] bg-surface outline-none">
            <div className="mx-auto mt-2.5 mb-1 h-1 w-10 shrink-0 rounded-full bg-line-strong" aria-hidden />
            <div className="pb-safe overflow-x-hidden overflow-y-auto overscroll-x-none px-5 pt-3 pb-5 [touch-action:pan-y]">
              <Drawer.Title className="text-lg font-semibold tracking-[-0.01em]">{title}</Drawer.Title>
              {description ? (
                <Drawer.Description className="mt-1 text-sm text-muted">{description}</Drawer.Description>
              ) : (
                <Drawer.Description className="sr-only">{title}</Drawer.Description>
              )}
              <div className="mt-5">{children}</div>
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    )
  }
  return (
    <Dialog open={open} onClose={onClose} title={title} description={description}>
      {children}
    </Dialog>
  )
}

function Dialog({ open, onClose, title, description, children }: { open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode }) {
  // Mantener montado un instante al cerrar para la salida (más rápida que la entrada)
  const [rendered, setRendered] = useState(open)
  const [closing, setClosing] = useState(false)
  const panel = useRef<HTMLDivElement>(null)

  if (open && !rendered) {
    setRendered(true)
    setClosing(false)
  }
  if (!open && rendered && !closing) setClosing(true)

  useEffect(() => {
    if (!closing) return
    const t = setTimeout(() => {
      setRendered(false)
      setClosing(false)
    }, 140)
    return () => clearTimeout(t)
  }, [closing])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const prevFocus = document.activeElement as HTMLElement | null
    panel.current?.querySelector<HTMLElement>('input, select, textarea')?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      prevFocus?.focus?.()
    }
  }, [open, onClose])

  if (!rendered) return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6" role="dialog" aria-modal="true" aria-label={title}>
      <div
        className="absolute inset-0 bg-[#0b1118]/35 transition-opacity duration-150"
        style={{ opacity: closing ? 0 : 1, animation: closing ? undefined : 'fade 180ms ease both' }}
        onClick={onClose}
      />
      <div
        ref={panel}
        className="relative max-h-[88vh] w-full max-w-[480px] overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-lg transition-[opacity,transform] duration-[140ms]"
        style={{
          opacity: closing ? 0 : 1,
          transform: closing ? 'scale(0.98)' : 'scale(1)',
          animation: closing ? undefined : 'pop 200ms var(--ease-out) both',
        }}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold tracking-[-0.01em]">{title}</h2>
            {description && <p className="mt-1 text-sm text-muted">{description}</p>}
          </div>
          <IconButton icon={X} label="Cerrar" onClick={onClose} className="-mt-1 -mr-2" />
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}

/** Fila de acciones al pie de un formulario */
export function SheetActions({ children, start }: { children: ReactNode; start?: ReactNode }) {
  return (
    <div className="mt-8 flex items-center justify-between gap-2 border-t border-line pt-4">
      <div>{start}</div>
      <div className="flex gap-2">{children}</div>
    </div>
  )
}

/**
 * Panel lateral (computador) que se abre y se cierra deslizándose:
 * el ancho se anima y el contenido se desvanece y se corre un poco a la izquierda.
 */
export function SidePanel({ open, width, className = '', children }: { open: boolean; width: number; className?: string; children: ReactNode }) {
  return (
    <div
      className="sticky top-0 hidden h-dvh shrink-0 overflow-hidden transition-[width] duration-[320ms] ease-[var(--ease-drawer)] motion-reduce:transition-none lg:block"
      style={{ width: open ? width : 0 }}
      inert={!open}
    >
      <aside
        className={`flex h-full flex-col border-r border-line bg-bg transition-[opacity,translate] duration-[320ms] ease-[var(--ease-drawer)] motion-reduce:transition-none ${
          open ? 'translate-x-0 opacity-100' : '-translate-x-4 opacity-0'
        } ${className}`}
        style={{ width }}
      >
        {children}
      </aside>
    </div>
  )
}
