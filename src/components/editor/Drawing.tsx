import { Node, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react'
import { getStroke } from 'perfect-freehand'
import { ArrowUpRight, Eraser, Grid3x3, Move, PenLine, Pencil, Redo2, Slash, Sparkles, Trash2, Undo2, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../ui'

/* ─── Datos de un dibujo ──────────────────────────────────── */

const W = 800
export type Tool = 'pen' | 'line' | 'arrow' | 'eraser'
export interface Stroke {
  /** pen = a mano; line/arrow = recta; ellipse = círculo u óvalo corregido */
  t: 'pen' | 'line' | 'arrow' | 'ellipse'
  c: string
  w: number
  /** Puntos [x, y, x, y, …]; para ellipse: [cx, cy, rx, ry] */
  p: number[]
}
export interface DrawingData {
  h: number
  grid: boolean
  strokes: Stroke[]
}
const EMPTY: DrawingData = { h: 450, grid: true, strokes: [] }

/** Dibujos recién creados que deben abrirse solos para dibujar */
export const openOnMount = new Set<string>()

/* ─── Corrección de trazos ────────────────────────────────── */

const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by)

/** Distancia de un punto a un segmento */
function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const l2 = (bx - ax) ** 2 + (by - ay) ** 2
  if (!l2) return dist(px, py, ax, ay)
  const t = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / l2))
  return dist(px, py, ax + t * (bx - ax), ay + t * (by - ay))
}

/** Endereza casi-horizontales y casi-verticales (útil para ejes) */
function snapLine(ax: number, ay: number, bx: number, by: number) {
  const ang = Math.abs((Math.atan2(by - ay, bx - ax) * 180) / Math.PI)
  if (ang < 7 || ang > 173) return [ax, ay, bx, ay]
  if (Math.abs(ang - 90) < 7) return [ax, ay, ax, by]
  return [ax, ay, bx, by]
}

/**
 * Corrige un trazo a mano:
 * - casi recto → línea recta (y si está casi horizontal o vertical, perfecta)
 * - cerrado y redondo → círculo u óvalo
 * - lo demás se deja a mano (suavizado)
 */
export function correct(s: Stroke): Stroke {
  const p = s.p
  const n = p.length / 2
  if (s.t !== 'pen' || n < 4) return s
  const [ax, ay] = [p[0], p[1]]
  const [bx, by] = [p[p.length - 2], p[p.length - 1]]
  let length = 0
  for (let i = 1; i < n; i++) length += dist(p[2 * i - 2], p[2 * i - 1], p[2 * i], p[2 * i + 1])
  const chord = dist(ax, ay, bx, by)

  // ¿Recta?
  if (chord > 24) {
    let dev = 0
    for (let i = 0; i < n; i++) dev = Math.max(dev, segDist(p[2 * i], p[2 * i + 1], ax, ay, bx, by))
    if (dev < Math.max(5, chord * 0.05) && length / chord < 1.12) return { ...s, t: 'line', p: snapLine(ax, ay, bx, by) }
  }

  // ¿Círculo u óvalo?
  if (length > 80 && chord < length * 0.18) {
    let minx = Infinity
    let miny = Infinity
    let maxx = -Infinity
    let maxy = -Infinity
    for (let i = 0; i < n; i++) {
      minx = Math.min(minx, p[2 * i])
      maxx = Math.max(maxx, p[2 * i])
      miny = Math.min(miny, p[2 * i + 1])
      maxy = Math.max(maxy, p[2 * i + 1])
    }
    const cx = (minx + maxx) / 2
    const cy = (miny + maxy) / 2
    let rx = (maxx - minx) / 2
    let ry = (maxy - miny) / 2
    if (rx > 10 && ry > 10) {
      // Qué tan lejos está cada punto del óvalo ideal
      let err = 0
      for (let i = 0; i < n; i++) {
        const v = Math.hypot((p[2 * i] - cx) / rx, (p[2 * i + 1] - cy) / ry)
        err += Math.abs(v - 1)
      }
      if (err / n < 0.13) {
        if (rx / ry > 0.86 && rx / ry < 1.16) rx = ry = (rx + ry) / 2
        return { ...s, t: 'ellipse', p: [cx, cy, rx, ry] }
      }
    }
  }
  return s
}

