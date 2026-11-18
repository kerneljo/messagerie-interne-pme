import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, NavLink, useLocation } from 'react-router-dom'
import {
  ChevronLeft,
  ChevronRight,
  Contact,
  FolderOpen,
  Hash,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  Shapes,
  ShieldCheck,
  Star,
  Users,
} from 'lucide-react'
import { useAuth } from '../AuthContext'
import { useMessagerie } from '../MessagerieContext'
import useFavoris from '../hooks/useFavoris'
import { salleDe } from '../salle'
import { Avatar } from './ui'
import ConfirmationModal from './ConfirmationModal'
import NavigationMobile from './NavigationMobile'

const LOGO = '/assets/fulmar-logo.png'
const NB_ESPACES = 5

/* Page qui centralise groupes et canaux (consultation, création, gestion) */
const ROUTE_ESPACES = '/canaux'

const TYPES_ESPACE = ['GROUPE', 'CANAL']

const ENTREES = [
  { cle: 'dashboard', to: '/', end: true, libelle: 'Tableau de bord', texteCourt: 'Accueil', icone: LayoutDashboard },
  { cle: 'messages', to: '/conversations', libelle: 'Conversations', texteCourt: 'Messages', icone: MessageCircle, badge: 'messages' },
  { cle: 'espaces', to: ROUTE_ESPACES, libelle: 'Groupes & canaux', texteCourt: 'Espaces', icone: Shapes, badge: 'espaces' },
  { cle: 'documents', to: '/documents', libelle: 'Fichiers', texteCourt: 'Fichiers', icone: FolderOpen },
  { cle: 'annuaire', to: '/annuaire', libelle: 'Annuaire', texteCourt: 'Annuaire', icone: Contact },
  { cle: 'admin', to: '/admin', libelle: 'Administration', texteCourt: 'Admin', icone: ShieldCheck, reservee: true },
]

const ANNEAU_FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-nav-accent focus-visible:ring-offset-2 focus-visible:ring-offset-nav-900'

/* ============================================================
   Utilitaires
   ============================================================ */
function trouverEntreeActive(entrees, pathname, salle) {
  let meilleure = null
  for (const e of entrees) {
    const correspond = e.end ? pathname === e.to : pathname === e.to || pathname.startsWith(`${e.to}/`)
    if (correspond && (!meilleure || e.to.length > meilleure.to.length)) meilleure = e
  }
  return meilleure ?? entrees.find((e) => e.cle === salle) ?? null
}

function estSaisie(cible) {
  return ['INPUT', 'SELECT', 'TEXTAREA'].includes(cible?.tagName) || cible?.isContentEditable
}

function useBureau() {
  const requete = '(min-width: 1024px)'
  const [bureau, setBureau] = useState(() => window.matchMedia(requete).matches)
  useEffect(() => {
    const mq = window.matchMedia(requete)
    const maj = () => setBureau(mq.matches)
    mq.addEventListener('change', maj)
    return () => mq.removeEventListener('change', maj)
  }, [])
  return bureau
}

/* ============================================================
   Pastille de compteur
   ============================================================ */
function Pastille({ valeur, compacte }) {
  if (!valeur || valeur <= 0) return null
  const texte = valeur > 99 ? '99+' : valeur
  return (
    <span
      className={`flex items-center justify-center rounded-full bg-nav-badge font-bold text-white ${
        compacte
          ? 'absolute right-1 top-1 h-4 min-w-4 px-1 text-[9px] ring-2 ring-nav-900'
          : 'h-5 min-w-5 px-1.5 text-[11px]'
      }`}
      aria-label={`${valeur} élément${valeur > 1 ? 's' : ''} non lu${valeur > 1 ? 's' : ''}`}
    >
      {texte}
    </span>
  )
}

/* ============================================================
   Infobulle
   ============================================================ */
function InfoBulle({ texte, actif, children, className = 'block' }) {
  const [pos, setPos] = useState(null)

  useEffect(() => {
    if (!actif) setPos(null)
  }, [actif])

  const afficher = (e) => {
    if (!actif || !texte) return
    const r = e.currentTarget.getBoundingClientRect()
    setPos({ top: r.top + r.height / 2, left: r.right + 12 })
  }
  const masquer = () => setPos(null)

  return (
    <div
      className={className}
      onMouseEnter={afficher}
      onMouseLeave={masquer}
      onFocus={afficher}
      onBlur={masquer}
    >
      {children}
      {pos &&
        createPortal(
          <div
            role="tooltip"
            style={{ top: pos.top, left: pos.left }}
            className="pointer-events-none fixed z-[60] -translate-y-1/2 whitespace-nowrap rounded-lg bg-nav-800 px-3 py-1.5 text-xs font-medium text-white shadow-lg ring-1 ring-white/10"
          >
            {texte}
          </div>,
          document.body,
        )}
    </div>
  )
}

