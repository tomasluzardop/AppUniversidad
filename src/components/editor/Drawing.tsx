import { Node, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react'
import { getStroke } from 'perfect-freehand'
import { ArrowUpRight, Eraser, Grid3x3, Move, PenLine, Pencil, Redo2, Slash, Sparkles, Trash2, Type, Undo2, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../ui'

/* ─── Datos de un dibujo ──────────────────────────────────── */

const W = 800
export type Tool = 'pen' | 'line' | 'arrow' | 'text' | 'eraser'
export interface Stroke {
  /** pen = a mano; line/arrow = recta; ellipse = círculo u óvalo corregido; text = texto */
  t: 'pen' | 'line' | 'arrow' | 'ellipse' | 'text'
  c: string
  w: number
  /** Puntos [x, y, x, y, …]; para ellipse: [cx, cy, rx, ry]; para text: [x, y] (esquina de arriba a la izquierda) */
  p: number[]
  /** Solo para text */
  txt?: string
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

/** Tamaño de letra según el grosor escogido */
const fontSize = (w: number) => (w <= 2.5 ? 18 : w <= 4 ? 24 : 34)
const FONT = 'Manrope Variable, -apple-system, sans-serif'
/** Caja aproximada de un texto (para el borrador y para tocarlo) */
function textBox(s: Stroke) {
  const fs = fontSize(s.w)
  return { x: s.p[0], y: s.p[1], w: Math.max(fs, (s.txt?.length ?? 0) * fs * 0.56), h: fs * 1.25 }
}

/** La tinta negra se vuelve clara en modo oscuro; los demás colores se quedan igual */
const paint = (c: string) => (c.toUpperCase() === '#202B38' || c.toUpperCase() === '#13241F' ? 'var(--color-ink)' : c)

function StrokeShape({ s: raw }: { s: Stroke }) {
  const s = raw
  const c = paint(s.c)
  if (s.t === 'text')
    return (
      <text x={s.p[0]} y={s.p[1]} dominantBaseline="hanging" fontSize={fontSize(s.w)} fontWeight={600} fontFamily={FONT} style={{ whiteSpace: 'pre', fill: c }}>
        {s.txt}
      </text>
    )
  if (s.t === 'pen') return <path d={penPath(s)} style={{ fill: c }} />
  if (s.t === 'ellipse') return <ellipse cx={s.p[0]} cy={s.p[1]} rx={s.p[2]} ry={s.p[3]} fill="none" style={{ stroke: c }} strokeWidth={s.w} />
  const [ax, ay, bx, by] = s.p
  if (s.t === 'line') return <line x1={ax} y1={ay} x2={bx} y2={by} style={{ stroke: c }} strokeWidth={s.w} strokeLinecap="round" />
  // Flecha
  const ang = Math.atan2(by - ay, bx - ax)
  const head = 10 + s.w * 2.2
  const l = [bx - head * Math.cos(ang - 0.45), by - head * Math.sin(ang - 0.45)]
  const r = [bx - head * Math.cos(ang + 0.45), by - head * Math.sin(ang + 0.45)]
  return (
    <g style={{ stroke: c }} strokeWidth={s.w} strokeLinecap="round" strokeLinejoin="round" fill="none">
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
          <path d="M 25 0 L 0 0 0 25" fill="none" style={{ stroke: 'var(--color-line)' }} strokeWidth="1" />
        </pattern>
      </defs>
      <rect width={W} height={data.h} style={{ fill: 'var(--color-surface)' }} />
      {data.grid && <rect width={W} height={data.h} fill="url(#cuadricula)" />}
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
        className={`group relative overflow-hidden rounded-xl border bg-surface ${selected ? 'border-mint ring-2 ring-mint/30' : 'border-line'}`}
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

/** Colores de la pluma: negro, verde, azul y rojo */
const COLORS = [
  { c: INK, label: 'Negro' },
  { c: '#2F9E74', label: 'Verde' },
  { c: '#2563EB', label: 'Azul' },
  { c: '#D9480F', label: 'Rojo' },
]

function DrawingEditor({ initial, onClose }: { initial: DrawingData; onClose: (data: DrawingData | null) => void }) {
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
  /** Texto que se está escribiendo: posición y, si se edita uno que ya existía, su índice */
  const [typing, setTypingState] = useState<{ x: number; y: number; value: string; index: number | null } | null>(null)
  /** Copia en un ref: al terminar (Enter, tocar afuera o perder el foco) se guarda una sola vez */
  const typingRef = useRef(typing)
  const setTyping = (next: typeof typing | ((t: typeof typing) => typeof typing)) => {
    typingRef.current = typeof next === 'function' ? next(typingRef.current) : next
    setTypingState(typingRef.current)
  }
  /** Mover un texto arrastrándolo con la herramienta de texto */
  const moving = useRef<{ index: number; sx: number; sy: number; ox: number; oy: number; moved: boolean; before: DrawingData } | null>(null)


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
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return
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
      if (s.t === 'text') {
        const b = textBox(s)
        return x > b.x - 6 && x < b.x + b.w + 6 && y > b.y - 6 && y < b.y + b.h + 6
      }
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
    const [x, y] = point(e)
    if (typingRef.current) return // al tocar afuera, el campo pierde el foco y se guarda solo
    // ¿Tocó un texto que ya existe? Con cualquier herramienta (menos el borrador) se puede arrastrar
    if (tool !== 'eraser') {
      const index = data.strokes.findLastIndex((st) => {
        if (st.t !== 'text') return false
        const b = textBox(st)
        return x > b.x - 6 && x < b.x + b.w + 6 && y > b.y - 6 && y < b.y + b.h + 6
      })
      if (index >= 0) {
        drawing.current = { id: e.pointerId, erased: false }
        moving.current = { index, sx: x, sy: y, ox: data.strokes[index].p[0], oy: data.strokes[index].p[1], moved: false, before: data }
        return
      }
    }
    if (tool === 'text') {
      e.preventDefault()
      setTyping({ x, y: y - fontSize(size) * 0.6, value: '', index: null })
      return
    }
    drawing.current = { id: e.pointerId, erased: false }
    if (tool === 'eraser') return eraseAt(x, y)
    setDraft({ t: tool === 'pen' ? 'pen' : tool, c: color, w: size, p: tool === 'pen' ? [x, y] : [x, y, x, y] })
  }
  const onMove = (e: RPointerEvent) => {
    if (drawing.current?.id !== e.pointerId) return
    const [x, y] = point(e)
    const m = moving.current
    if (m) {
      if (!m.moved && dist(x, y, m.sx, m.sy) < 4) return
      m.moved = true
      setData((d) => ({ ...d, strokes: d.strokes.map((st, i) => (i === m.index ? { ...st, p: [m.ox + x - m.sx, m.oy + y - m.sy] } : st)) }))
      return
    }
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
    const m = moving.current
    if (m) {
      moving.current = null
      if (m.moved) {
        setHistory((h) => [...h.slice(-60), m.before])
        setFuture([])
      } else if (tool === 'text') {
        // Un toque sin arrastrar (con la herramienta de texto): editar ese texto
        e.preventDefault()
        const st = data.strokes[m.index]
        setSize(st.w)
        setColor(st.c)
        setTyping({ x: st.p[0], y: st.p[1], value: st.txt ?? '', index: m.index })
      }
      return
    }
    if (!draftRef.current) return
    let s = draftRef.current
    setDraft(null)
    if (s.t === 'pen' && s.p.length === 2) s = { ...s, p: [s.p[0], s.p[1], s.p[0] + 0.1, s.p[1] + 0.1] }
    if (s.t !== 'pen' && dist(s.p[0], s.p[1], s.p[2], s.p[3]) < 4) return
    commit({ ...data, strokes: [...data.strokes, fix ? correct(s) : s] })
  }

  /** Guarda el texto que se estaba escribiendo (vacío = se borra) */
  function finishText() {
    const typing = typingRef.current
    if (!typing) return
    const value = typing.value.trim()
    const strokes = [...data.strokes]
    // Que no quede cortado por los bordes de la hoja
    const fit = (st: Stroke): Stroke => {
      const b = textBox(st)
      return { ...st, p: [Math.max(6, Math.min(b.x, W - b.w - 6)), Math.max(4, Math.min(b.y, data.h - b.h - 4))] }
    }
    if (typing.index !== null) {
      if (value) strokes[typing.index] = fit({ ...strokes[typing.index], txt: value, c: color, w: size })
      else strokes.splice(typing.index, 1)
    } else if (value) strokes.push(fit({ t: 'text', c: color, w: size, p: [typing.x, typing.y], txt: value }))
    setTyping(null)
    if (typing.index !== null || value) commit({ ...data, strokes })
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
    <div className="animate-fade fixed inset-0 z-[70] flex flex-col bg-[#0b1118]/50 md:items-center md:justify-center md:p-6" role="dialog" aria-modal="true" aria-label="Dibujo">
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

        {/* Herramientas: dos filas en el celular, una sola en el computador */}
        <div className="flex flex-col gap-1 border-b border-line px-2 py-1.5 md:flex-row md:flex-wrap md:items-center md:px-3">
          <div className="flex items-center justify-between md:justify-start md:gap-1">
            <ToolButton icon={PenLine} label="Pluma" on={tool === 'pen'} onClick={() => setTool('pen')} />
            <ToolButton icon={Slash} label="Línea recta" on={tool === 'line'} onClick={() => setTool('line')} />
            <ToolButton icon={ArrowUpRight} label="Flecha" on={tool === 'arrow'} onClick={() => setTool('arrow')} />
            <ToolButton icon={Type} label="Texto" on={tool === 'text'} onClick={() => setTool('text')} />
            <ToolButton icon={Eraser} label="Borrador" on={tool === 'eraser'} onClick={() => setTool('eraser')} />
            <Divider />
            <ToolButton icon={Undo2} label="Deshacer" onClick={undo} disabled={!history.length} />
            <ToolButton icon={Redo2} label="Rehacer" onClick={redo} disabled={!future.length} />
            <ToolButton icon={Trash2} label="Borrar todo" onClick={() => data.strokes.length && commit({ ...data, strokes: [] })} disabled={!data.strokes.length} />
          </div>
          <span className="hidden md:block">
            <Divider />
          </span>
          <div className="flex items-center justify-between md:justify-start md:gap-1">
            {COLORS.map(({ c, label }) => (
              <button
                key={c}
                type="button"
                aria-label={label}
                title={label}
                onClick={() => {
                  setColor(c)
                  if (tool === 'eraser') setTool('pen')
                }}
                className="flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-sunken md:size-9"
              >
                <span className={`size-5 rounded-full ${color === c ? 'ring-2 ring-offset-2 ring-offset-surface' : ''}`} style={{ background: paint(c), ["--tw-ring-color" as string]: paint(c) }} />
              </button>
            ))}
            <span className="hidden md:block">
              <Divider />
            </span>
            {SIZES.map((sz) => (
              <button
                key={sz.w}
                type="button"
                title={sz.label}
                aria-label={`Grosor ${sz.label.toLowerCase()}`}
                onClick={() => setSize(sz.w)}
                className={`flex size-8 shrink-0 items-center justify-center rounded-md md:size-9 ${size === sz.w ? 'bg-mint-soft' : 'hover:bg-sunken'}`}
              >
                <span className="rounded-full bg-ink" style={{ width: sz.w * 2 + 2, height: sz.w * 2 + 2 }} />
              </button>
            ))}
            <span className="hidden md:block">
              <Divider />
            </span>
            <ToolButton icon={Sparkles} label={fix ? 'Corregir trazos: activado' : 'Corregir trazos: apagado'} on={fix} onClick={() => setFix((f) => !f)} text="Corregir" />
            <ToolButton icon={Move} label="Agregar ejes X y Y" onClick={addAxes} text="Ejes" />
            <ToolButton icon={Grid3x3} label="Cuadrícula" on={data.grid} onClick={() => commit({ ...data, grid: !data.grid })} />
          </div>
        </div>

        {/* Hoja */}
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-bg p-3 md:flex-none md:p-5">
          <div
            ref={svg}
            className={`relative w-full max-w-[880px] overflow-hidden rounded-xl select-none border border-line shadow-xs [touch-action:none] ${tool === 'eraser' ? 'cursor-cell' : tool === 'text' ? 'cursor-text' : 'cursor-crosshair'}`}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            <Canvas data={data}>
              {draft && <StrokeShape s={draft} />}
              {/* Mientras se edita un texto, el original se esconde */}
              {typing?.index != null && <TextMask s={data.strokes[typing.index]} />}
            </Canvas>
            {typing && <TextInput typing={typing} color={color} size={size} h={data.h} box={svg} onChange={(value) => setTyping((t) => t && { ...t, value })} onDone={finishText} onCancel={() => setTyping(null)} />}
          </div>
        </div>
        <p className="pb-safe px-4 py-2 text-center text-[12px] text-muted">
{tool === 'text'
            ? 'Toca donde quieras escribir. Toca un texto para editarlo o arrástralo para moverlo.'
            : fix
              ? 'Las líneas casi rectas se enderezan y los círculos se redondean solos.'
              : 'Corregir trazos está apagado: lo que dibujes queda tal cual.'}
        </p>
      </div>
    </div>,
    document.body,
  )
}

/** Tapa un texto que se está editando (para que no se vea doble) */
function TextMask({ s }: { s?: Stroke }) {
  if (!s) return null
  const b = textBox(s)
  return <rect x={b.x - 2} y={b.y - 2} width={b.w + 4} height={b.h + 4} style={{ fill: 'var(--color-surface)' }} />
}

/** Campo para escribir encima del dibujo, en la posición tocada */
function TextInput({
  typing,
  color,
  size,
  h,
  box,
  onChange,
  onDone,
  onCancel,
}: {
  typing: { x: number; y: number; value: string }
  color: string
  size: number
  h: number
  box: React.RefObject<HTMLDivElement | null>
  onChange: (v: string) => void
  onDone: () => void
  onCancel: () => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const el = box.current
    if (!el) return
    setScale(el.getBoundingClientRect().width / W)
    ref.current?.focus()
  }, [box])
  const fs = fontSize(size) * scale
  return (
    <input
      ref={ref}
      value={typing.value}
      onChange={(e) => onChange(e.target.value)}
      onPointerDown={(e) => e.stopPropagation()}
      onBlur={onDone}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onDone()
        if (e.key === 'Escape') onCancel()
      }}
      placeholder="Escribe…"
      enterKeyHint="done"
      className="absolute rounded-[4px] bg-surface/90 px-0.5 font-semibold outline-2 outline-offset-2 outline-mint/60 outline-dashed placeholder:text-faint"
      style={{
        left: typing.x * scale - 2,
        top: typing.y * scale - 1,
        fontSize: fs,
        lineHeight: 1.25,
        color,
        width: Math.max(140, (typing.value.length + 2) * fs * 0.58),
        maxWidth: `calc(100% - ${typing.x * scale}px)`,
        fontFamily: FONT,
      }}
      aria-label={`Texto del dibujo (${Math.round((typing.y / h) * 100)}% hacia abajo)`}
    />
  )
}

function Divider() {
  return <span className="mx-0.5 block h-6 w-px shrink-0 bg-line md:mx-1" />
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
      className={`flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md text-[13px] font-medium disabled:opacity-30 md:h-9 ${text ? 'w-8 md:w-auto md:px-2.5' : 'w-8 md:w-9'} ${
        on ? 'bg-mint-soft text-brand' : 'text-ink-2 hover:bg-sunken'
      }`}
    >
      <Icon className="size-[18px]" strokeWidth={2} aria-hidden />
      {text && <span className="hidden md:inline">{text}</span>}
    </button>
  )
}

