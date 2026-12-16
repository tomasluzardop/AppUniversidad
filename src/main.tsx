import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import '@fontsource-variable/manrope'
import './index.css'
import App from './App.tsx'
import { startTheme } from './lib/theme'

startTheme()

/*
 * Actualizaciones de la app instalada (iPhone / computador).
 * Las apps instaladas casi nunca se recargan solas: al volver a ellas solo se
 * "despiertan". Por eso buscamos una versión nueva cada vez que vuelves a la app
 * y cada 30 minutos. Si la hay, se instala y la app se recarga sola.
 */
registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (!registration) return
    const check = () => {
      if (navigator.onLine) registration.update().catch(() => {})
    }
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check()
    })
    window.addEventListener('focus', check)
    setInterval(check, 30 * 60 * 1000)
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
