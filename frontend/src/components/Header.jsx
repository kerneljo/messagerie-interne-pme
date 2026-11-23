import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { Search } from 'lucide-react'
import NotificationsMenu from './NotificationsMenu'

const TITRES = {
  '/': 'Tableau de bord',
  '/documents': 'Fichiers',
  '/notifications': 'Notifications',
  '/annuaire': 'Annuaire',
  '/admin': 'Administration',
  '/profil': 'Mon profil',
  '/plus': 'Plus',
}

function titrePage(chemin) {
  if (chemin.startsWith('/conversations')) return 'Conversations'
  if (chemin.startsWith('/canaux')) return 'Groupes & canaux'
  if (chemin.startsWith('/admin/')) return 'Administration'
  return TITRES[chemin] ?? 'Fulmar'
}

const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-600'

/* ============================================================
   Recherche globale (raccourci Ctrl/Cmd + K)
   ============================================================ */
function BoutonRecherche({ onClick }) {
  useEffect(() => {
    const surTouche = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        onClick()
      }
    }
    document.addEventListener('keydown', surTouche)
    return () => document.removeEventListener('keydown', surTouche)
  }, [onClick])

  return (
    <>
      {/* Mobile : simple icône */}
      <button
        type="button"
        onClick={onClick}
        aria-label="Rechercher"
        className={`flex size-10 items-center justify-center rounded-full border border-slate-200 bg-papier text-slate-700 shadow-sm transition-colors hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-white/80 dark:shadow-none dark:hover:bg-white/10 md:hidden ${FOCUS}`}
      >
        <Search className="size-5" aria-hidden="true" />
      </button>

      {/* Desktop : faux champ avec raccourci */}
      <button
        type="button"
        onClick={onClick}
        aria-label="Rechercher (Ctrl K)"
        className={`hidden h-10 w-64 items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-500 transition-colors hover:border-slate-300 hover:bg-white dark:border-white/10 dark:bg-white/5 dark:text-white/60 dark:hover:bg-white/10 md:flex lg:w-80 ${FOCUS}`}
      >
        <Search className="size-4 shrink-0" aria-hidden="true" />
        <span className="flex-1 truncate text-left">Rechercher…</span>
        <kbd className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-white/60">
          Ctrl K
        </kbd>
      </button>
    </>
  )
}

/* ============================================================
   Header
   Props optionnelles :
   - onRecherche : ouvre ta recherche / palette de commandes
   ============================================================ */
export default function Header({ onMenu, refEmplacement, onRecherche }) {
  const { pathname } = useLocation()

  return (
    <header className="relative z-10 flex h-16 shrink-0 items-center gap-3 border-b border-slate-200/70 bg-papier px-4 dark:border-white/10 md:px-6">

      {/* Emplacement pour le contenu propre à une page (portail custom) */}
      <div ref={refEmplacement} className="peer min-w-0 flex-1 empty:hidden" />

      {/* Titre */}
      <div className="min-w-0 flex-1 peer-[:not(:empty)]:sr-only">
        <h1 className="truncate text-lg font-bold leading-tight text-slate-900 dark:text-white">
          {titrePage(pathname)}
        </h1>
      </div>

      {/* Actions à droite */}
      <div className="flex shrink-0 items-center gap-2">
        {onRecherche && <BoutonRecherche onClick={onRecherche} />}
        <NotificationsMenu />
      </div>
    </header>
  )
}