import { useEffect, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { MessagerieProvider } from '../MessagerieContext'
import Sidebar from './Sidebar'
import Header from './Header'
import NotificationsTempsReel from './NotificationsTempsReel'

const ROUTE_DEFAUT_MOBILE = '/conversations'

export default function Layout() {
  const { pathname } = useLocation()
  const navigate = useNavigate()

  // ✅ Ref pour le portail du Header (utilisée par les pages pour injecter du contenu)
  const refEmplacement = useRef(null)

  const pleinePage =
    pathname.startsWith('/conversations') || pathname.startsWith('/canaux')

  const [sidebarRepliee, setSidebarRepliee] = useState(
    () => localStorage.getItem('sidebarRepliee') === 'true'
  )

  function basculerRepli() {
    setSidebarRepliee((v) => {
      const nouveau = !v
      localStorage.setItem('sidebarRepliee', String(nouveau))
      return nouveau
    })
  }

  useEffect(() => {
    if (pathname !== '/') return
    const estMobile = window.matchMedia('(max-width: 1023px)').matches
    if (estMobile) {
      navigate(ROUTE_DEFAUT_MOBILE, { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <MessagerieProvider>
      {/* Écoute temps réel des notifications (son + page Notifications) : monté une seule fois */}
      <NotificationsTempsReel />

      <div className="flex h-dvh bg-slate-50 text-slate-800 dark:bg-slate-100">
        <div className="h-full lg:flex">
          <Sidebar replie={sidebarRepliee} onBasculerRepli={basculerRepli} />
        </div>

        <div className="flex min-w-0 flex-1 flex-col">
          {!pleinePage && <Header refEmplacement={refEmplacement} />}
          <main
            className={`zone-sous-nav min-h-0 flex-1 bg-slate-50 dark:bg-slate-100 ${
              pleinePage ? 'overflow-hidden' : 'overflow-y-auto'
            }`}
          >
            {/* On passe la ref aux pages via l'Outlet */}
            <Outlet context={{ refEmplacement }} />
          </main>
        </div>
      </div>
    </MessagerieProvider>
  )
}
