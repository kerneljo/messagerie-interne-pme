import { useMemo, useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  AlertTriangle, Hash, MessageSquare, MoreVertical, PenSquare, Plus, Shapes,
  Star, Trash2, Users, X,
} from 'lucide-react'
import { useMessagerie } from '../MessagerieContext'
import useFavoris from '../hooks/useFavoris'
import { heureCourte } from '../utils'
import { Avatar } from './ui'

const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-600'

/* Filtres : chaque filtre est exclusif. "nonLus" est un filtre
   à part entière, comme les groupes et les canaux.
   - types : null → pas de contrainte de type
   - nonLusUniquement : true → ne garde que les conversations avec non_lus > 0
   - exclureNonLus : true → retire les conversations non lues */
const FILTRES = [
  { id: 'tous', libelle: 'Tous', types: null, nonLusUniquement: false, exclureNonLus: false },
  { id: 'nonLus', libelle: 'Non lus', types: null, nonLusUniquement: true, exclureNonLus: false },
  { id: 'groupes', libelle: 'Groupes', types: ['GROUPE'], nonLusUniquement: false, exclureNonLus: false },
  { id: 'canaux', libelle: 'Canaux', types: ['CANAL'], nonLusUniquement: false, exclureNonLus: false },
]

const ETIQUETTE_VIDE = {
  tous: 'Aucune conversation.',
  nonLus: 'Aucune conversation non lue.',
  groupes: 'Aucun groupe.',
  canaux: 'Aucun canal rejoint.',
}

const CREATIONS = [
  { to: '/conversations?nouvelle=1', libelle: 'Nouveau message', icone: PenSquare },
  { to: '/canaux/nouveau-groupe', libelle: 'Nouveau groupe', icone: Users },
  { to: '/canaux/nouveau', libelle: 'Nouveau canal', icone: Hash },
]
const ROUTE_ESPACES = '/canaux'

function nomAffiche(c) {
  return c.type === 'CANAL' ? (c.identifiant_canal ?? c.titre ?? '') : (c.titre ?? '')
}

function grouperParPeriode(conversations) {
  const maintenant = new Date()
  const aujourdHui = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate())
  const hier = new Date(aujourdHui); hier.setDate(hier.getDate() - 1)
  const il7jours = new Date(aujourdHui); il7jours.setDate(il7jours.getDate() - 7)
  const il30jours = new Date(aujourdHui); il30jours.setDate(il30jours.getDate() - 30)

  const groupes = {
    "Aujourd'hui": [],
    Hier: [],
    'Cette semaine': [],
    'Ce mois': [],
    'Plus ancien': [],
  }

  conversations.forEach((c) => {
    const d = c.derniere_activite ? new Date(c.derniere_activite) : new Date(0)
    const jour = new Date(d.getFullYear(), d.getMonth(), d.getDate())

    if (jour >= aujourdHui) groupes["Aujourd'hui"].push(c)
    else if (jour >= hier) groupes.Hier.push(c)
    else if (jour >= il7jours) groupes['Cette semaine'].push(c)
    else if (jour >= il30jours) groupes['Ce mois'].push(c)
    else groupes['Plus ancien'].push(c)
  })

  return Object.entries(groupes).filter(([, items]) => items.length > 0)
}

function SqueletteConversations() {
  return (
    <ul aria-hidden="true" className="space-y-0.5 px-2 pt-2">
      {Array.from({ length: 6 }).map((_, i) => (
        <li key={i} className="flex animate-pulse items-center gap-3 rounded-xl px-3 py-2.5">
          <div className="size-10 shrink-0 rounded-full bg-slate-200/80" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-3 w-2/5 rounded bg-slate-200/80" />
            <div className="h-2.5 w-4/5 rounded bg-slate-200/60" />
          </div>
        </li>
      ))}
    </ul>
  )
}

