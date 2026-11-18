import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { MoreHorizontal } from 'lucide-react'

/* Onglets toujours visibles ; le reste vit dans la page « Plus » */
const PRINCIPALES = ['dashboard', 'messages', 'espaces', 'documents']

/* Champs qui n'ouvrent pas le clavier */
const SANS_CLAVIER = ['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color']

const FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-nav-accent'

const classesOnglet = (actif) =>
  `flex h-full w-full flex-col items-center justify-center gap-0.5 transition-colors ${FOCUS} ${
    actif ? 'text-white' : 'text-white/70 active:text-white'
  }`

function ContenuOnglet({ Icone, libelle, actif, valeur = 0 }) {
  return (
    <>
      <span
        className={`relative flex h-7 w-14 items-center justify-center rounded-full transition-colors ${
          actif ? 'bg-white/10' : ''
        }`}
      >
        <Icone className={`size-5 ${actif ? 'text-nav-accent' : ''}`} aria-hidden="true" />
        {valeur > 0 && (
          <span
            className="absolute right-2 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-nav-badge px-1 text-[9px] font-bold leading-none text-white ring-2 ring-nav-900"
            aria-label={`${valeur} non lu${valeur > 1 ? 's' : ''}`}
          >
            {valeur > 99 ? '99+' : valeur}
          </span>
        )}
      </span>
      <span className={`max-w-full truncate text-[11px] leading-tight ${actif ? 'font-semibold' : 'font-medium'}`}>
        {libelle}
      </span>
    </>
  )
}

export default function NavigationMobile({ entrees, cleActive, valeurs }) {
  const { pathname } = useLocation()

  const principales = entrees.filter((e) => PRINCIPALES.includes(e.cle))
  const secondaires = entrees.filter((e) => !PRINCIPALES.includes(e.cle))
  const plusActif = pathname === '/plus' || secondaires.some((e) => e.cle === cleActive)

  // Dans une conversation ou avec le clavier ouvert, la barre laisse la place à la saisie
  const dansConversation = /^\/conversations\/\d+/.test(pathname)
  const [clavier, setClavier] = useState(false)
  const masquee = dansConversation || clavier

  // Clavier virtuel : seulement sur écran tactile
  useEffect(() => {
    if (!window.matchMedia?.('(pointer: coarse)').matches) return undefined
    const ouvreLeClavier = (el) =>
      (el?.tagName === 'INPUT' && !SANS_CLAVIER.includes(el.type)) ||
      el?.tagName === 'TEXTAREA' ||
      Boolean(el?.isContentEditable)
    const surFocus = (e) => setClavier(ouvreLeClavier(e.target))
    const surBlur = () => setClavier(false)
    document.addEventListener('focusin', surFocus)
    document.addEventListener('focusout', surBlur)
    return () => {
      document.removeEventListener('focusin', surFocus)
      document.removeEventListener('focusout', surBlur)
    }
  }, [])

  // Le contenu réserve (ou non) la hauteur de la barre : voir .zone-sous-nav dans index.css
  useEffect(() => {
    document.documentElement.dataset.navMobile = masquee ? 'masquee' : 'visible'
    return () => {
      delete document.documentElement.dataset.navMobile
    }
  }, [masquee])

  return (
    <nav
      aria-label="Navigation principale"
      ref={(el) => {
        if (!el) return
        if (masquee) el.setAttribute('inert', '')
        else el.removeAttribute('inert')
      }}
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-nav-900 pb-[env(safe-area-inset-bottom)] transition-transform duration-200 motion-reduce:transition-none lg:hidden ${
        masquee ? 'translate-y-full' : 'translate-y-0'
      }`}
    >
      <ul className="flex h-16 items-stretch">
        {principales.map((e) => (
          <li key={e.cle} className="min-w-0 flex-1">
            <Link
              to={e.to}
              aria-current={e.cle === cleActive ? 'page' : undefined}
              className={classesOnglet(e.cle === cleActive)}
            >
              <ContenuOnglet
                Icone={e.icone}
                libelle={e.texteCourt || e.libelle}
                actif={e.cle === cleActive}
                valeur={e.badge ? valeurs[e.badge] : 0}
              />
            </Link>
          </li>
        ))}

        {/* « Plus » navigue vers une vraie page, plus de feuille modale */}
        <li className="min-w-0 flex-1">
          <Link
            to="/plus"
            aria-current={pathname === '/plus' ? 'page' : undefined}
            className={classesOnglet(plusActif)}
          >
            <ContenuOnglet Icone={MoreHorizontal} libelle="Plus" actif={plusActif} />
          </Link>
        </li>
      </ul>
    </nav>
  )
}