import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ArrowLeft, ChevronDown, ChevronUp, Hash, Loader2, Pencil, Reply,
  Search, X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import api from '../api'
import { useAuth } from '../AuthContext'
import useConversationTempsReel from '../conversationTempsReel'
import useSignalerFrappe from '../signalerFrappe'
import { Avatar, Bouton } from './ui'
import EmojiPicker, { LARGEUR_PICKER, HAUTEUR_PICKER } from './EmojiPicker'
import Bulle, { BulleAnimee } from './Bulle'
import FondDiscussion from './FondDiscussion'
import NotificationsMenu from './NotificationsMenu'
import ParametresGroupe from './ParametresGroupe'
import ParametresCanal from './ParametresCanal'
import ZoneSaisie from './ZoneSaisie'
import {
  libelleJour,
  messageErreur,
  mentionsEnTexte,
  mentionsVersSaisie,
  mentionsVersId,
} from '../utils'

const MAX_REACTIONS_PAR_USER = 3
const DELAI_GROUPE_MS = 5 * 60 * 1000
const DISTANCE_BOUTON_BAS = 200
const DISTANCE_AUTO_LOAD = 200
const MASQUE_BAS = 'linear-gradient(to bottom, #000 calc(100% - 28px), transparent)'

const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-600'

function normaliser(s) {
  return (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

function fusionner(anciens, nouveaux) {
  if (nouveaux.length === 0) return anciens
  const min = nouveaux[0].reference_message
  return [...anciens.filter((m) => m.reference_message < min), ...nouveaux]
}

function PointsEcriture() {
  return (
    <span className="inline-flex items-center gap-1" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="size-1.5 rounded-full bg-slate-400"
          animate={{ y: [0, -3, 0], opacity: [0.5, 1, 0.5] }}
          transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15, ease: 'easeInOut' }}
        />
      ))}
    </span>
  )
}

function SqueletteMessages() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-3 py-6" aria-hidden="true">
      {[
        { moi: false, w: '60%' },
        { moi: false, w: '45%' },
        { moi: true, w: '55%' },
        { moi: false, w: '70%' },
        { moi: true, w: '40%' },
      ].map((b, i) => (
        <div key={i} className={`flex ${b.moi ? 'justify-end' : 'justify-start'}`}>
          <div
            className="animate-pulse rounded-2xl bg-slate-200/80 dark:bg-slate-700/40"
            style={{ width: b.w, height: 40 + (i % 3) * 8 }}
          />
        </div>
      ))}
    </div>
  )
}