function AvatarConversation({ c, autre }) {
  if (c.type === 'CANAL') {
    const emoji = c.emoji_canal && c.emoji_canal !== '#' ? c.emoji_canal : null
    return (
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-lg text-blue-600 dark:bg-blue-100 dark:text-blue-800">
        {emoji ? <span aria-hidden="true">{emoji}</span> : <Hash className="size-5" aria-hidden="true" />}
      </span>
    )
  }
  return (
    <Avatar
      prenom={c.type === 'DIRECT' ? autre?.prenom : c.titre}
      nom={c.type === 'DIRECT' ? autre?.nom : ''}
      photoUrl={c.type === 'DIRECT' ? autre?.photo_url : c.photo_url}
      taille="md"
    />
  )
}

function Ligne({ c, utilisateur, actif, onSelection, onMenu }) {
  const apercu = c.dernier_message ?? (c.derniere_activite ? 'Pièce jointe' : 'Aucun message')
  const autre = c.participants?.find((p) => p.matricule !== utilisateur?.matricule)
  const estMoi = String(c.dernier_message_expediteur) === String(utilisateur?.matricule)
  const nonLus = c.non_lus > 0
  const nom = nomAffiche(c)

  return (
    <li className="group relative" onContextMenu={(e) => onMenu(e, c, true)}>
      <button
        type="button"
        onClick={() => onSelection(c.reference_conversation)}
        aria-current={actif ? 'true' : undefined}
        className={`relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-action-500 ${
          actif ? 'bg-blue-50' : 'hover:bg-slate-100'
        }`}
      >
        {actif && (
          <span aria-hidden="true" className="absolute inset-y-3 left-1 w-1 rounded-full bg-action-600" />
        )}

        <AvatarConversation c={c} autre={autre} />

        <div className="min-w-0 flex-1 pr-6">
          <div className="flex items-baseline justify-between gap-2">
            <span className={`truncate text-sm ${nonLus ? 'font-bold text-slate-900' : 'font-semibold text-slate-800'}`}>
              {c.type === 'CANAL' ? `#${nom}` : nom}
            </span>
            <span className={`shrink-0 text-[11px] ${nonLus ? 'font-semibold text-action-600' : 'text-slate-500'}`}>
              {heureCourte(c.derniere_activite)}
            </span>
          </div>

          <div className="mt-0.5 flex items-center justify-between gap-2">
            <span className={`flex min-w-0 items-center gap-1 text-xs ${nonLus ? 'font-medium text-slate-700' : 'text-slate-500'}`}>
              {c.type === 'GROUPE' && <Users className="size-3 shrink-0 text-slate-400" aria-label="Groupe" />}
              {c.type === 'DIFFUSION' && (
                <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Diffusion
                </span>
              )}
              {estMoi && c.dernier_message && <span className="shrink-0 text-slate-500">Vous :</span>}
              <span className="truncate">{apercu}</span>
            </span>

            {nonLus && (
              <span
                className="flex min-w-[20px] shrink-0 items-center justify-center rounded-full bg-action-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white"
                aria-label={`${c.non_lus} non lus`}
              >
                {c.non_lus > 99 ? '99+' : c.non_lus}
              </span>
            )}
          </div>
        </div>
      </button>

      <button
        type="button"
        onClick={(e) => onMenu(e, c, false)}
        aria-label={`Plus d'options pour ${nom}`}
        className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-slate-500 opacity-0 transition hover:bg-slate-200/70 hover:text-slate-900 focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
      >
        <MoreVertical className="size-4" aria-hidden="true" />
      </button>
    </li>
  )
}

function EnTetePeriode({ children, icone }) {
  return (
    <div className="sticky top-0 z-10 flex items-center gap-1.5 bg-creme/90 px-4 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 backdrop-blur">
      {icone}
      {children}
    </div>
  )
}