/* ─── Dibujar en SVG ──────────────────────────────────────── */

function penPath(s: Stroke) {
  const pts: [number, number][] = []
  for (let i = 0; i < s.p.length; i += 2) pts.push([s.p[i], s.p[i + 1]])
  const outline = getStroke(pts, { size: s.w * 1.6, thinning: 0.45, smoothing: 0.6, streamline: 0.45, simulatePressure: true })
  if (!outline.length) return ''
  const d = outline.reduce(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length]
      acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2)
      return acc
    },
    ['M', ...outline[0], 'Q'] as (string | number)[],
  )
  return `${d.join(' ')} Z`
}

function StrokeShape({ s }: { s: Stroke }) {
  if (s.t === 'pen') return <path d={penPath(s)} fill={s.c} />
  if (s.t === 'ellipse') return <ellipse cx={s.p[0]} cy={s.p[1]} rx={s.p[2]} ry={s.p[3]} fill="none" stroke={s.c} strokeWidth={s.w} />
  const [ax, ay, bx, by] = s.p
  if (s.t === 'line') return <line x1={ax} y1={ay} x2={bx} y2={by} stroke={s.c} strokeWidth={s.w} strokeLinecap="round" />
  // Flecha
  const ang = Math.atan2(by - ay, bx - ax)
  const head = 10 + s.w * 2.2
  const l = [bx - head * Math.cos(ang - 0.45), by - head * Math.sin(ang - 0.45)]
  const r = [bx - head * Math.cos(ang + 0.45), by - head * Math.sin(ang + 0.45)]
  return (
    <g stroke={s.c} strokeWidth={s.w} strokeLinecap="round" strokeLinejoin="round" fill="none">
      <line x1={ax} y1={ay} x2={bx} y2={by} />
      <polyline points={`${l[0]},${l[1]} ${bx},${by} ${r[0]},${r[1]}`} />
    </g>
  )
}

function Canvas({ data, children, className = '' }: { data: DrawingData; children?: React.ReactNode; className?: string }) {
  return (
    <svg viewBox={`0 0 ${W} ${data.h}`} className={`block w-full ${className}`} style={{ aspectRatio: `${W} / ${data.h}` }}>
      <defs>
        <pattern id="cuadricula" width="25" height="25" patternUnits="userSpaceOnUse">
          <path d="M 25 0 L 0 0 0 25" fill="none" stroke="#e4e9f0" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width={W} height={data.h} fill={data.grid ? 'url(#cuadricula)' : 'white'} />
      {data.strokes.map((s, i) => (
        <StrokeShape key={i} s={s} />
      ))}
      {children}
    </svg>
  )
}

/* ─── Nodo del editor ─────────────────────────────────────── */

export const Drawing = Node.create({
  name: 'drawing',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => ({
    uid: { default: null },
    data: { default: null },
  }),
  parseHTML: () => [{ tag: 'figure[data-drawing]' }],
  renderHTML: () => ['figure', { 'data-drawing': '' }],
  addNodeView() {
    return ReactNodeViewRenderer(DrawingView)
  },
})

