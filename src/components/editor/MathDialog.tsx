import katex from 'katex'
import { Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button, Segmented, Sheet, SheetActions } from '../ui'

/** Botones para armar fórmulas sin saber LaTeX */
const SNIPPETS: { label: string; tex: string; title: string }[] = [
  { label: 'a/b', tex: '\\frac{a}{b}', title: 'Fracción' },
  { label: '√x', tex: '\\sqrt{x}', title: 'Raíz' },
  { label: 'x²', tex: '^{2}', title: 'Potencia' },
  { label: 'xᵢ', tex: '_{i}', title: 'Subíndice' },
  { label: 'Σ', tex: '\\sum_{i=1}^{n}', title: 'Sumatoria' },
  { label: '∫', tex: '\\int_{a}^{b}', title: 'Integral' },
  { label: 'x̄', tex: '\\bar{x}', title: 'Promedio (barra)' },
  { label: 'ŷ', tex: '\\hat{y}', title: 'Sombrero' },
  { label: '≤', tex: '\\le ', title: 'Menor o igual' },
  { label: '≥', tex: '\\ge ', title: 'Mayor o igual' },
  { label: '≠', tex: '\\neq ', title: 'Diferente' },
  { label: '±', tex: '\\pm ', title: 'Más o menos' },
  { label: '×', tex: '\\times ', title: 'Por' },
  { label: '·', tex: '\\cdot ', title: 'Punto (multiplicar)' },
  { label: '∞', tex: '\\infty ', title: 'Infinito' },
  { label: 'α', tex: '\\alpha ', title: 'Alfa' },
  { label: 'β', tex: '\\beta ', title: 'Beta' },
  { label: 'μ', tex: '\\mu ', title: 'Mu (media)' },
  { label: 'σ', tex: '\\sigma ', title: 'Sigma (desviación)' },
  { label: 'π', tex: '\\pi ', title: 'Pi' },
  { label: 'θ', tex: '\\theta ', title: 'Theta' },
  { label: 'Δ', tex: '\\Delta ', title: 'Delta' },
  { label: 'λ', tex: '\\lambda ', title: 'Lambda' },
]

export interface MathEdit {
  kind: 'inline' | 'block'
  /** Posición del nodo; null = fórmula nueva */
  pos: number | null
  latex: string
}

export function MathDialog({
  edit,
  onClose,
  onSave,
  onDelete,
}: {
  edit: MathEdit | null
  onClose: () => void
  onSave: (latex: string, kind: 'inline' | 'block') => void
  onDelete: () => void
}) {
  const [latex, setLatex] = useState('')
  const [kind, setKind] = useState<'inline' | 'block'>('block')
  const [lastEdit, setLastEdit] = useState<MathEdit | null>(null)
  const area = useRef<HTMLTextAreaElement>(null)

  // Al abrir, se llena con la fórmula a editar
  if (edit !== lastEdit) {
    setLastEdit(edit)
    if (edit) {
      setLatex(edit.latex)
      setKind(edit.kind)
    }
  }

  const insert = (tex: string) => {
    const el = area.current
    const start = el?.selectionStart ?? latex.length
    const end = el?.selectionEnd ?? latex.length
    const next = latex.slice(0, start) + tex + latex.slice(end)
    setLatex(next)
    requestAnimationFrame(() => {
      el?.focus()
      const at = start + tex.length
      el?.setSelectionRange(at, at)
    })
  }

  let preview = ''
  let invalid = false
  try {
    preview = latex.trim() ? katex.renderToString(latex, { displayMode: true, throwOnError: true }) : ''
  } catch {
    invalid = true
    preview = katex.renderToString(latex, { displayMode: true, throwOnError: false })
  }

  return (
    <Sheet open={!!edit} onClose={onClose} title={edit?.pos === null ? 'Nueva fórmula' : 'Editar fórmula'}>
      <div className="space-y-4">
        {edit?.pos === null && (
          <Segmented
            label="Dónde va"
            value={kind}
            onChange={setKind}
            options={[
              { value: 'block', label: 'En su propia línea' },
              { value: 'inline', label: 'Dentro del texto' },
            ]}
          />
        )}
        <div
          className={`flex min-h-20 items-center justify-center overflow-x-auto rounded-xl border px-4 py-3 ${invalid ? 'border-danger/40 bg-danger-soft' : 'border-line bg-bg'}`}
          aria-live="polite"
        >
          {latex.trim() ? <div className="text-ink" dangerouslySetInnerHTML={{ __html: preview }} /> : <p className="text-sm text-faint">Aquí ves cómo queda</p>}
        </div>
        <div className="flex flex-wrap gap-1">
          {SNIPPETS.map((s) => (
            <button
              key={s.tex}
              type="button"
              title={s.title}
              onClick={() => insert(s.tex)}
              className="h-9 min-w-9 rounded-md border border-line bg-surface px-2 text-[15px] text-ink hover:border-line-strong hover:bg-bg"
            >
              {s.label}
            </button>
          ))}
        </div>
        <textarea
          ref={area}
          value={latex}
          onChange={(e) => setLatex(e.target.value)}
          rows={2}
          autoFocus
          spellCheck={false}
          autoCapitalize="off"
          placeholder="Ej: R^2 = 1 - \frac{SSE}{SST}"
          className="w-full rounded-lg border border-line bg-surface px-3 py-2.5 font-mono text-[14px] outline-none focus:border-mint focus:ring-4 focus:ring-mint/15"
          aria-label="Fórmula (LaTeX)"
        />
        <p className="text-[12px] text-muted">Escribe la fórmula o arma con los botones. Usa ^ para potencias y _ para subíndices.</p>
      </div>
      <SheetActions
        start={
          edit?.pos !== null ? (
            <Button variant="danger-ghost" icon={Trash2} onClick={onDelete}>
              Eliminar
            </Button>
          ) : undefined
        }
      >
        <Button variant="secondary" onClick={onClose}>
          Cancelar
        </Button>
        <Button disabled={!latex.trim()} onClick={() => onSave(latex.trim(), kind)}>
          Guardar
        </Button>
      </SheetActions>
    </Sheet>
  )
}
