import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Toaster } from 'sonner'
import { Layout } from './components/Layout'
import { LogoMark } from './components/Logo'
import { AuthProvider, useAuth } from './lib/auth'
import { SemesterProvider } from './lib/semester'
import { isDemo } from './lib/supabase'
import { useIsMobile } from './lib/useMediaQuery'
import { Cuaderno } from './pages/Cuaderno'
import { CuadernoMateria } from './pages/CuadernoMateria'
import { Login } from './pages/Login'
import { Pendientes } from './pages/Pendientes'
import { Planner } from './pages/Planner'
import { Schedule } from './pages/Schedule'
import { Semesters } from './pages/Semesters'
import { Subjects } from './pages/Subjects'
import { Today } from './pages/Today'

// El editor del cuaderno pesa bastante: se descarga solo al abrir una página
const CuadernoPagina = lazy(() => import('./pages/CuadernoPagina').then((m) => ({ default: m.CuadernoPagina })))

function Gate() {
  const { session } = useAuth()
  const { pathname } = useLocation()

  if (session === undefined) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <LogoMark className="animate-shimmer size-10" />
      </div>
    )
  }
  // En desarrollo, /vista-login muestra el login aunque estemos en modo demo
  if ((!isDemo && !session) || (import.meta.env.DEV && pathname === '/vista-login')) return <Login />

  return (
    // key: si cambia el usuario, se recargan todos sus datos desde cero
    <SemesterProvider key={session?.user.id ?? 'demo'}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Today />} />
          <Route path="planner" element={<Planner />}>
            <Route index element={<Navigate to="horario" replace />} />
            <Route path="horario" element={<Schedule />} />
            <Route path="materias" element={<Subjects />} />
            <Route path="semestre" element={<Semesters />} />
          </Route>
          <Route path="pendientes" element={<Pendientes />} />
          <Route path="cuaderno" element={<Cuaderno />} />
          <Route path="cuaderno/:subjectId" element={<CuadernoMateria />} />
          <Route path="cuaderno/:subjectId/:pageId" element={
              <Suspense fallback={<div className="mx-auto mt-16 h-9 max-w-[720px] animate-pulse rounded-md bg-sunken" />}>
                <CuadernoPagina />
              </Suspense>
            } />
          {/* Direcciones anteriores */}
          <Route path="horario" element={<Navigate to="/planner/horario" replace />} />
          <Route path="materias" element={<Navigate to="/planner/materias" replace />} />
          <Route path="semestres" element={<Navigate to="/planner/semestre" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </SemesterProvider>
  )
}

function Toasts() {
  const mobile = useIsMobile()
  return (
    <Toaster
      position={mobile ? 'top-center' : 'bottom-right'}
      offset={mobile ? { top: 'calc(env(safe-area-inset-top) + 12px)' } : 24}
      toastOptions={{
        classNames: {
          toast: '!rounded-lg !border !border-line !bg-surface !text-ink !shadow-md !font-sans !text-sm !gap-2.5',
          description: '!text-muted',
          icon: '!text-mint',
        },
      }}
    />
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Gate />
        <Toasts />
      </AuthProvider>
    </BrowserRouter>
  )
}