function DrawingView({ node, selected, updateAttributes, deleteNode, editor }: NodeViewProps) {
  const data = (node.attrs.data as DrawingData | null) ?? EMPTY
  const uid = node.attrs.uid as string | null
  const [open, setOpen] = useState(() => !!uid && openOnMount.has(uid))
  useEffect(() => {
    if (uid) openOnMount.delete(uid)
  }, [uid])
  const empty = !data.strokes.length

  return (
    <NodeViewWrapper className="my-3" data-drag-handle>
      <div
        className={`group relative overflow-hidden rounded-xl border bg-white ${selected ? 'border-mint ring-2 ring-mint/30' : 'border-line'}`}
        onDoubleClick={() => editor.isEditable && setOpen(true)}
      >
        {empty ? (
          <button type="button" onClick={() => setOpen(true)} className="flex h-36 w-full flex-col items-center justify-center gap-1.5 text-sm text-muted hover:bg-bg">
            <PenLine className="size-5" aria-hidden />
            Dibujo vacío · toca para dibujar
          </button>
        ) : (
          <Canvas data={data} />
        )}
        {!empty && editor.isEditable && (
          <div className={`absolute top-2 right-2 flex gap-1 transition-opacity ${selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`} contentEditable={false}>
            <Button size="sm" variant="secondary" icon={Pencil} onClick={() => setOpen(true)}>
              Editar dibujo
            </Button>
          </div>
        )}
      </div>
      {open && (
        <DrawingEditor
          initial={data}
          accent={getComputedStyle(editor.view.dom).getPropertyValue('--accent').trim() || '#55B99B'}
          onClose={(next) => {
            setOpen(false)
            if (next) {
              if (!next.strokes.length) deleteNode()
              else updateAttributes({ data: next })
            } else if (empty) deleteNode()
          }}
        />
      )}
    </NodeViewWrapper>
  )
}

/* ─── Hoja para dibujar ───────────────────────────────────── */

const INK = '#202B38'
const SIZES = [
  { w: 2.5, label: 'Fino' },
  { w: 4, label: 'Medio' },
  { w: 7, label: 'Grueso' },
]