export default function Discussion({ conversation, onLu, onRetour }) {
  const { utilisateur } = useAuth()
  const ref = conversation.reference_conversation

  const [parametresOuverts, setParametresOuverts] = useState(false)
  const [messages, setMessages] = useState([])
  const [peutPlus, setPeutPlus] = useState(false)
  const [texte, setTexte] = useState('')
  const [fichiers, setFichiers] = useState([])
  const [reponseA, setReponseA] = useState(null)
  const [edition, setEdition] = useState(null)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')

  const [chargementInitial, setChargementInitial] = useState(true)
  const [chargementPrecedents, setChargementPrecedents] = useState(false)
  const [loin, setLoin] = useState(false)
  const [nouveaux, setNouveaux] = useState(0)

  const [rechercheOuverte, setRechercheOuverte] = useState(false)
  const [requete, setRequete] = useState('')
  const [decalage, setDecalage] = useState(0)

  const [pickerPour, setPickerPour] = useState(null)
  const [pickerCoords, setPickerCoords] = useState({ top: 0, left: 0 })

  const zone = useRef(null)
  const textareaRef = useRef(null)
  const champRechercheRef = useRef(null)
  const coller = useRef(true)
  const premiere = useRef(true)
  const animationInitiale = useRef(true)
  const derniereRef = useRef(null)
  const chargementPrecedentsRef = useRef(false)

  const [procheDuHaut, setProcheDuHaut] = useState(true)

  // ✅ GESTION DES PERMISSIONS (CANAL vs GROUPE)
  const estCanal = conversation.type === 'CANAL'
  const monRole = conversation.participants?.find(
    (p) => p.matricule === utilisateur.matricule
  )?.role
  const estAdmin = monRole === 'ADMIN'
  const jeSuisMembre = !!monRole

  const peutEcrire = estCanal
    ? estAdmin // Dans un canal, SEULS les admins peuvent écrire
    : conversation.type !== 'DIFFUSION' || conversation.matricule_createur === utilisateur.matricule

  const charger = useCallback(async () => {
    try {
      const { data } = await api.get(`/api/conversations/${ref}/messages`)
      const tries = [...(data.messages || [])].sort((a, b) => {
        const dateA = new Date(a.date_envoi).getTime()
        const dateB = new Date(b.date_envoi).getTime()
        if (dateA !== dateB) return dateA - dateB
        return a.reference_message - b.reference_message
      })
      setMessages((actuels) => fusionner(actuels, tries))
      if (premiere.current) {
        setPeutPlus(data.peut_charger_plus)
        premiere.current = false
      }

      const nonLus = tries.some((m) => !m.lu_par_moi && m.expediteur?.matricule !== utilisateur.matricule)
      if (nonLus && !document.hidden) {
        await api.post(`/api/conversations/${ref}/lu`)
        onLu?.()
      }
    } catch {
      // erreur réseau ponctuelle
    }
  }, [ref, utilisateur.matricule, onLu])

  useEffect(() => {
    let annule = false
    setChargementInitial(true)
    ;(async () => {
      await charger()
      if (!annule) {
        setChargementInitial(false)
        requestAnimationFrame(() => { animationInitiale.current = false })
      }
    })()
    return () => { annule = true }
  }, [charger])

  const { typingUsers } = useConversationTempsReel(
    ref,
    (nouveau) => {
      setMessages((actuels) => {
        if (actuels.some((m) => m.reference_message === nouveau.reference_message)) {
          return actuels
        }
        return [...actuels, nouveau]
      })
    },
    utilisateur.matricule,
  )
  // ✅ Écoute des événements temps réel de la conversation
  useEffect(() => {
    if (!window.Echo || !ref) return

    const canal = window.Echo.private(`conversation.${ref}`)

    // 1. Suppression d'un message
    const surSuppression = (e) => {
      setMessages((actuels) =>
        actuels.filter((m) => m.reference_message !== e.reference_message)
      )
    }

    // 2. Message lu (quand l'autre personne ouvre la conversation)
    const surLu = (e) => {
      if (e.matricule_lecteur === utilisateur.matricule) return
      setMessages((actuels) =>
        actuels.map((m) => {
          if (m.expediteur?.matricule === utilisateur.matricule) {
            return { ...m, nb_lecteurs: (m.nb_lecteurs || 0) + 1 }
          }
          return m
        })
      )
    }

    // 3. Message modifié (texte ou réaction)
    const surModification = (e) => {
      setMessages((actuels) =>
        actuels.map((m) =>
          m.reference_message === e.message.reference_message
            ? e.message
            : m
        )
      )
    }

    canal.listen('.MessageSupprime', surSuppression)
    canal.listen('.MessageLu', surLu)
    canal.listen('.MessageModifie', surModification)

    return () => {
      canal.stopListening('.MessageSupprime', surSuppression)
      canal.stopListening('.MessageLu', surLu)
      canal.stopListening('.MessageModifie', surModification)
    }
  }, [ref, utilisateur.matricule])

  const signalerFrappe = useSignalerFrappe(ref)

  const q = normaliser(requete.trim())

  const resultats = useMemo(
    () => (q
      ? messages
          .filter((m) => normaliser(mentionsEnTexte(m.contenu, conversation.participants)).includes(q))
          .map((m) => m.reference_message)
      : []),
    [messages, q, conversation.participants],
  )
  const ensembleResultats = useMemo(() => new Set(resultats), [resultats])
  const position = resultats.length > 0 ? Math.min(decalage, resultats.length - 1) : 0
  const courant = resultats.length > 0 ? resultats[resultats.length - 1 - position] : null

  // ✅ Mappage propre des membres pour la saisie intelligente
  const membresMention = useMemo(() => {
    const source = conversation.participants ?? []
    return source.map((p) => {
      return {
        id: p.matricule ?? p.id,
        nom: p.prenom ? `${p.prenom}${p.nom ? ' ' + p.nom : ''}` : (p.nom ?? p.matricule ?? ''),
        avatar: p.photo_url ?? null,
      }
    })
  }, [conversation.participants])

  useEffect(() => {
    if (courant === null) return
    const zoneEl = zone.current
    const el = document.getElementById(`msg-${courant}`)
    if (!zoneEl || !el) return
    coller.current = false
    const reduit = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const r = el.getBoundingClientRect()
    const rz = zoneEl.getBoundingClientRect()
    const cible = zoneEl.scrollTop + (r.top - rz.top) - zoneEl.clientHeight / 2 + r.height / 2
    zoneEl.scrollTo({ top: Math.max(0, cible), behavior: reduit ? 'auto' : 'smooth' })
  }, [courant])

  useEffect(() => {
    if (rechercheOuverte) champRechercheRef.current?.focus()
  }, [rechercheOuverte])

  function fermerRecherche() {
    setRechercheOuverte(false)
    setRequete('')
    setDecalage(0)
  }

  function basculerRecherche() {
    if (rechercheOuverte) fermerRecherche()
    else setRechercheOuverte(true)
  }

  function allerResultat(sens) {
    if (resultats.length === 0) return
    setDecalage((d) => {
      const base = Math.min(d, resultats.length - 1)
      return (base + sens + resultats.length) % resultats.length
    })
  }

  function surToucheRecherche(e) {
    if (e.nativeEvent?.isComposing) return
    if (e.key === 'Escape') {
      e.preventDefault()
      fermerRecherche()
    } else if (e.key === 'Enter') {
      e.preventDefault()
      allerResultat(e.shiftKey ? -1 : 1)
    }
  }

  useEffect(() => {
    const el = zone.current
    if (el && coller.current) el.scrollTop = el.scrollHeight

    const dernier = messages[messages.length - 1]
    if (!dernier) return

    if (derniereRef.current !== null && !coller.current) {
      const nb = messages.filter(
        (m) =>
          m.reference_message > derniereRef.current &&
          m.expediteur?.matricule !== utilisateur.matricule,
      ).length
      if (nb > 0) setNouveaux((n) => n + nb)
    }
    derniereRef.current = Math.max(derniereRef.current ?? 0, dernier.reference_message)
  }, [messages, utilisateur.matricule])

  useEffect(() => {
    const el = zone.current
    if (!el) return

    const surScroll = () => {
      const distance = el.scrollHeight - el.scrollTop - el.clientHeight
      coller.current = distance < 80
      setLoin(distance > DISTANCE_BOUTON_BAS)
      if (distance < 80) setNouveaux(0)

      const procheHaut = el.scrollTop < DISTANCE_AUTO_LOAD * 2
      setProcheDuHaut(procheHaut)

      if (el.scrollTop < DISTANCE_AUTO_LOAD && peutPlus && !chargementPrecedentsRef.current && !chargementInitial) {
        chargerPlus()
      }
    }

    surScroll()

    el.addEventListener('scroll', surScroll, { passive: true })
    return () => el.removeEventListener('scroll', surScroll)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peutPlus, chargementInitial, messages[0]?.reference_message])

  function descendre() {
    const el = zone.current
    if (!el) return
    const reduit = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    el.scrollTo({ top: el.scrollHeight, behavior: reduit ? 'auto' : 'smooth' })
    setNouveaux(0)
  }

  async function chargerPlus() {
    if (chargementPrecedentsRef.current || !peutPlus || messages.length === 0) return
    chargementPrecedentsRef.current = true
    setChargementPrecedents(true)

    const el = zone.current
    const hauteurAvant = el?.scrollHeight ?? 0
    const scrollTopAvant = el?.scrollTop ?? 0

    try {
      const { data } = await api.get(`/api/conversations/${ref}/messages`, {
        params: { avant: messages[0].reference_message },
      })
      const tries = [...(data.messages || [])].sort((a, b) => {
        const dateA = new Date(a.date_envoi).getTime()
        const dateB = new Date(b.date_envoi).getTime()
        return dateA - dateB
      })

      setMessages((actuels) => [...tries, ...actuels])
      setPeutPlus(data.peut_charger_plus)

      requestAnimationFrame(() => {
        if (!el) return
        const diff = el.scrollHeight - hauteurAvant
        el.scrollTop = scrollTopAvant + diff
      })
    } catch (e) {
      setErreur(messageErreur(e))
    } finally {
      chargementPrecedentsRef.current = false
      setChargementPrecedents(false)
    }
  }

  async function envoyer() {
    const contenu = texte.trim()
    if (edition && !contenu) {
      setErreur('Le message ne peut pas être vide.')
      return
    }
    if (!contenu && fichiers.length === 0) return

    setEnvoi(true)
    setErreur('')
    try {
      // ✅ Convertit @Carla Randria -> @[id:4] juste avant l'envoi au serveur
      const contenuServeur = mentionsVersId(contenu, membresMention)

      if (edition) {
        await api.patch(`/api/messages/${edition.reference_message}`, { contenu: contenuServeur })
        setEdition(null)
      } else {
        const donnees = new FormData()
        if (contenuServeur) donnees.append('contenu', contenuServeur)
        if (reponseA) donnees.append('reference_message_parent', reponseA.reference_message)
        fichiers.forEach((f) => donnees.append('fichiers[]', f))
        await api.post(`/api/conversations/${ref}/messages`, donnees)
        setFichiers([])
        setReponseA(null)
      }
      setTexte('')
      coller.current = true
      await charger()
      onLu?.()
    } catch (e) {
      setErreur(messageErreur(e))
    } finally {
      setEnvoi(false)
    }
  }

  async function demanderSuppression(m) {
    try {
      await api.delete(`/api/messages/${m.reference_message}`)
    } catch (e) {
      setErreur(messageErreur(e))
      await charger()
    }
  }

  function retirerMessage(m) {
    setMessages((actuels) => actuels.filter((x) => x.reference_message !== m.reference_message))
  }

  function modifier(m) {
    setEdition(m)
    setReponseA(null)
    setFichiers([])
    // ✅ Convertit @[id:4] -> @Carla Randria pour l'affichage dans le textarea
    setTexte(mentionsVersSaisie(m.contenu ?? '', membresMention))
    requestAnimationFrame(() => textareaRef.current?.focus())
  }

  function reagir(m, emoji) {
    setMessages((actuels) =>
      actuels.map((msg) => {
        if (msg.reference_message !== m.reference_message) return msg
        const reactions = [...(msg.reactions || [])]
        const idx = reactions.findIndex((r) => r.emoji === emoji)

        if (idx >= 0) {
          const r = reactions[idx]
          if (r.moi) {
            if (r.nb === 1) reactions.splice(idx, 1)
            else reactions[idx] = { ...r, nb: r.nb - 1, moi: false }
          } else {
            reactions[idx] = { ...r, nb: r.nb + 1, moi: true }
          }
        } else {
          const mesReactions = reactions.filter((r) => r.moi)
          if (mesReactions.length >= MAX_REACTIONS_PAR_USER) {
            const idxPlusAncienne = reactions.findIndex((r) => r.moi)
            if (idxPlusAncienne >= 0) {
              const ancienne = reactions[idxPlusAncienne]
              if (ancienne.nb === 1) reactions.splice(idxPlusAncienne, 1)
              else reactions[idxPlusAncienne] = { ...ancienne, nb: ancienne.nb - 1, moi: false }
            }
          }
          reactions.push({ emoji, nb: 1, moi: true })
        }
        return { ...msg, reactions }
      })
    )

    api.post(`/api/messages/${m.reference_message}/reactions`, { emoji })
      .then(({ data }) => {
        setMessages((actuels) =>
          actuels.map((msg) =>
            msg.reference_message === m.reference_message
              ? { ...msg, reactions: data.reactions }
              : msg
          )
        )
      })
      .catch(() => charger())
  }

  function ouvrirPickerEmoji(m, rect) {
    if (!rect) return
    const moi = m.expediteur?.matricule === utilisateur.matricule

    let top = rect.top >= HAUTEUR_PICKER + 16 ? rect.top - HAUTEUR_PICKER - 8 : rect.bottom + 8
    top = Math.max(8, Math.min(top, window.innerHeight - HAUTEUR_PICKER - 8))

    let left = moi ? rect.right - LARGEUR_PICKER : rect.left
    left = Math.max(8, Math.min(left, window.innerWidth - LARGEUR_PICKER - 8))

    setPickerCoords({ top, left })
    setPickerPour(m)
  }

  function annulerContexte() {
    setEdition(null)
    setReponseA(null)
    setTexte('')
  }

  const autre = conversation.participants?.find((p) => p.matricule !== utilisateur.matricule)
  const nbParticipants = conversation.participants?.length ?? 0

  const sousTitre = estCanal
    ? `${nbParticipants} membre${nbParticipants > 1 ? 's' : ''}${
        conversation.description_canal ? ` · ${conversation.description_canal}` : ''
      }`
    : conversation.type === 'DIRECT'
      ? autre?.poste
      : `${nbParticipants} participants · ${conversation.participants?.map((p) => p.prenom).join(', ')}`

  const boutonBas = loin || nouveaux > 0

  const parJour = new Map()
  messages.forEach((m) => {
    const cle = new Date(m.date_envoi).toDateString()
    if (!parJour.has(cle)) parJour.set(cle, { cle, label: libelleJour(m.date_envoi), messages: [] })
    parJour.get(cle).messages.push(m)
  })
  const jours = [...parJour.values()].map((j) => ({
    ...j,
    items: j.messages.map((m, i) => {
      const prec = j.messages[i - 1]
      const premier =
        !prec ||
        prec.expediteur?.matricule !== m.expediteur?.matricule ||
        new Date(m.date_envoi) - new Date(prec.date_envoi) > DELAI_GROUPE_MS
      return { m, premier, debutJour: i === 0 }
    }),
  }))

  const afficherBoutonFallback =
    peutPlus &&
    !chargementInitial &&
    !chargementPrecedents &&
    !procheDuHaut

  if (parametresOuverts && conversation.type === 'GROUPE') {
    return (
      <ParametresGroupe
        conversation={conversation}
        onRetour={() => setParametresOuverts(false)}
      />
    )
  }
  if (parametresOuverts && estCanal) {
  return (
    <ParametresCanal
      conversation={conversation}
      onRetour={() => setParametresOuverts(false)}
    />
  )
}

  return (
    <div className="relative isolate flex h-full min-h-0 flex-col overflow-hidden">
      <FondDiscussion className="pointer-events-none absolute inset-0 -z-10 size-full" />

      {/* ===== En-tête ===== */}
      <header className="absolute inset-x-0 top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200/70 bg-papier/90 px-4 backdrop-blur-xl md:px-6">
        <button
          type="button"
          className={`rounded-lg p-1.5 text-slate-600 hover:bg-slate-900/5 md:hidden ${FOCUS}`}
          onClick={onRetour}
          aria-label="Retour à la liste"
        >
          <ArrowLeft className="size-5" aria-hidden="true" />
        </button>

        <div className="flex min-w-0 flex-1 items-center gap-3">
                  {estCanal ? (
          <button
            type="button"
            onClick={() => setParametresOuverts(true)}
            className={`-mx-2 flex min-w-0 items-center gap-3 rounded-lg px-2 py-1 text-left transition hover:bg-slate-900/5 dark:hover:bg-white/5 ${FOCUS}`}
            aria-label={`Ouvrir les paramètres du canal #${conversation.identifiant_canal}`}
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-xl text-blue-600 dark:bg-blue-900/30 dark:text-blue-400">
              {conversation.emoji_canal === '#' || !conversation.emoji_canal ? (
                <Hash className="size-5" />
              ) : (
                <span aria-hidden="true">{conversation.emoji_canal}</span>
              )}
            </span>
            <div className="min-w-0">
              <h2 className="truncate font-semibold leading-tight text-slate-900">
                #{conversation.identifiant_canal}
              </h2>
              {sousTitre && <p className="truncate text-xs text-slate-500">{sousTitre}</p>}
            </div>
          </button>
        ) : conversation.type === 'DIRECT' && autre?.matricule ? (

            <Link
              to={`/utilisateurs/${autre.matricule}`}
              className={`-mx-2 flex min-w-0 items-center gap-3 rounded-lg px-2 py-1 transition hover:bg-slate-900/5 dark:hover:bg-white/5 ${FOCUS}`}
            >
              <Avatar prenom={autre.prenom} nom={autre.nom} photoUrl={autre.photo_url} />
              <div className="min-w-0">
                <h2 className="truncate font-semibold leading-tight text-slate-900">{conversation.titre}</h2>
                {sousTitre && <p className="truncate text-xs text-slate-500">{sousTitre}</p>}
              </div>
            </Link>
          ) : conversation.type === 'GROUPE' ? (
            <button
              type="button"
              onClick={() => setParametresOuverts(true)}
              className={`-mx-2 flex min-w-0 items-center gap-3 rounded-lg px-2 py-1 text-left transition hover:bg-slate-900/5 dark:hover:bg-white/5 ${FOCUS}`}
              aria-label={`Ouvrir les paramètres du groupe ${conversation.titre}`}
            >
              <Avatar prenom={conversation.titre} nom="" photoUrl={conversation.photo_url} />
              <div className="min-w-0">
                <h2 className="truncate font-semibold leading-tight text-slate-900">{conversation.titre}</h2>
                {sousTitre && <p className="truncate text-xs text-slate-500">{sousTitre}</p>}
              </div>
            </button>
          ) : (
            <>
              <Avatar prenom={conversation.titre} nom="" />
              <div className="min-w-0">
                <h2 className="truncate font-semibold leading-tight text-slate-900">{conversation.titre}</h2>
                {sousTitre && <p className="truncate text-xs text-slate-500">{sousTitre}</p>}
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={basculerRecherche}
          aria-label="Rechercher dans la conversation"
          aria-expanded={rechercheOuverte}
          title="Rechercher dans la conversation"
          className={`flex size-9 shrink-0 items-center justify-center rounded-full transition ${FOCUS} ${
            rechercheOuverte
              ? 'bg-slate-200 text-slate-900'
              : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900 dark:hover:bg-white/5'
          }`}
        >
          <Search className="size-4.5" aria-hidden="true" />
        </button>

        <NotificationsMenu />
      </header>

      {/* ===== Barre de recherche ===== */}
      <AnimatePresence>
        {rechercheOuverte && (
          <motion.div
            key="recherche"
            role="search"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.15, ease: [0.4, 0, 0.2, 1] }}
            className="absolute inset-x-0 top-16 z-20 flex h-12 items-center gap-2 border-b border-slate-200/70 bg-papier/90 px-4 backdrop-blur-xl md:px-6"
          >
            <Search className="size-4 shrink-0 text-slate-500" aria-hidden="true" />
            <input
              ref={champRechercheRef}
              type="text"
              value={requete}
              onChange={(e) => {
                setRequete(e.target.value)
                setDecalage(0)
              }}
              onKeyDown={surToucheRecherche}
              placeholder="Rechercher dans la conversation…"
              aria-label="Rechercher dans la conversation"
              spellCheck={false}
              className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 placeholder-slate-500 focus:outline-none"
            />
            <span className="shrink-0 text-xs tabular-nums text-slate-500" aria-live="polite">
              {q ? (resultats.length > 0 ? `${resultats.length - position} / ${resultats.length}` : 'Aucun résultat') : ''}
            </span>
            <button
              type="button"
              onClick={() => allerResultat(1)}
              disabled={resultats.length === 0}
              aria-label="Résultat précédent"
              title="Plus ancien (Entrée)"
              className="flex size-8 shrink-0 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-900/5 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronUp className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => allerResultat(-1)}
              disabled={resultats.length === 0}
              aria-label="Résultat suivant"
              title="Plus récent (Maj + Entrée)"
              className="flex size-8 shrink-0 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-900/5 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronDown className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={fermerRecherche}
              aria-label="Fermer la recherche"
              title="Fermer (Échap)"
              className="flex size-8 shrink-0 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-900/5"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ===== Zone des messages ===== */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div
          className="defilement-fin flex flex-1 flex-col overflow-y-auto px-4 pb-8 pt-20 md:px-6"
          ref={zone}
          style={{ WebkitMaskImage: MASQUE_BAS, maskImage: MASQUE_BAS }}
        >
          <div className="mx-auto flex w-full max-w-4xl flex-col">

            {chargementPrecedents && (
              <div className="flex justify-center py-3" role="status" aria-live="polite">
                <Loader2 className="size-5 animate-spin text-slate-400" aria-hidden="true" />
                <span className="sr-only">Chargement des messages précédents…</span>
              </div>
            )}

            {afficherBoutonFallback && (
              <Bouton
                className="mb-2 self-center text-xs"
                onClick={chargerPlus}
                aria-label="Charger les messages précédents"
              >
                Charger les messages précédents
              </Bouton>
            )}

            {chargementInitial && messages.length === 0 && <SqueletteMessages />}

            {!chargementInitial && messages.length === 0 && (
              <div className="flex flex-col items-center gap-2 py-16 text-center">
                <div className="flex size-14 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-700/40">
                  <Hash className="size-6" aria-hidden="true" />
                </div>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Aucun message pour l'instant
                </p>
                <p className="max-w-xs text-xs text-slate-500">
                  {peutEcrire ? 'Écrivez le premier message ci-dessous.' : 'Vous pourrez participer dès que vous aurez rejoint cet espace.'}
                </p>
              </div>
            )}

            {jours.map((jour) => (
              <section key={jour.cle} className="flex flex-col">
                <div className="my-2 self-center rounded-full bg-papier/80 px-3 py-1 text-xs font-medium text-slate-600 shadow-sm backdrop-blur-md">
                  {jour.label}
                </div>

                <AnimatePresence initial={!animationInitiale.current}>
                  {jour.items.map(({ m, premier, debutJour }) => {
                    const estCourant = m.reference_message === courant
                    const correspond = ensembleResultats.has(m.reference_message)
                    const moi = m.expediteur?.matricule === utilisateur.matricule
                    return (
                      <div
                        key={m.reference_message}
                        id={`msg-${m.reference_message}`}
                        className={`-mx-2 rounded-xl px-2 transition-colors duration-300 ${
                          debutJour ? 'mt-1' : premier ? 'mt-3' : 'mt-0.5'
                        } ${
                          estCourant
                            ? 'bg-yellow-200/50 dark:bg-yellow-400/15'
                            : correspond
                              ? 'bg-yellow-200/25 dark:bg-yellow-400/[0.07]'
                              : ''
                        }`}
                      >
                        <div className={`flex w-full flex-col ${moi ? 'items-end' : 'items-start'}`}>
                          <BulleAnimee>
                            <Bulle
                              m={m}
                              moi={moi}
                              conversation={conversation}
                              premierDuGroupe={premier}
                              onRepondre={(msg) => {
                                setEdition(null)
                                setReponseA(msg)
                                requestAnimationFrame(() => textareaRef.current?.focus())
                              }}
                              onModifier={modifier}
                              onSupprimer={retirerMessage}
                              onDemanderSuppression={demanderSuppression}
                              onReagir={reagir}
                              onOuvrirEmoji={ouvrirPickerEmoji}
                            />
                          </BulleAnimee>
                        </div>
                      </div>
                    )
                  })}
                </AnimatePresence>
              </section>
            ))}

            <AnimatePresence>
              {typingUsers.length > 0 && (
                <motion.div
                  key="ecriture"
                  role="status"
                  initial={{ opacity: 0, y: 6, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.95 }}
                  transition={{ duration: 0.18 }}
                  className="mt-3 inline-flex items-center gap-2 self-start rounded-2xl rounded-tl-md bg-papier px-3.5 py-2.5 shadow-sm ring-1 ring-slate-200"
                >
                  <PointsEcriture />
                  {conversation.type !== 'DIRECT' && (
                    <span className="text-xs text-slate-500" aria-hidden="true">
                      {typingUsers.map((u) => u.nom_complet).join(', ')}
                    </span>
                  )}
                  <span className="sr-only">
                    {typingUsers.map((u) => u.nom_complet).join(', ')}
                    {typingUsers.length > 1 ? " sont en train d'écrire…" : " est en train d'écrire…"}
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <AnimatePresence>
          {boutonBas && (
            <motion.button
              key="bas"
              type="button"
              onClick={descendre}
              initial={{ opacity: 0, scale: 0.6, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.6, y: 10 }}
              transition={{ type: 'spring', stiffness: 400, damping: 24 }}
              className={`absolute bottom-4 right-5 z-20 flex size-11 items-center justify-center rounded-full border border-slate-200 bg-papier text-slate-700 shadow-lg shadow-black/10 transition-colors hover:bg-slate-50 md:right-8 ${FOCUS}`}
              aria-label={nouveaux > 0 ? `Descendre : ${nouveaux} nouveau${nouveaux > 1 ? 'x' : ''} message${nouveaux > 1 ? 's' : ''}` : 'Descendre en bas'}
            >
              <ChevronDown className="size-5" aria-hidden="true" />
              {nouveaux > 0 && (
                <span className="absolute -right-1 -top-1 flex min-w-5 items-center justify-center rounded-full bg-action-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white shadow-sm">
                  {nouveaux > 99 ? '99+' : nouveaux}
                </span>
              )}
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {pickerPour && createPortal(
        <div className="fixed inset-0 z-100" onClick={() => setPickerPour(null)}>
          <div
            className="absolute"
            style={{ top: pickerCoords.top, left: pickerCoords.left }}
            onClick={(e) => e.stopPropagation()}
          >
            <EmojiPicker
              onSelection={(emoji) => reagir(pickerPour, emoji)}
              onFermer={() => setPickerPour(null)}
            />
          </div>
        </div>,
        document.body
      )}

      {peutEcrire ? (
        <footer className="shrink-0 px-4 pb-4 pt-2 md:px-6">
          <div className="mx-auto w-full max-w-4xl">
            {erreur && (
              <p className="mb-2 px-2 text-sm text-red-600 dark:text-red-400" role="alert">
                {erreur}
              </p>
            )}

            {(reponseA || edition) && (
              <div className="mb-3 flex items-center gap-2.5 rounded-xl border-l-4 border-action-500 bg-slate-100 px-3.5 py-2 text-sm text-slate-700 shadow-sm">
                {edition
                  ? <Pencil className="size-4 shrink-0 text-action-600" aria-hidden="true" />
                  : <Reply className="size-4 shrink-0 text-action-600" aria-hidden="true" />}
                <span className="min-w-0 flex-1 truncate font-medium">
                  {edition
                    ? 'Modification du message'
                    : `Réponse à ${reponseA.expediteur?.prenom ?? ''} : ${mentionsEnTexte(
                        reponseA.contenu ?? 'pièce jointe',
                        conversation.participants,
                      ).slice(0, 60)}`}
                </span>
                <button
                  type="button"
                  onClick={annulerContexte}
                  aria-label="Annuler"
                  className="rounded-md p-1 text-slate-500 transition-colors hover:bg-slate-200"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>
            )}

            <ZoneSaisie
              texte={texte}
              onTexte={setTexte}
              fichiers={fichiers}
              onFichiers={setFichiers}
              onEnvoyer={envoyer}
              onErreur={setErreur}
              onFrappe={signalerFrappe}
              envoi={envoi}
              membres={membresMention}
              placeholder={edition ? 'Modifiez votre message…' : 'Écrivez un message…'}
            />
          </div>
        </footer>
      ) : (
        <footer className="shrink-0 border-t border-slate-200 bg-papier p-4 text-center text-sm text-slate-600">
          {erreur && <p className="mb-2 text-red-600 dark:text-red-400" role="alert">{erreur}</p>}
          {estCanal
            ? 'Canal de diffusion : seuls les administrateurs peuvent publier.'
            : 'Diffusion : seul le créateur peut écrire dans cette conversation.'}
        </footer>
      )}
    </div>
  )
}
