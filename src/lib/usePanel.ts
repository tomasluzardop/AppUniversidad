import { useCallback, useState } from 'react'

/** Panel que se abre y se cierra, y recuerda cómo lo dejaste en este dispositivo */
export function usePanel(key: string, initial = true) {
  const [open, setOpen] = useState(() => {
    try {
      const v = localStorage.getItem(key)
      return v === null ? initial : v === '1'
    } catch {
      return initial
    }
  })
  const set = useCallback(
    (next: boolean | ((o: boolean) => boolean)) => {
      setOpen((o) => {
        const v = typeof next === 'function' ? next(o) : next
        try {
          localStorage.setItem(key, v ? '1' : '0')
        } catch {
          /* sin almacenamiento: solo dura esta sesión */
        }
        return v
      })
    },
    [key],
  )
  return [open, set] as const
}
