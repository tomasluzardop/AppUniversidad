import { useState } from 'react'

/** Apariencia de la app. Por ahora arranca en claro. */
export type Theme = 'claro' | 'oscuro' | 'auto'

const KEY = 'lumo:tema'
const media = () => window.matchMedia('(prefers-color-scheme: dark)')

export function getTheme(): Theme {
  const t = localStorage.getItem(KEY)
  return t === 'oscuro' || t === 'auto' ? t : 'claro'
}

/** Pone data-theme en <html> y el color de la barra del navegador / iPhone */
export function applyTheme(theme: Theme = getTheme()) {
  const dark = theme === 'oscuro' || (theme === 'auto' && media().matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0F1620' : '#FFFFFF')
}

/** Al abrir la app: aplica el tema guardado y, en automático, sigue al iPhone o al computador */
export function startTheme() {
  applyTheme()
  media().addEventListener('change', () => applyTheme())
}

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(getTheme)
  const setTheme = (t: Theme) => {
    localStorage.setItem(KEY, t)
    setThemeState(t)
    applyTheme(t)
  }
  return [theme, setTheme] as const
}
