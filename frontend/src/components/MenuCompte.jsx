import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation } from 'react-router-dom'
import { ChevronsUpDown, LogOut, Settings, User } from 'lucide-react'
import { Avatar } from './ui'

const ANNEAU_FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-nav-accent focus-visible:ring-offset-2 focus-visible:ring-offset-nav-900'

const ITEM_BASE =
  'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-nav-accent'

// Marge supplémentaire (px) de chaque côté du menu quand la barre est dépliée.
// Augmente cette valeur pour décoller davantage le menu du bord droit.
const MARGE_MENU = 4
const LARGEUR_MENU_REPLIE = 240

// 1. On regroupe tout sous "Paramètres"
const LIENS_MENU = [
  { to: '/profil', libelle: 'Mon profil', icone: User },
  { to: '/parametres/securite', libelle: 'Paramètres', icone: Settings },
]

function ItemLien({ lien, actif }) {
  const Icone = lien.icone
  return (
    <Link
      to={lien.to}
      role="menuitem"
      tabIndex={-1}
      aria-current={actif ? 'page' : undefined}
      className={`${ITEM_BASE} ${
        actif ? 'bg-white/10 text-white' : 'text-white/75 hover:bg-white/5 hover:text-white'
      }`}
    >
      <Icone className="size-4 shrink-0" aria-hidden="true" />
      {lien.libelle}
    </Link>
  )
}

export default function MenuCompte({ utilisateur, replie, onDeconnexion }) {
  const [ouvert, setOuvert] = useState(false)
  const [pos, setPos] = useState(null)
  const declencheur = useRef(null)
  const menu = useRef(null)
  const { pathname } = useLocation()

  const nomComplet = `${utilisateur.prenom ?? ''} ${utilisateur.nom ?? ''}`.trim()

  // 2. On considère que l'utilisateur est "sur la page paramètres" s'il est sur n'importe quelle section (sécurité, appareils, apparence)
  const surPageCompte = pathname === '/profil' || pathname.startsWith('/parametres')

  function basculer() {
    if (ouvert) {
      setOuvert(false)
      return
    }
    const r = declencheur.current.getBoundingClientRect()
    setPos(
      replie
        ? { left: r.right + 12, bottom: window.innerHeight - r.bottom }
        : {
            left: r.left + MARGE_MENU,
            bottom: window.innerHeight - r.top + 8,
            width: r.width - MARGE_MENU * 2,
          },
    )
    setOuvert(true)
  }

  useEffect(() => {
    setOuvert(false)
  }, [pathname])

  useEffect(() => {
    if (ouvert) menu.current?.querySelector('[role="menuitem"]')?.focus()
  }, [ouvert])

  useEffect(() => {
    if (!ouvert) return undefined

    function clicExterieur(e) {
      if (menu.current?.contains(e.target) || declencheur.current?.contains(e.target)) return
      setOuvert(false)
    }
    function surTouche(e) {
      if (e.key === 'Escape') {
        setOuvert(false)
        declencheur.current?.focus()
      }
    }
    const fermer = () => setOuvert(false)

    document.addEventListener('mousedown', clicExterieur)
    document.addEventListener('keydown', surTouche)
    window.addEventListener('resize', fermer)
    return () => {
      document.removeEventListener('mousedown', clicExterieur)
      document.removeEventListener('keydown', surTouche)
      window.removeEventListener('resize', fermer)
    }
  }, [ouvert])

  function surToucheMenu(e) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    const items = [...menu.current.querySelectorAll('[role="menuitem"]')]
    const index = items.indexOf(document.activeElement)
    let suivant = index
    if (e.key === 'ArrowDown') suivant = (index + 1) % items.length
    if (e.key === 'ArrowUp') suivant = (index - 1 + items.length) % items.length
    if (e.key === 'Home') suivant = 0
    if (e.key === 'End') suivant = items.length - 1
    items[suivant]?.focus()
  }

  return (
    <>
      <button
        ref={declencheur}
        type="button"
        onClick={basculer}
        aria-haspopup="menu"
        aria-expanded={ouvert}
        aria-label="Menu du compte"
        title={replie ? nomComplet : undefined}
        className={`flex items-center rounded-xl transition-colors ${ANNEAU_FOCUS} ${
          replie ? 'mx-auto size-12 justify-center rounded-full' : 'w-full gap-3 px-2.5 py-2'
        } ${ouvert || surPageCompte ? 'bg-white/10' : 'hover:bg-white/5'}`}
      >
        <Avatar
          prenom={utilisateur.prenom}
          nom={utilisateur.nom}
          taille="sm"
          photoUrl={utilisateur.photo_url}
        />
        {!replie && (
          <>
            <div className="min-w-0 flex-1 text-left">
              <p className="truncate text-sm font-semibold text-white">{nomComplet}</p>
              <p className="truncate text-xs text-white/60">{utilisateur.role?.libelle}</p>
            </div>
            <ChevronsUpDown className="size-4 shrink-0 text-white/50" aria-hidden="true" />
          </>
        )}
      </button>

      {ouvert &&
        pos &&
        createPortal(
          <div
            ref={menu}
            role="menu"
            aria-label="Compte"
            onKeyDown={surToucheMenu}
            style={{
              left: pos.left,
              bottom: pos.bottom,
              width: pos.width,
              // Largeur minimale uniquement quand la barre est repliée :
              // déplié, le menu ne doit pas dépasser la largeur du bouton.
              minWidth: replie ? LARGEUR_MENU_REPLIE : undefined,
            }}
            className="fixed z-60 rounded-xl bg-nav-800 p-2 shadow-xl ring-1 ring-white/10"
          >
            {/* Liste des liens - On attaque directement, sans en-tête redondant */}
            <div className="space-y-1 px-1">
              {LIENS_MENU.map((lien) => (
                <ItemLien
                  key={lien.to}
                  lien={lien}
                  actif={pathname === lien.to}
                />
              ))}
            </div>

            {/* Séparateur unique + Déconnexion */}
            <div className="mt-2 border-t border-white/10 px-1 pt-2">
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => {
                  setOuvert(false)
                  onDeconnexion()
                }}
                className={`${ITEM_BASE} text-red-300/80 hover:bg-red-500/10 hover:text-red-400`}
              >
                <LogOut className="size-4 shrink-0" aria-hidden="true" />
                Se déconnecter
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