/* ============================================================
   Entrée de navigation
   ============================================================ */
function Entree({ entree, actif, valeur = 0, replie }) {
  const Icone = entree.icone
  const texteInfo = valeur > 0 ? `${entree.libelle} (${valeur})` : entree.libelle

  return (
    <InfoBulle texte={texteInfo} actif={replie}>
      <NavLink
        to={entree.to}
        end={entree.end}
        className={`group relative flex items-center rounded-xl transition-colors duration-200 ${ANNEAU_FOCUS} ${
          replie ? 'h-14 flex-col justify-center gap-0.5 px-1' : 'h-11 gap-3 px-3'
        } ${
          actif
            ? 'bg-white/10 font-semibold text-white'
            : 'font-medium text-white/70 hover:bg-white/5 hover:text-white'
        }`}
      >
        {actif && (
          <span
            className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-nav-accent"
            aria-hidden="true"
          />
        )}

        <Icone
          className={`size-5 shrink-0 transition-colors ${actif ? 'text-nav-accent' : ''}`}
          aria-hidden="true"
        />

        {replie ? (
          <span className="max-w-full truncate text-[11px] font-medium leading-tight">
            {entree.texteCourt || entree.libelle}
          </span>
        ) : (
          <>
            <span className="flex-1 truncate">{entree.libelle}</span>
            <Pastille valeur={valeur} />
          </>
        )}

        {replie && <Pastille valeur={valeur} compacte />}
      </NavLink>
    </InfoBulle>
  )
}

/* ============================================================
   Accès rapide : favoris, ou récents si aucun favori
   ============================================================ */
function IconeEspace({ espace }) {
  if (espace.type === 'CANAL') {
    return espace.emoji_canal && espace.emoji_canal !== '#' ? (
      <span aria-hidden="true">{espace.emoji_canal}</span>
    ) : (
      <Hash className="size-3.5" aria-hidden="true" />
    )
  }
  return <Users className="size-3.5" aria-hidden="true" />
}

function nomEspace(espace) {
  return espace.type === 'CANAL' ? espace.identifiant_canal : espace.titre
}