export default function ListeConversations({
  conversations = [],
  selection = null,
  onSelection = () => {},
  utilisateur,
  chargement = false,
  onSupprimer,
  rechercheExterne = '',
}) {
  const { canaux } = useMessagerie()
  const { favoris, estFavori, basculer } = useFavoris(utilisateur?.matricule)

  const [filtre, setFiltre] = useState('tous')
  const [creationOuverte, setCreationOuverte] = useState(false)
  const [menuOuvert, setMenuOuvert] = useState(null)
  const [conversationASupprimer, setConversationASupprimer] = useState(null)

  const menuRef = useRef(null)
  const creationRef = useRef(null)

  useEffect(() => {
    const fermer = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOuvert(null)
    }
    if (menuOuvert) {
      document.addEventListener('mousedown', fermer)
      return () => document.removeEventListener('mousedown', fermer)
    }
  }, [menuOuvert])

  // Menu de création : se ferme au clic extérieur et avec Échap.
  // creationRef entoure le bouton ET le menu : un appui sur le menu n'est pas « extérieur ».
  useEffect(() => {
    if (!creationOuverte) return undefined
    const surClic = (e) => {
      if (!creationRef.current?.contains(e.target)) setCreationOuverte(false)
    }
    const surTouche = (e) => {
      if (e.key === 'Escape') setCreationOuverte(false)
    }
    document.addEventListener('pointerdown', surClic)
    document.addEventListener('keydown', surTouche)
    return () => {
      document.removeEventListener('pointerdown', surClic)
      document.removeEventListener('keydown', surTouche)
    }
  }, [creationOuverte])

  const toutes = useMemo(() => {
    const vus = new Set()
    const liste = []
    for (const c of [...conversations, ...(canaux ?? []).map((x) => ({ type: 'CANAL', ...x }))]) {
      if (vus.has(c.reference_conversation)) continue
      vus.add(c.reference_conversation)
      liste.push(c)
    }
    return liste
  }, [conversations, canaux])

  /* Compteur de non-lus par filtre (uniquement pour les filtres qui ont des types).
     Pour "tous" et "nonLus", on n'affiche pas de badge car ça n'aurait pas de sens. */
  const nonLusParFiltre = useMemo(() => {
    const r = {}
    for (const f of FILTRES) {
      if (f.id === 'tous' || f.id === 'nonLus') {
        r[f.id] = 0
        continue
      }
      r[f.id] = toutes.filter((c) => c.non_lus > 0 && f.types.includes(c.type)).length
    }
    return r
  }, [toutes])

  /* Filtrage : le filtre actif est exclusif (pas de combinaison avec "Non lus"). */
  const visibles = useMemo(() => {
    const q = rechercheExterne.trim().toLowerCase()
    const f = FILTRES.find((x) => x.id === filtre) ?? FILTRES[0]
    return toutes.filter((c) => {
      // Contrainte de type (groupes, canaux)
      if (f.types && !f.types.includes(c.type)) return false
      // Contrainte non-lus
      if (f.nonLusUniquement && !(c.non_lus > 0)) return false
      if (f.exclureNonLus && c.non_lus > 0) return false
      // Recherche
      return !q || nomAffiche(c).toLowerCase().includes(q)
    })
  }, [toutes, rechercheExterne, filtre])

  const epingles = useMemo(
    () => favoris.map((ref) => visibles.find((c) => c.reference_conversation === ref)).filter(Boolean),
    [favoris, visibles],
  )
  const idsEpingles = useMemo(() => new Set(epingles.map((c) => c.reference_conversation)), [epingles])
  const groupes = useMemo(
    () => grouperParPeriode(visibles.filter((c) => !idsEpingles.has(c.reference_conversation))),
    [visibles, idsEpingles],
  )

  const afficherSquelette = chargement && toutes.length === 0
  const filtreActif = rechercheExterne.trim() !== '' || filtre !== 'tous'

  const ouvrirMenu = (e, conversation, estClicDroit = false) => {
    e.preventDefault()
    e.stopPropagation()

    if (menuOuvert?.reference === conversation.reference_conversation && !estClicDroit) {
      setMenuOuvert(null)
      return
    }

    let top, left
    if (estClicDroit) {
      top = e.clientY
      left = e.clientX
    } else {
      const rect = e.currentTarget.getBoundingClientRect()
      top = rect.bottom + 4
      left = rect.right - 208
    }

    const hauteurMenu = conversation.type === 'CANAL' ? 56 : 104
    const largeurMenu = 208
    if (top + hauteurMenu > window.innerHeight) top = top - hauteurMenu - 8
    if (left + largeurMenu > window.innerWidth) left = window.innerWidth - largeurMenu - 8
    if (left < 8) left = 8

    setMenuOuvert({ reference: conversation.reference_conversation, top, left })
  }

  const conversationDuMenu = menuOuvert
    ? toutes.find((c) => c.reference_conversation === menuOuvert.reference)
    : null

  const handleSupprimer = () => {
    if (conversationASupprimer) {
      onSupprimer?.(conversationASupprimer.reference_conversation)
      setConversationASupprimer(null)
    }
  }

  const ligne = (c) => (
    <Ligne
      key={c.reference_conversation}
      c={c}
      utilisateur={utilisateur}
      actif={c.reference_conversation === selection}
      onSelection={onSelection}
      onMenu={ouvrirMenu}
    />
  )

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="px-3 pb-2 pt-3">
        {/* Filtres : exclusifs, "Non lus" est un filtre à part entière */}
        <div
          className="defilement-fin flex gap-1.5 overflow-x-auto pb-1"
          role="group"
          aria-label="Filtrer les conversations"
        >
          {FILTRES.map((f) => {
            const actif = filtre === f.id
            const n = nonLusParFiltre[f.id]
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFiltre(f.id)}
                aria-pressed={actif}
                className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${FOCUS} ${
                  actif ? 'bg-action-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f.libelle}
                {n > 0 && (
                  <span
                    className={`rounded-full px-1.5 text-[10px] font-bold leading-4 ${
                      actif ? 'bg-white/25 text-white' : 'bg-action-600 text-white'
                    }`}
                    aria-label={`${n} avec des messages non lus`}
                  >
                    {n}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      <div className="defilement-fin min-h-0 flex-1 overflow-y-auto">
        {afficherSquelette && <SqueletteConversations />}

        {!afficherSquelette && visibles.length === 0 && (
          <div className="flex flex-col items-center gap-3 p-8 text-center">
            <MessageSquare className="size-10 text-slate-300" aria-hidden="true" />
            <div>
              <p className="text-sm text-slate-600">
                {rechercheExterne.trim()
                  ? 'Aucun résultat pour cette recherche.'
                  : ETIQUETTE_VIDE[filtre]}
              </p>
              {!filtreActif && (
                <p className="mt-1 text-xs text-slate-500">
                  Utilisez le bouton + pour écrire à un collègue ou créer un groupe.
                </p>
              )}
              {filtre === 'canaux' && !rechercheExterne.trim() && (
                <Link to={ROUTE_ESPACES} className="mt-2 inline-block text-xs font-semibold text-action-700 hover:underline">
                  Découvrir les canaux
                </Link>
              )}
            </div>
          </div>
        )}

        {epingles.length > 0 && (
          <section aria-label="Favoris">
            <EnTetePeriode icone={<Star className="size-3 fill-current text-amber-500" aria-hidden="true" />}>
              Favoris
            </EnTetePeriode>
            <ul className="space-y-0.5 px-2 pb-2">{epingles.map(ligne)}</ul>
          </section>
        )}

        {groupes.map(([periode, items]) => (
          <section key={periode}>
            <EnTetePeriode>{periode}</EnTetePeriode>
            <ul className="space-y-0.5 px-2 pb-2">{items.map(ligne)}</ul>
          </section>
        ))}
      </div>

      {/* Création rapide (mobile uniquement). Le bouton et son menu partagent le même
          conteneur : sinon un appui sur le menu serait pris pour un clic à l'extérieur
          et le fermerait avant que le lien ne reçoive le clic. */}
      <div
        ref={creationRef}
        className="fixed bottom-[calc(88px+env(safe-area-inset-bottom))] right-4 z-40 md:hidden"
      >
        {creationOuverte && (
          <div
            role="menu"
            aria-label="Créer"
            className="absolute bottom-[calc(100%+12px)] right-0 w-60 overflow-hidden rounded-xl border border-slate-200 bg-papier py-1 shadow-xl"
          >
            {CREATIONS.map((o) => (
              <Link
                key={o.to}
                to={o.to}
                role="menuitem"
                onClick={() => setCreationOuverte(false)}
                className="flex items-center gap-3 px-4 py-3 text-sm font-medium text-slate-800 transition hover:bg-slate-100 focus-visible:bg-slate-100 focus-visible:outline-none"
              >
                <o.icone className="size-4 text-slate-600" aria-hidden="true" />
                {o.libelle}
              </Link>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => setCreationOuverte((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={creationOuverte}
          aria-label={creationOuverte ? 'Fermer le menu de création' : 'Créer une discussion'}
          className={`flex size-14 items-center justify-center rounded-full bg-action-600 text-white shadow-lg shadow-action-600/30 transition-transform active:scale-95 ${FOCUS}`}
        >
          {creationOuverte ? (
            <X className="size-6" strokeWidth={2.5} aria-hidden="true" />
          ) : (
            <Plus className="size-6" strokeWidth={2.5} aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Menu contextuel */}
      {menuOuvert && conversationDuMenu && createPortal(
        <div
          ref={menuRef}
          role="menu"
          className="fixed z-[9999] w-52 overflow-hidden rounded-xl border border-slate-200 bg-papier shadow-2xl"
          style={{ top: menuOuvert.top, left: menuOuvert.left }}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              basculer(conversationDuMenu.reference_conversation)
              setMenuOuvert(null)
            }}
            className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-medium text-slate-800 transition hover:bg-slate-100"
          >
            <Star
              className={`size-4 shrink-0 ${
                estFavori(conversationDuMenu.reference_conversation) ? 'fill-amber-400 text-amber-500' : 'text-slate-600'
              }`}
              aria-hidden="true"
            />
            {estFavori(conversationDuMenu.reference_conversation)
              ? 'Retirer des favoris'
              : 'Ajouter aux favoris'}
          </button>

          {conversationDuMenu.type !== 'CANAL' && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOuvert(null)
                setConversationASupprimer(conversationDuMenu)
              }}
              className="flex w-full items-center gap-2 border-t border-slate-200 px-4 py-3 text-left text-sm font-medium text-red-600 transition hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/15"
            >
              <Trash2 className="size-4 shrink-0" aria-hidden="true" />
              Supprimer la conversation
            </button>
          )}
        </div>,
        document.body
      )}

      {/* Modale de confirmation */}
      <AnimatePresence>
        {conversationASupprimer && (
          <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setConversationASupprimer(null)}
              className="absolute inset-0 bg-black/50 sm:backdrop-blur-sm"
            />

            <motion.div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="titre-suppression"
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ type: 'spring', duration: 0.4, bounce: 0.3 }}
              className="relative w-full max-w-sm overflow-hidden rounded-2xl border border-slate-200/60 bg-papier p-6 shadow-2xl"
            >
              <div className="flex flex-col items-center text-center">
                <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-500/20 dark:text-red-300">
                  <AlertTriangle className="size-6" aria-hidden="true" />
                </div>

                <h3 id="titre-suppression" className="text-lg font-bold text-slate-900">
                  Supprimer la conversation ?
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Cette action est irréversible. Tous les messages de cette conversation seront définitivement supprimés pour vous.
                </p>

                <div className="mt-6 flex w-full gap-3">
                  <button
                    type="button"
                    onClick={() => setConversationASupprimer(null)}
                    className="flex-1 rounded-xl border border-slate-200 bg-papier px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={handleSupprimer}
                    className="flex-1 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700"
                  >
                    Supprimer
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}
