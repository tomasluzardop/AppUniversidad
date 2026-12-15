import { Node, NodeViewWrapper, ReactNodeViewRenderer, type Editor, type NodeViewProps } from '@tiptap/react'
import { ImageOff, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { noteImageUrl, uploadNoteImage } from '../../lib/uploads'
import { Spinner } from '../ui'

/** Fotos que se están subiendo en esta sesión */
const uploadingNow = new Set<string>()

const SIZES = [
  { key: 'pequena', label: 'S', name: 'Pequeña', width: '40%' },
  { key: 'mediana', label: 'M', name: 'Mediana', width: '70%' },
  { key: 'completa', label: 'L', name: 'Completa', width: '100%' },
] as const

/** Foto dentro de una página (del tablero, de la galería o pegada) */
export const NoteImage = Node.create({
  name: 'noteImage',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => ({
    uid: { default: null },
    /** Dónde está guardada (con cuenta) */
    path: { default: null },
    /** La imagen misma (modo demo) o una vista previa mientras sube */
    src: { default: null },
    size: { default: 'mediana' },
  }),
  parseHTML: () => [{ tag: 'figure[data-note-image]' }],
  renderHTML: ({ HTMLAttributes }) => ['figure', { 'data-note-image': '', 'data-path': HTMLAttributes.path ?? '' }],
  addNodeView() {
    return ReactNodeViewRenderer(ImageView)
  },
})

function ImageView({ node, selected, updateAttributes, deleteNode, editor }: NodeViewProps) {
  const { uid, path, src, size } = node.attrs as { uid: string | null; path: string | null; src: string | null; size: string }
  // Si se recargó la página a mitad de una subida, esa foto se perdió
  const uploading = !!uid && uploadingNow.has(uid) && !path
  const [url, setUrl] = useState<string | null>(src)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    if (src) {
      setUrl(src)
      return
    }
    if (!path) return
    noteImageUrl(path)
      .then((u) => alive && setUrl(u))
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [path, src])

  const width = SIZES.find((s) => s.key === size)?.width ?? '70%'
  const lost = !uploading && !path && (!src || src.startsWith('blob:'))

  return (
    <NodeViewWrapper className="note-image my-3" data-drag-handle>
      <div className="relative mx-auto" style={{ width, maxWidth: '100%' }}>
        {failed || lost ? (
          <div className="flex h-32 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line-strong bg-sunken text-sm text-muted">
            <ImageOff className="size-5" aria-hidden />
            {lost ? 'Esta foto no alcanzó a subirse' : 'No se pudo cargar la foto'}
          </div>
        ) : url ? (
          <img
            src={url}
            alt=""
            draggable={false}
            className={`block w-full rounded-xl border border-line bg-surface ${selected ? 'ring-2 ring-mint ring-offset-2 ring-offset-bg' : ''} ${uploading ? 'opacity-60' : ''}`}
          />
        ) : (
          <div className="h-40 animate-pulse rounded-xl bg-sunken" />
        )}
        {uploading && (
          <span className="absolute top-2 left-2 flex items-center gap-1.5 rounded-full bg-surface/95 px-2.5 py-1 text-[12px] font-medium text-ink-2 shadow-sm">
            <Spinner className="size-3" /> Subiendo…
          </span>
        )}
        {selected && editor.isEditable && !uploading && (
          <div className="animate-pop absolute top-2 right-2 flex items-center gap-0.5 rounded-lg border border-line bg-surface p-0.5 shadow-md" contentEditable={false}>
            {SIZES.map((s) => (
              <button
                key={s.key}
                type="button"
                title={s.name}
                aria-label={`Tamaño ${s.name.toLowerCase()}`}
                onClick={() => updateAttributes({ size: s.key })}
                className={`h-7 w-7 rounded-md text-[12px] font-semibold ${size === s.key ? 'bg-mint-soft text-brand' : 'text-ink-2 hover:bg-sunken'}`}
              >
                {s.label}
              </button>
            ))}
            <span className="mx-0.5 h-4 w-px bg-line" />
            <button type="button" title="Eliminar foto" aria-label="Eliminar foto" onClick={deleteNode} className="flex size-7 items-center justify-center rounded-md text-danger hover:bg-danger-soft">
              <Trash2 className="size-4" />
            </button>
          </div>
        )}
      </div>
    </NodeViewWrapper>
  )
}

/** Busca un nodo por su `uid` (para actualizarlo cuando termina de subir) */
function findByUid(editor: Editor, uid: string) {
  let found: number | null = null
  editor.state.doc.descendants((n, pos) => {
    if (found !== null) return false
    if (n.attrs?.uid === uid) found = pos
  })
  return found
}

/** Inserta fotos donde está el cursor (o en `at`) y las sube */
export function insertImages(editor: Editor, files: File[], pageId: string, at?: number) {
  const images = files.filter((f) => f.type.startsWith('image/'))
  if (!images.length) return false
  let pos = at ?? editor.state.selection.to
  for (const file of images) {
    const uid = crypto.randomUUID()
    const preview = URL.createObjectURL(file)
    uploadingNow.add(uid)
    editor.chain().focus().insertContentAt(pos, { type: 'noteImage', attrs: { uid, src: preview } }).run()
    pos = editor.state.selection.to
    uploadNoteImage(file, pageId)
      .then(({ path, src }) => {
        const p = findByUid(editor, uid)
        if (p === null) return
        editor.view.dispatch(editor.state.tr.setNodeMarkup(p, undefined, { ...editor.state.doc.nodeAt(p)!.attrs, path, src }))
      })
      .catch((e) => {
        const p = findByUid(editor, uid)
        if (p !== null) editor.view.dispatch(editor.state.tr.delete(p, p + editor.state.doc.nodeAt(p)!.nodeSize))
        toast.error((e as Error).message)
      })
      .finally(() => {
        uploadingNow.delete(uid)
        setTimeout(() => URL.revokeObjectURL(preview), 5000)
      })
  }
  return true
}

/** Abre el selector de fotos del dispositivo (en el celular ofrece la cámara) */
export function pickImages(editor: Editor, pageId: string) {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'image/*'
  input.multiple = true
  input.onchange = () => {
    if (input.files?.length) insertImages(editor, Array.from(input.files), pageId)
  }
  input.click()
}