function AccesRapide({ espaces, titre, estFavoris, replie, pathname, nonLus }) {
  if (replie && espaces.length === 0) return null

  return (
    <section aria-label={titre} className="mt-3 border-t border-white/10 pt-3">
      {!replie && (
        <div className="mb-1 flex items-center justify-between px-4">
          <Link
            to={ROUTE_ESPACES}
            className={`flex items-center gap-1.5 rounded-md text-[11px] font-bold uppercase tracking-[0.16em] text-white/55 transition hover:text-white ${ANNEAU_FOCUS}`}
            title="Voir tous les groupes et canaux"
          >
            {estFavoris && <Star className="size-3 fill-current" aria-hidden="true" />}
            {titre}
          </Link>
        </div>
      )}

      <ul className={replie ? 'flex flex-col items-center gap-2' : 'space-y-0.5 px-2'}>
        {espaces.length === 0 && !replie && (
          <li className="px-2 py-1.5 text-[11px] text-white/40">
            Aucun groupe ni canal.{' '}
            <Link to={ROUTE_ESPACES} className="text-nav-accent hover:text-white">
              Découvrir →
            </Link>
          </li>
        )}

        {espaces.map((c) => {
          const actif = pathname === `/conversations/${c.reference_conversation}`
          const nom = nomEspace(c)
          const n = nonLus.has(c.reference_conversation) ? (c.non_lus > 0 ? c.non_lus : 1) : 0
          return (
            <li key={c.reference_conversation}>
              <InfoBulle texte={c.type === 'CANAL' ? `#${nom}` : nom} actif={replie}>
                <NavLink
                  to={`/conversations/${c.reference_conversation}`}
                  className={`relative flex items-center transition-colors ${ANNEAU_FOCUS} ${
                    replie
                      ? `size-12 justify-center rounded-full ${actif ? 'bg-white/10' : 'hover:bg-white/5'}`
                      : `h-9 gap-2.5 rounded-lg px-2 ${actif ? 'bg-white/10 text-white' : 'text-white/70 hover:bg-white/5 hover:text-white'}`
                  }`}
                >
                  <span className="flex size-5 shrink-0 items-center justify-center text-sm">
                    <IconeEspace espace={c} />
                  </span>
                  {!replie && <span className="flex-1 truncate text-sm font-medium">{nom}</span>}
                  {!replie && n > 0 && <Pastille valeur={n} />}
                  {replie && n > 0 && (
                    <span
                      className="absolute right-1 top-1 size-2.5 rounded-full bg-nav-badge ring-2 ring-nav-900"
                      aria-hidden="true"
                    />
                  )}
                </NavLink>
              </InfoBulle>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/* ============================================================
   Sidebar (grand écran) + barre de navigation du bas (petit écran)
   ============================================================ */
export default function Sidebar({ replie: repliePrefere, onBasculerRepli }) {
  const { utilisateur, deconnexion } = useAuth()
  const { conversations, canaux, conversationsNonLues } = useMessagerie()
  const { favoris } = useFavoris(utilisateur?.matricule)
  const { pathname } = useLocation()
  const bureau = useBureau()

  const [confirmationOuverte, setConfirmationOuverte] = useState(false)
  const [deconnexionEnCours, setDeconnexionEnCours] = useState(false)

  const replie = Boolean(repliePrefere)

  const estAdmin = utilisateur?.role?.libelle === 'Administrateur'
  const salle = salleDe(pathname)

  // Tous les groupes et canaux, sans doublon (les plus récents d'abord, comme la liste)
  const espaces = useMemo(() => {
    const vus = new Set()
    const liste = []
    for (const c of [...(conversations ?? []), ...(canaux ?? []).map((x) => ({ type: 'CANAL', ...x }))]) {
      if (!TYPES_ESPACE.includes(c.type) || vus.has(c.reference_conversation)) continue
      vus.add(c.reference_conversation)
      liste.push(c)
    }
    return liste
  }, [conversations, canaux])

  // Conversations non lues, séparées en messages directs / groupes et canaux
  const nonLus = useMemo(
    () => new Set((conversationsNonLues ?? []).map((x) => x?.reference_conversation ?? x)),
    [conversationsNonLues],
  )
  const typeDe = useMemo(() => {
    const t = new Map()
    for (const c of conversations ?? []) t.set(c.reference_conversation, c.type)
    for (const c of espaces) t.set(c.reference_conversation, c.type)
    return t
  }, [conversations, espaces])

  let nbMessages = 0
  let nbEspaces = 0
  for (const ref of nonLus) {
    if (TYPES_ESPACE.includes(typeDe.get(ref))) nbEspaces += 1
    else nbMessages += 1
  }

  // Favoris (dans l'ordre où ils ont été ajoutés), sinon les récents
  const favorisPresents = favoris
    .map((ref) => espaces.find((c) => c.reference_conversation === ref))
    .filter(Boolean)
  const estFavoris = favorisPresents.length > 0
  const accesRapide = (estFavoris ? favorisPresents : espaces).slice(0, NB_ESPACES)

  useEffect(() => {
    document.documentElement.dataset.salle = salle
  }, [salle])

  const entrees = ENTREES.filter((e) => !e.reservee || estAdmin)

  const cleActive = trouverEntreeActive(entrees, pathname, salle)?.cle

  const valeurs = { messages: nbMessages + nbEspaces, espaces: 0 }

  useEffect(() => {
    function surTouche(e) {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return
      if (e.key.toLowerCase() === 'b' && bureau && !estSaisie(e.target)) {
        e.preventDefault()
        onBasculerRepli()
      }
    }
    document.addEventListener('keydown', surTouche)
    return () => document.removeEventListener('keydown', surTouche)
  }, [bureau, onBasculerRepli])

  async function confirmerDeconnexion() {
    setDeconnexionEnCours(true)
    try {
      await deconnexion()
      setConfirmationOuverte(false)
    } finally {
      setDeconnexionEnCours(false)
    }
  }

  return (
    <>
      {/* ===== Grand écran : barre latérale ===== */}
      <aside
        className={`hidden shrink-0 flex-col bg-nav-900 transition-[width] duration-200 dark:border-r dark:border-white/10 lg:relative lg:flex ${
          replie ? 'w-20' : 'w-64'
        }`}
        aria-label="Navigation principale"
      >
        {/* ===== En-tête ===== */}
        <div className={`flex items-center ${replie ? 'justify-center pt-5' : 'gap-2 pl-4 pt-6'}`}>
          {!replie && (
            <>
              <img
                src={LOGO}
                alt=""
                className="size-9 shrink-0"
                style={{ filter: 'brightness(0) invert(1)' }}
              />
              <span className="flex-1 font-display text-xl font-extrabold leading-none text-white">
                Fulmar
              </span>
            </>
          )}

          <button
            type="button"
            onClick={onBasculerRepli}
            className={`flex h-9 shrink-0 items-center justify-center bg-white/10 text-white/80 transition-colors duration-200 hover:bg-white/20 hover:text-white ${
              replie ? 'size-9 rounded-full' : 'w-11 rounded-l-full'
            } ${ANNEAU_FOCUS}`}
            aria-label={replie ? 'Déplier le menu' : 'Replier le menu'}
            aria-expanded={!replie}
            title={replie ? 'Déplier (Ctrl + B)' : 'Replier (Ctrl + B)'}
          >
            {replie ? (
              <ChevronRight className="size-5" strokeWidth={2.5} aria-hidden="true" />
            ) : (
              <ChevronLeft className="size-5" strokeWidth={2.5} aria-hidden="true" />
            )}
          </button>
        </div>

        {/* ===== Navigation ===== */}
        <nav className={`flex-1 overflow-y-auto overflow-x-hidden ${replie ? 'pt-4' : 'pt-6'}`} aria-label="Menu">
          <div className={`px-2 ${replie ? 'space-y-1' : 'space-y-1.5'}`}>
            {entrees.map((entree) => (
              <Entree
                key={entree.cle}
                entree={entree}
                actif={entree.cle === cleActive}
                valeur={entree.badge ? valeurs[entree.badge] : 0}
                replie={replie}
              />
            ))}
          </div>

          <AccesRapide
            espaces={accesRapide}
            titre={estFavoris ? 'Favoris' : 'Récents'}
            estFavoris={estFavoris}
            replie={replie}
            pathname={pathname}
            nonLus={nonLus}
          />
        </nav>

        {/* ===== Profil + déconnexion ===== */}
        {utilisateur && (
          <div className="border-t border-white/10 px-3 pb-6 pt-3">
            {replie ? (
              <div className="flex flex-col items-center gap-2">
                <InfoBulle texte="Mon compte" actif={replie}>
                  <NavLink
                    to="/profil"
                    aria-label="Mon compte"
                    className={`block rounded-full ${ANNEAU_FOCUS}`}
                  >
                    <Avatar
                      prenom={utilisateur.prenom}
                      nom={utilisateur.nom}
                      taille="sm"
                      photoUrl={utilisateur.photo_url}
                    />
                  </NavLink>
                </InfoBulle>
                <InfoBulle texte="Se déconnecter" actif={replie}>
                  <button
                    type="button"
                    onClick={() => setConfirmationOuverte(true)}
                    className={`rounded-lg p-2 text-white/60 transition-colors hover:bg-red-500/10 hover:text-red-400 ${ANNEAU_FOCUS}`}
                    aria-label="Se déconnecter"
                  >
                    <LogOut className="size-5" />
                  </button>
                </InfoBulle>
              </div>
            ) : (
              <div className="flex items-center gap-1">
                <NavLink
                  to="/profil"
                  className={({ isActive }) =>
                    `flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2.5 py-2 transition-colors ${ANNEAU_FOCUS} ${
                      isActive ? 'bg-white/10' : 'hover:bg-white/5'
                    }`
                  }
                >
                  <Avatar
                    prenom={utilisateur.prenom}
                    nom={utilisateur.nom}
                    taille="sm"
                    photoUrl={utilisateur.photo_url}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">
                      {utilisateur.prenom} {utilisateur.nom}
                    </p>
                    <p className="truncate text-xs text-white/60">{utilisateur.role?.libelle}</p>
                  </div>
                </NavLink>
                <button
                  type="button"
                  onClick={() => setConfirmationOuverte(true)}
                  className={`shrink-0 rounded-lg p-2.5 text-white/60 transition-colors hover:bg-red-500/10 hover:text-red-400 ${ANNEAU_FOCUS}`}
                  aria-label="Se déconnecter"
                  title="Se déconnecter"
                >
                  <LogOut className="size-5" />
                </button>
              </div>
            )}
          </div>
        )}
      </aside>

      {/* ===== Petit écran : barre de navigation du bas ===== */}
      <NavigationMobile
        entrees={entrees}
        cleActive={cleActive}
        valeurs={valeurs}
        utilisateur={utilisateur}
        onDeconnexion={() => setConfirmationOuverte(true)}
      />

      <ConfirmationModal
        ouvert={confirmationOuverte}
        onFermer={() => setConfirmationOuverte(false)}
        onConfirmer={confirmerDeconnexion}
        titre="Se déconnecter ?"
        message="Vous allez être déconnecté de votre session. Vous devrez vous reconnecter pour accéder à nouveau à votre espace."
        texteConfirmer="Se déconnecter"
        texteAnnuler="Annuler"
        variant="danger"
        enCours={deconnexionEnCours}
      />
    </>
  )
}
