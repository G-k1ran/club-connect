import {
  StrictMode,
  Suspense,
  lazy,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Auth } from './ui'
import { restore, setToken, type Profile } from './api'
import { Home, Directory, Events, PublicLayout } from './public'
import { AccountPage } from './account'
import { Dashboard, Notifications, Workspace } from './workspace'
import { CheckIn, VerifyCertificate } from './attendance'
import { Administration, ProfileSettings } from './settings'
import { Calendar } from './calendar'
import { Assistant, SearchPage } from './discovery'
import { Discussions } from './community'
import { Recruitment, RecruitmentWorkspace } from './recruitment'
import { Finance } from './finance'
import './styles.css'

function CertificateRoute() {
  return <VerifyCertificate id={useParams().id ?? ''} />
}
const Analytics = lazy(() => import('./analytics').then((module) => ({ default: module.Analytics })))
const query = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 20000 } } })
function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let mounted = true
    void restore().then((s) => {
      if (mounted) {
        setProfile(s?.profile ?? null)
        setReady(true)
      }
    })
    return () => {
      mounted = false
    }
  }, [])
  return (
    <Auth.Provider
      value={{
        profile,
        ready,
        update(session) {
          setToken(session?.accessToken)
          setProfile(session?.profile ?? null)
          query.clear()
        },
      }}
    >
      {children}
    </Auth.Provider>
  )
}

function SiteFrame() {
  const activeSurface = useRef<HTMLElement | null>(null)
  function clearTilt() {
    activeSurface.current?.classList.remove('tilt-active')
    activeSurface.current = null
  }
  function movePointer(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      return
    const frame = event.currentTarget
    frame.style.setProperty('--scene-x', `${(event.clientX / window.innerWidth - 0.5) * -10}px`)
    frame.style.setProperty('--scene-y', `${(event.clientY / window.innerHeight - 0.5) * -10}px`)
    const surface = (event.target as HTMLElement).closest<HTMLElement>(
      '.card, .dashboard-grid > *, .calendar-grid, .calendar-details',
    )
    if (!surface) {
      clearTilt()
      return
    }
    if (activeSurface.current !== surface) clearTilt()
    const bounds = surface.getBoundingClientRect()
    surface.style.setProperty('--tilt-x', `${((event.clientX - bounds.left) / bounds.width - 0.5) * 5}deg`)
    surface.style.setProperty('--tilt-y', `${(0.5 - (event.clientY - bounds.top) / bounds.height) * 5}deg`)
    surface.classList.add('tilt-active')
    activeSurface.current = surface
  }
  return (
    <div className="app-shell" onPointerMove={movePointer} onPointerLeave={clearTilt}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Home />} />
          <Route path="clubs" element={<Directory />} />
          <Route path="clubs/:club/discussions" element={<Discussions />} />
          <Route path="events" element={<Events />} />
          <Route path="calendar" element={<Calendar />} />
          <Route path="search" element={<SearchPage />} />
          <Route path="recruitment" element={<Recruitment />} />
          <Route path="check-in" element={<CheckIn />} />
          <Route path="certificates/:id" element={<CertificateRoute />} />
          {(['login', 'register', 'forgot', 'verify', 'reset'] as const).map((mode) => (
            <Route key={mode} path={mode} element={<AccountPage key={mode} mode={mode} />} />
          ))}
        </Route>
        <Route path="dashboard" element={<Workspace />}>
          <Route index element={<Dashboard />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="profile" element={<ProfileSettings />} />
          <Route path="assistant" element={<Assistant />} />
          <Route path="recruitment" element={<RecruitmentWorkspace />} />
          <Route path="finance" element={<Finance />} />
          <Route
            path="analytics"
            element={
              <Suspense fallback={<p role="status">Loading analytics…</p>}>
                <Analytics />
              </Suspense>
            }
          />
          <Route path="administration" element={<Administration />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={query}>
      <BrowserRouter>
        <AuthProvider>
          <SiteFrame />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