function DrawingEditor({ initial, accent, onClose }: { initial: DrawingData; accent: string; onClose: (data: DrawingData | null) => void }) {
  const [data, setData] = useState<DrawingData>(initial)
  const [history, setHistory] = useState<DrawingData[]>([])
  const [future, setFuture] = useState<DrawingData[]>([])
  const [tool, setTool] = useState<Tool>('pen')
  const [color, setColor] = useState(INK)
  const [size, setSize] = useState(4)
  const [fix, setFix] = useState(true)
  const [draft, setDraftState] = useState<Stroke | null>(null)
  /** El trazo en curso (también en un ref, para leerlo al soltar sin esperar a React) */
  const draftRef = useRef<Stroke | null>(null)
  const setDraft = (next: Stroke | null | ((d: Stroke | null) => Stroke | null)) => {
    draftRef.current = typeof next === 'function' ? next(draftRef.current) : next
    setDraftState(draftRef.current)
  }
  const svg = useRef<HTMLDivElement>(null)
  const drawing = useRef<{ id: number; erased: boolean } | null>(null)

  const colors = useMemo(() => [INK, accent, '#D9480F', '#2563EB'], [accent])

  const commit = useCallback((next: DrawingData) => {
    setData((prev) => {
      setHistory((h) => [...h.slice(-60), prev])
      setFuture([])
      return next
    })
  }, [])
  const undo = useCallback(() => {
    setHistory((h) => {
      if (!h.length) return h
      setData((cur) => {
        setFuture((f) => [cur, ...f])
        return h[h.length - 1]
      })
      return h.slice(0, -1)
    })
  }, [])
  const redo = useCallback(() => {
    setFuture((f) => {
      if (!f.length) return f
      setData((cur) => {
        setHistory((h) => [...h, cur])
        return f[0]
      })
      return f.slice(1)
    })
  }, [])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose(data)
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      }
    }
    window.addEventListener('keydown', key)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', key)
      document.body.style.overflow = prev
    }
  }, [data, onClose, undo, redo])

  const point = (e: RPointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    return [((e.clientX - r.left) * W) / r.width, ((e.clientY - r.top) * data.h) / r.height]
  }

  /** Borra los trazos que toca el borrador */
  const eraseAt = (x: number, y: number) => {
    const hit = (s: Stroke) => {
      const R = 10 + s.w
      if (s.t === 'ellipse') {
        const [cx, cy, rx, ry] = s.p
        return Math.abs(Math.hypot((x - cx) / rx, (y - cy) / ry) - 1) * Math.min(rx, ry) < R
      }
      if (s.t !== 'pen') return segDist(x, y, s.p[0], s.p[1], s.p[2], s.p[3]) < R
      for (let i = 2; i < s.p.length; i += 2) if (segDist(x, y, s.p[i - 2], s.p[i - 1], s.p[i], s.p[i + 1]) < R) return true
      return s.p.length === 2 && dist(x, y, s.p[0], s.p[1]) < R
    }
    setData((d) => {
      const strokes = d.strokes.filter((s) => !hit(s))
      if (strokes.length === d.strokes.length) return d
      if (drawing.current && !drawing.current.erased) {
        drawing.current.erased = true
        setHistory((h) => [...h.slice(-60), d])
        setFuture([])
      }
      return { ...d, strokes }
    })
  }

  const onDown = (e: RPointerEvent) => {
    // Con lápiz o mouse se dibuja; con un segundo dedo no
    if (drawing.current) return
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* algunos navegadores no dejan capturar; igual se puede dibujar */
    }
    drawing.current = { id: e.pointerId, erased: false }
    const [x, y] = point(e)
    if (tool === 'eraser') return eraseAt(x, y)
    setDraft({ t: tool === 'pen' ? 'pen' : tool, c: color, w: size, p: tool === 'pen' ? [x, y] : [x, y, x, y] })
  }
  const onMove = (e: RPointerEvent) => {
    if (drawing.current?.id !== e.pointerId) return
    const [x, y] = point(e)
    if (tool === 'eraser') return eraseAt(x, y)
    setDraft((d) => {
      if (!d) return d
      if (d.t === 'pen') return { ...d, p: [...d.p, x, y] }
      return { ...d, p: snapLine(d.p[0], d.p[1], x, y) }
    })
  }
  const onUp = (e: RPointerEvent) => {
    if (drawing.current?.id !== e.pointerId) return
    drawing.current = null
    if (!draftRef.current) return
    let s = draftRef.current
    setDraft(null)
    if (s.t === 'pen' && s.p.length === 2) s = { ...s, p: [s.p[0], s.p[1], s.p[0] + 0.1, s.p[1] + 0.1] }
    if (s.t !== 'pen' && dist(s.p[0], s.p[1], s.p[2], s.p[3]) < 4) return
    commit({ ...data, strokes: [...data.strokes, fix ? correct(s) : s] })
  }

  const addAxes = () => {
    const m = 50
    commit({
      ...data,
      strokes: [
        ...data.strokes,
        { t: 'arrow', c: INK, w: 3, p: [m, data.h - m, W - m / 2, data.h - m] },
        { t: 'arrow', c: INK, w: 3, p: [m, data.h - m, m, m / 2] },
      ],
    })
  }

  return createPortal(
    <div className="animate-fade fixed inset-0 z-[70] flex flex-col bg-ink/40 md:items-center md:justify-center md:p-6" role="dialog" aria-modal="true" aria-label="Dibujo">
      <div className="flex h-full w-full flex-col bg-surface md:h-auto md:max-w-[960px] md:rounded-2xl md:shadow-xl">
        {/* Encabezado */}
        <div className="pt-safe flex items-center gap-2 border-b border-line px-3 py-2 md:px-4">
          <p className="flex-1 text-[15px] font-semibold text-ink">Dibujo</p>
          <Button variant="ghost" size="sm" onClick={() => onClose(null)}>
            Cancelar
          </Button>
          <Button size="sm" onClick={() => onClose(data)}>
            Listo
          </Button>
        </div>

        {/* Herramientas */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-line px-2 py-1.5 [scrollbar-width:none] md:px-3">
          <ToolButton icon={PenLine} label="Pluma" on={tool === 'pen'} onClick={() => setTool('pen')} />
          <ToolButton icon={Slash} label="Línea recta" on={tool === 'line'} onClick={() => setTool('line')} />
          <ToolButton icon={ArrowUpRight} label="Flecha" on={tool === 'arrow'} onClick={() => setTool('arrow')} />
          <ToolButton icon={Eraser} label="Borrador" on={tool === 'eraser'} onClick={() => setTool('eraser')} />
          <Divider />
          {colors.map((c, i) => (
            <button
              key={c + i}
              type="button"
              aria-label={['Tinta', 'Color de la materia', 'Rojo', 'Azul'][i]}
              title={['Tinta', 'Color de la materia', 'Rojo', 'Azul'][i]}
              onClick={() => {
                setColor(c)
                if (tool === 'eraser') setTool('pen')
              }}
              className="flex size-9 shrink-0 items-center justify-center rounded-md hover:bg-sunken"
            >
              <span className={`size-5 rounded-full ${color === c ? 'ring-2 ring-offset-2 ring-offset-surface' : ''}`} style={{ background: c, ['--tw-ring-color' as string]: c }} />
            </button>
          ))}
          <Divider />
          {SIZES.map((s) => (
            <button
              key={s.w}
              type="button"
              title={s.label}
              aria-label={`Grosor ${s.label.toLowerCase()}`}
              onClick={() => setSize(s.w)}
              className={`flex size-9 shrink-0 items-center justify-center rounded-md ${size === s.w ? 'bg-mint-soft' : 'hover:bg-sunken'}`}
            >
              <span className="rounded-full bg-ink" style={{ width: s.w * 2 + 2, height: s.w * 2 + 2 }} />
            </button>
          ))}
          <Divider />
          <ToolButton icon={Sparkles} label={fix ? 'Corregir trazos: activado' : 'Corregir trazos: apagado'} on={fix} onClick={() => setFix((f) => !f)} text="Corregir" />
          <ToolButton icon={Move} label="Agregar ejes X y Y" onClick={addAxes} text="Ejes" />
          <ToolButton icon={Grid3x3} label="Cuadrícula" on={data.grid} onClick={() => commit({ ...data, grid: !data.grid })} />
          <Divider />
          <ToolButton icon={Undo2} label="Deshacer" onClick={undo} disabled={!history.length} />
          <ToolButton icon={Redo2} label="Rehacer" onClick={redo} disabled={!future.length} />
          <ToolButton icon={Trash2} label="Borrar todo" onClick={() => data.strokes.length && commit({ ...data, strokes: [] })} disabled={!data.strokes.length} />
        </div>

        {/* Hoja */}
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-bg p-3 md:flex-none md:p-5">
          <div
            ref={svg}
            className={`w-full max-w-[880px] overflow-hidden rounded-xl border border-line shadow-xs [touch-action:none] ${tool === 'eraser' ? 'cursor-cell' : 'cursor-crosshair'}`}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            <Canvas data={data}>{draft && <StrokeShape s={draft} />}</Canvas>
          </div>
        </div>
        <p className="pb-safe px-4 py-2 text-center text-[12px] text-muted">
          {fix ? 'Las líneas casi rectas se enderezan y los círculos se redondean solos.' : 'Corregir trazos está apagado: lo que dibujes queda tal cual.'}
        </p>
      </div>
    </div>,
    document.body,
  )
}

function Divider() {
  return <span className="mx-1 h-6 w-px shrink-0 bg-line" />
}

function ToolButton({ icon: Icon, label, on, disabled, text, onClick }: { icon: LucideIcon; label: string; on?: boolean; disabled?: boolean; text?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md text-[13px] font-medium disabled:opacity-30 ${text ? 'px-2.5' : 'w-9'} ${
        on ? 'bg-mint-soft text-brand' : 'text-ink-2 hover:bg-sunken'
      }`}
    >
      <Icon className="size-[18px]" strokeWidth={2} aria-hidden />
      {text}
    </button>
  )
}

