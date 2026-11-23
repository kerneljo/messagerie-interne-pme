import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft, Camera, Check, ChevronRight, Download, FileText, Hash, History,
  Link as LinkIcon, LogOut, MoreVertical, Paperclip, Pin, Search,
  Settings, Shield, Trash2, UserMinus, UserPlus, X, Users, Zap, Bell, BellOff,
} from 'lucide-react'
import api from '../api'
import { useAuth } from '../AuthContext'
import { useMessagerie } from '../MessagerieContext'
import { messageErreur } from '../utils'
import { Avatar } from './ui'
import SelecteurDestinataires from './SelecteurDestinataires'
import ConfirmationModal from './ConfirmationModal'

const LONGUEUR_TITRE = 100
const LONGUEUR_DESC = 300
const MAX_PHOTO_OCTETS = 5 * 1024 * 1024
const MEMBRES_PAR_PAGE = 30

const texteDe = (v, ...cles) => {
  if (typeof v === 'string') return v
  for (const cle of cles) if (v?.[cle]) return v[cle]
  return ''
}
const ligneFonction = (p) =>
  [texteDe(p.poste, 'libelle'), texteDe(p.service, 'nom_service', 'nom')].filter(Boolean).join(' · ')

function PhotoCanal({ emoji, url, className = 'size-20 text-3xl' }) {
  if (url) {
    return <img src={url} alt="" className={`${className} rounded-2xl object-cover`} />
  }
  return (
    <span
      aria-hidden="true"
      className={`${className} grid place-items-center rounded-2xl bg-gradient-to-br from-blue-50 to-blue-100 font-bold text-blue-600 dark:from-blue-900/30 dark:to-blue-800/30 dark:text-blue-400`}
    >
      {emoji === '#' || !emoji ? <Hash className="size-8" /> : <span>{emoji}</span>}
    </span>
  )
}

const CONFIRMATIONS = {
  retirer: (m) => ({
    titre: 'Retirer ce membre ?',
    message: `${m.prenom} ${m.nom} sera retiré(e) du canal.`,
    texteConfirmer: 'Retirer',
    variant: 'danger',
  }),
  promouvoir: (m) => ({
    titre: 'Nommer administrateur ?',
    message: `${m.prenom} ${m.nom} pourra gérer les membres et les informations du canal.`,
    texteConfirmer: 'Nommer',
  }),
  demettre: (m) => ({
    titre: 'Retirer les droits d\'admin ?',
    message: `${m.prenom} ${m.nom} ne pourra plus gérer le canal.`,
    texteConfirmer: 'Retirer',
    variant: 'danger',
  }),
  quitter: () => ({
    titre: 'Quitter ce canal ?',
    message: 'Vous ne recevrez plus les messages de ce canal. Vous pourrez le rejoindre à nouveau plus tard.',
    texteConfirmer: 'Quitter',
    variant: 'danger',
  }),
  supprimer: () => ({
    titre: 'Supprimer ce canal ?',
    message: 'Le canal et tous ses messages seront supprimés définitivement, pour tous les membres.',
    texteConfirmer: 'Supprimer',
    variant: 'danger',
  }),
}

export default function ParametresCanal({ conversation, onRetour }) {
  const navigate = useNavigate()
  const { utilisateur } = useAuth()
  const { recharger } = useMessagerie()
  const ref = conversation.reference_conversation

  // Vue : 'infos' (défaut) ou 'membres' (liste complète)
  const [vue, setVue] = useState('infos')

  // Édition des informations
  const [identifiant, setIdentifiant] = useState(conversation.identifiant_canal || '')
  const [description, setDescription] = useState(conversation.description_canal || '')
  const [emoji, setEmoji] = useState(conversation.emoji_canal || '#')
  const [photo, setPhoto] = useState(null)
  const [apercuPhoto, setApercuPhoto] = useState(null)
  const [modeEdition, setModeEdition] = useState(false)
  const inputPhotoRef = useRef(null)

  // Notifications
  const [notifications, setNotifications] = useState(conversation.notifications || 'TOUTES')

  // Membres (vue dédiée)
  const [ajoutOuvert, setAjoutOuvert] = useState(false)
  const [nouveaux, setNouveaux] = useState([])
  const [menuOuvert, setMenuOuvert] = useState(null)
  const [rechercheMembres, setRechercheMembres] = useState('')
  const [page, setPage] = useState(1)
  const [filtreRole, setFiltreRole] = useState('TOUS')

  // Stats contenu partagé
  const [statsContenu, setStatsContenu] = useState({ fichiers: 0, liens: 0, epingles: 0 })

  const [confirmation, setConfirmation] = useState(null)
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState('')

  /* ---------- Membres ---------- */
  const membresTries = useMemo(() => {
    const liste = conversation.participants ?? []
    const base = liste.some((p) => p.matricule === utilisateur.matricule) ? liste : [utilisateur, ...liste]
    const rang = (p) => (p.role === 'ADMIN' ? 0 : 1)
    return [...base].sort(
      (a, b) =>
        rang(a) - rang(b) || `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`),
    )
  }, [conversation.participants, utilisateur])

  const membresFiltres = useMemo(() => {
    let resultat = membresTries
    
    if (filtreRole === 'ADMIN') {
      resultat = resultat.filter((m) => m.role === 'ADMIN')
    } else if (filtreRole === 'MEMBRE') {
      resultat = resultat.filter((m) => m.role !== 'ADMIN')
    }
    
    if (rechercheMembres.trim()) {
      const q = rechercheMembres.toLowerCase().trim()
      resultat = resultat.filter((m) => 
        `${m.prenom} ${m.nom}`.toLowerCase().includes(q) ||
        texteDe(m.poste, 'libelle').toLowerCase().includes(q) ||
        texteDe(m.service, 'nom_service', 'nom').toLowerCase().includes(q)
      )
    }
    
    return resultat
  }, [membresTries, rechercheMembres, filtreRole])

  const totalPages = Math.ceil(membresFiltres.length / MEMBRES_PAR_PAGE)
  const membresPagines = useMemo(() => {
    const debut = (page - 1) * MEMBRES_PAR_PAGE
    return membresFiltres.slice(debut, debut + MEMBRES_PAR_PAGE)
  }, [membresFiltres, page])

  useEffect(() => {
    setPage(1)
  }, [rechercheMembres, filtreRole])

  const moi = membresTries.find((p) => p.matricule === utilisateur.matricule)
  const estAdmin = moi?.role === 'ADMIN'
  const peutModifier = estAdmin

  const peutRetirer = (m) =>
    estAdmin && m.matricule !== utilisateur.matricule && m.role !== 'ADMIN'
  const peutPromouvoir = (m) =>
    estAdmin && m.matricule !== utilisateur.matricule && m.role !== 'ADMIN'
  const peutDemettre = (m) =>
    estAdmin && m.matricule !== utilisateur.matricule && m.role === 'ADMIN'

  const identifiantNettoye = identifiant.trim().toLowerCase().replace(/\s+/g, '-')
  const identifiantChange = identifiantNettoye !== (conversation.identifiant_canal || '').trim()
  const descriptionChange = description.trim() !== (conversation.description_canal || '').trim()
  const emojiChange = emoji !== (conversation.emoji_canal || '#')
  const aDesChangements = identifiantChange || descriptionChange || emojiChange || photo !== null

  const urlPhoto = apercuPhoto ?? conversation.photo_url ?? null
  const admins = membresTries.filter((m) => m.role === 'ADMIN')

  useEffect(
    () => () => {
      if (apercuPhoto) URL.revokeObjectURL(apercuPhoto)
    },
    [apercuPhoto],
  )

  useEffect(() => {
    function surTouche(e) {
      if (e.key !== 'Escape') return
      if (vue === 'membres') setVue('infos')
      else if (ajoutOuvert) fermerAjout()
      else if (menuOuvert) setMenuOuvert(null)
    }
    document.addEventListener('keydown', surTouche)
    return () => document.removeEventListener('keydown', surTouche)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vue, ajoutOuvert, menuOuvert])

  // Charger les stats du contenu partagé
  useEffect(() => {
    async function chargerStats() {
      try {
        const { data } = await api.get(`/api/canaux/${ref}/stats`)
        setStatsContenu(data)
      } catch {
        // Ignore
      }
    }
    chargerStats()
  }, [ref])

  async function rafraichir() {
    try {
      await recharger()
    } catch {
      /* ignore */
    }
  }

  /* ---------- Informations du canal ---------- */

  function annulerEdition() {
    setIdentifiant(conversation.identifiant_canal || '')
    setDescription(conversation.description_canal || '')
    setEmoji(conversation.emoji_canal || '#')
    setPhoto(null)
    setApercuPhoto(null)
    setModeEdition(false)
    setErreur('')
  }

  function choisirPhoto(e) {
    const fichier = e.target.files?.[0]
    e.target.value = ''
    if (!fichier) return
    if (!fichier.type.startsWith('image/')) {
      setErreur('Choisissez une image (JPG, PNG, WebP…).')
      return
    }
    if (fichier.size > MAX_PHOTO_OCTETS) {
      setErreur('La photo dépasse 5 Mo.')
      return
    }
    setErreur('')
    setPhoto(fichier)
    setApercuPhoto(URL.createObjectURL(fichier))
  }

  async function enregistrerInfos() {
    if (!aDesChangements || identifiantNettoye === '' || enCours) return
    setEnCours(true)
    setErreur('')

    try {
      const donnees = new FormData()
      donnees.append('_method', 'PATCH')
      if (identifiantChange) donnees.append('identifiant_canal', identifiantNettoye)
      if (descriptionChange) donnees.append('description_canal', description.trim())
      if (emojiChange) donnees.append('emoji_canal', emoji)
      if (photo) donnees.append('photo', photo)
      await api.post(`/api/canaux/${ref}`, donnees)
      await rafraichir()
      setModeEdition(false)
      setPhoto(null)
      setApercuPhoto(null)
    } catch (err) {
      setErreur(messageErreur(err))
    } finally {
      setEnCours(false)
    }
  }

  /* ---------- Notifications ---------- */

  async function changerNotifications(valeur) {
    setNotifications(valeur)
    try {
      await api.patch(`/api/canaux/${ref}/notifications`, { notifications: valeur })
    } catch (err) {
      setErreur(messageErreur(err))
      setNotifications(conversation.notifications || 'TOUTES')
    }
  }

  /* ---------- Membres ---------- */

  function fermerAjout() {
    setAjoutOuvert(false)
    setNouveaux([])
  }

  async function ajouterMembres() {
    if (nouveaux.length === 0 || enCours) return
    setEnCours(true)
    setErreur('')

    try {
      await api.post(`/api/canaux/${ref}/participants`, {
        matricules: nouveaux.map((p) => p.matricule),
      })
      await rafraichir()
      fermerAjout()
    } catch (err) {
      setErreur(messageErreur(err))
    } finally {
      setEnCours(false)
    }
  }

  async function confirmer() {
    if (!confirmation || enCours) return
    const { type, membre } = confirmation
    setEnCours(true)
    setErreur('')

    try {
      if (type === 'retirer') {
        await api.delete(`/api/canaux/${ref}/participants/${membre.matricule}`)
      } else if (type === 'promouvoir') {
        await api.patch(`/api/canaux/${ref}/participants/${membre.matricule}`, { role: 'ADMIN' })
      } else if (type === 'demettre') {
        await api.patch(`/api/canaux/${ref}/participants/${membre.matricule}`, { role: 'MEMBRE' })
      } else if (type === 'quitter') {
        await api.delete(`/api/canaux/${ref}/quitter`)
      } else if (type === 'supprimer') {
        await api.delete(`/api/canaux/${ref}`)
      }

      await rafraichir()
      setConfirmation(null)
      if (type === 'quitter' || type === 'supprimer') navigate('/canaux')
    } catch (err) {
      setErreur(messageErreur(err))
      setConfirmation(null)
    } finally {
      setEnCours(false)
    }
  }

  const configConfirmation = confirmation
    ? CONFIRMATIONS[confirmation.type](confirmation.membre)
    : null

  /* ========== VUE : LISTE DES MEMBRES (style Telegram) ========== */
  if (vue === 'membres') {
    return (
      <div className="flex h-full flex-col overflow-hidden bg-salle">
        {/* Header avec retour */}
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-3 border-b border-slate-200/70 bg-papier/90 px-4 backdrop-blur-xl dark:border-slate-700 md:px-6">
          <button
            type="button"
            onClick={() => setVue('infos')}
            aria-label="Retour aux paramètres"
            className="flex size-9 shrink-0 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-900/5 dark:text-slate-400 dark:hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-600"
          >
            <ArrowLeft className="size-[18px]" />
          </button>
          <h1 className="min-w-0 flex-1 truncate font-display font-semibold text-slate-900 dark:text-slate-100">
            Membres ({membresFiltres.length})
          </h1>
          {estAdmin && (
            <button
              type="button"
              onClick={() => setAjoutOuvert(true)}
              className="flex size-9 shrink-0 items-center justify-center rounded-full text-action-600 transition hover:bg-action-50 dark:text-action-400 dark:hover:bg-action-600/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-600"
              aria-label="Ajouter des membres"
            >
              <UserPlus className="size-5" />
            </button>
          )}
        </header>

        {/* Barre de recherche + filtres */}
        <div className="border-b border-slate-200 bg-papier px-4 py-3 dark:border-slate-700 md:px-6">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={rechercheMembres}
                onChange={(e) => setRechercheMembres(e.target.value)}
                placeholder="Rechercher un membre..."
                autoFocus
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder-slate-500 focus:border-action-500 focus:outline-none focus:ring-2 focus:ring-action-500/20 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:placeholder-slate-400"
              />
            </div>
            <select
              value={filtreRole}
              onChange={(e) => setFiltreRole(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 focus:border-action-500 focus:outline-none focus:ring-2 focus:ring-action-500/20 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300"
            >
              <option value="TOUS">Tous</option>
              <option value="ADMIN">Admins</option>
              <option value="MEMBRE">Membres</option>
            </select>
          </div>
        </div>

        {/* Liste scrollable */}
        <div className="flex-1 overflow-y-auto">
          {membresPagines.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Users className="mb-3 size-12 text-slate-300 dark:text-slate-600" />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                {rechercheMembres || filtreRole !== 'TOUS' 
                  ? 'Aucun membre ne correspond' 
                  : 'Aucun membre'}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-700">
              {membresPagines.map((m) => {
                const estMoi = m.matricule === utilisateur.matricule
                const admin = m.role === 'ADMIN'
                const peutAgir = peutRetirer(m) || peutPromouvoir(m) || peutDemettre(m)
                const fonction = ligneFonction(m)

                return (
                  <li key={m.matricule} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/30 md:px-6">
                    <Avatar prenom={m.prenom} nom={m.nom} photoUrl={m.photo_url} taille="md" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {m.prenom} {m.nom}
                        {estMoi && <span className="ml-1.5 text-xs font-normal text-slate-500 dark:text-slate-400">(Vous)</span>}
                      </p>
                      {fonction && <p className="truncate text-xs text-slate-500 dark:text-slate-400">{fonction}</p>}
                    </div>

                    {admin && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
                        <Shield className="size-3" aria-hidden="true" />
                        Admin
                      </span>
                    )}

                    {peutAgir && (
                      <div className="relative shrink-0">
                        <button
                          type="button"
                          onClick={() => setMenuOuvert(menuOuvert === m.matricule ? null : m.matricule)}
                          className="flex size-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          aria-label={`Actions pour ${m.prenom} ${m.nom}`}
                          aria-haspopup="menu"
                          aria-expanded={menuOuvert === m.matricule}
                        >
                          <MoreVertical className="size-4" />
                        </button>

                        {menuOuvert === m.matricule && (
                          <>
                            <div className="fixed inset-0 z-30" onClick={() => setMenuOuvert(null)} aria-hidden="true" />
                            <div
                              role="menu"
                              className="absolute right-0 top-full z-40 mt-1 w-56 overflow-hidden rounded-xl border border-slate-200 bg-papier shadow-lg dark:border-slate-700 dark:bg-slate-800"
                            >
                              {peutPromouvoir(m) && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setMenuOuvert(null)
                                    setConfirmation({ type: 'promouvoir', membre: m })
                                  }}
                                  className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-slate-700 transition hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700"
                                >
                                  <Shield className="size-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                                  Nommer administrateur
                                </button>
                              )}
                              {peutDemettre(m) && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setMenuOuvert(null)
                                    setConfirmation({ type: 'demettre', membre: m })
                                  }}
                                  className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-slate-700 transition hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700"
                                >
                                  <UserMinus className="size-4 text-slate-500" aria-hidden="true" />
                                  Retirer les droits d'admin
                                </button>
                              )}
                              {peutRetirer(m) && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setMenuOuvert(null)
                                    setConfirmation({ type: 'retirer', membre: m })
                                  }}
                                  className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-red-600 transition hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                                >
                                  <UserMinus className="size-4" aria-hidden="true" />
                                  Retirer du canal
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="sticky bottom-0 flex items-center justify-between border-t border-slate-200 bg-papier/95 px-4 py-3 backdrop-blur-xl dark:border-slate-700 dark:bg-slate-800/95 md:px-6">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Page {page}/{totalPages}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="rounded-lg border border-slate-200 bg-papier px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  Précédent
                </button>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="rounded-lg border border-slate-200 bg-papier px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  Suivant
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Modales */}
        {ajoutOuvert && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-sm sm:items-center"
            onClick={fermerAjout}
          >
            <div
              role="dialog"
              aria-modal="true"
              className="w-full max-w-lg rounded-t-3xl bg-papier p-6 shadow-2xl dark:bg-slate-800 sm:rounded-3xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  Ajouter des membres
                </h3>
                <button
                  type="button"
                  onClick={fermerAjout}
                  className="flex size-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700"
                  aria-label="Fermer"
                >
                  <X className="size-4" />
                </button>
              </div>

              <SelecteurDestinataires
                choisis={nouveaux}
                onChange={(liste) => {
                  const exclus = new Set(membresTries.map((m) => m.matricule))
                  setNouveaux(liste.filter((p) => !exclus.has(p.matricule)))
                }}
                exclure={membresTries.map((m) => m.matricule)}
              />

              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={fermerAjout}
                  className="rounded-full px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={ajouterMembres}
                  disabled={nouveaux.length === 0 || enCours}
                  className="inline-flex items-center gap-2 rounded-full bg-action-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-action-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {enCours && (
                    <span className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white motion-reduce:animate-none" aria-hidden="true" />
                  )}
                  Ajouter{nouveaux.length > 0 && ` (${nouveaux.length})`}
                </button>
              </div>
            </div>
          </div>
        )}

        <ConfirmationModal
          ouvert={Boolean(configConfirmation)}
          onFermer={() => setConfirmation(null)}
          onConfirmer={confirmer}
          texteAnnuler="Annuler"
          enCours={enCours}
          {...(configConfirmation ?? {})}
        />
      </div>
    )
  }

  /* ========== VUE : INFOS DU CANAL (défaut, style Telegram) ========== */
  return (
    <div className="flex h-full flex-col overflow-y-auto bg-salle">
      {/* ===== En-tête ===== */}
      <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-3 border-b border-slate-200/70 bg-papier/90 px-4 backdrop-blur-xl dark:border-slate-700 md:px-6">
        <button
          type="button"
          onClick={onRetour}
          aria-label="Retour au canal"
          title="Retour"
          className="flex size-9 shrink-0 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-600"
        >
          <ArrowLeft className="size-[18px]" />
        </button>
        <h1 className="min-w-0 flex-1 truncate font-display font-semibold text-slate-900 dark:text-slate-100">
          Paramètres du canal
        </h1>
      </header>

      <div className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-6 md:px-6 md:py-8">
        {erreur && (
          <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300" role="alert">
            {erreur}
          </p>
        )}

        {/* --- Identité du canal --- */}
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-papier shadow-sm dark:border-slate-700" aria-label="Informations du canal">
          <div className="flex flex-col items-center gap-5 p-6 text-center sm:flex-row sm:text-left">
            <div className="relative shrink-0">
              <PhotoCanal emoji={emoji} url={urlPhoto} />
              {modeEdition && peutModifier && (
                <>
                  <button
                    type="button"
                    onClick={() => inputPhotoRef.current?.click()}
                    className="absolute -bottom-1 -right-1 grid size-9 place-items-center rounded-full bg-action-600 text-white shadow-md transition hover:bg-action-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-600"
                    aria-label="Changer la photo du canal"
                  >
                    <Camera className="size-4" />
                  </button>
                  <input
                    ref={inputPhotoRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={choisirPhoto}
                  />
                </>
              )}
            </div>

            <div className="min-w-0 flex-1">
              {modeEdition && peutModifier ? (
                <div className="space-y-3">
                  <div>
                    <label htmlFor="identifiant-canal" className="sr-only">Identifiant du canal</label>
                    <div className="flex items-center gap-2 rounded-xl border border-slate-300 bg-papier px-4 py-2 dark:border-slate-600">
                      <Hash className="size-5 shrink-0 text-slate-400" />
                      <input
                        id="identifiant-canal"
                        type="text"
                        value={identifiant}
                        onChange={(e) => setIdentifiant(e.target.value.toLowerCase().replace(/[^a-z0-9-_]/g, ''))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.nativeEvent?.isComposing) enregistrerInfos()
                        }}
                        maxLength={LONGUEUR_TITRE}
                        autoComplete="off"
                        placeholder="identifiant-du-canal"
                        className="w-full bg-transparent text-xl font-bold text-slate-900 focus:outline-none dark:text-slate-100"
                      />
                    </div>
                    {identifiantNettoye === '' && (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">L'identifiant ne peut pas être vide.</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="description-canal" className="sr-only">Description du canal</label>
                    <textarea
                      id="description-canal"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      maxLength={LONGUEUR_DESC}
                      rows={2}
                      placeholder="Description du canal (optionnel)"
                      className="w-full resize-none rounded-xl border border-slate-300 bg-papier px-4 py-2 text-sm text-slate-700 focus:border-action-500 focus:outline-none focus:ring-4 focus:ring-action-500/15 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                    />
                  </div>
                  <div>
                    <label htmlFor="emoji-canal" className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Emoji du canal</label>
                    <input
                      id="emoji-canal"
                      type="text"
                      value={emoji}
                      onChange={(e) => setEmoji(e.target.value.slice(0, 2))}
                      maxLength={2}
                      placeholder="#"
                      className="w-20 rounded-xl border border-slate-300 bg-papier px-3 py-2 text-center text-lg dark:border-slate-600 dark:bg-slate-800"
                    />
                  </div>
                </div>
              ) : (
                <>
                  <h2 className="truncate font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
                    #{conversation.identifiant_canal || 'canal-sans-nom'}
                  </h2>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    {conversation.description_canal || 'Aucune description'}
                  </p>
                </>
              )}
            </div>

            {peutModifier && (
              <div className="flex shrink-0 gap-2">
                {modeEdition ? (
                  <>
                    <button
                      type="button"
                      onClick={annulerEdition}
                      disabled={enCours}
                      className="rounded-full px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Annuler
                    </button>
                    <button
                      type="button"
                      onClick={enregistrerInfos}
                      disabled={!aDesChangements || identifiantNettoye === '' || enCours}
                      className="inline-flex items-center gap-2 rounded-full bg-action-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-action-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {enCours ? (
                        <span className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white motion-reduce:animate-none" aria-hidden="true" />
                      ) : (
                        <Check className="size-4" aria-hidden="true" />
                      )}
                      Enregistrer
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setModeEdition(true)}
                    className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-papier px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Settings className="size-4" aria-hidden="true" />
                    Modifier
                  </button>
                )}
              </div>
            )}
          </div>
        </section>

        {/* --- Notifications --- */}
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-papier shadow-sm dark:border-slate-700">
          <div className="px-6 py-4">
            <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <Bell className="size-4" />
              Notifications
            </h3>
            <div className="mt-3 space-y-1">
              {[
                { value: 'TOUTES', label: 'Toutes les notifications', desc: 'Recevoir tous les messages' },
                { value: 'MENTIONS', label: 'Mentions uniquement', desc: 'Seulement quand on vous mentionne (@)' },
                { value: 'SILENCIEUX', label: 'Silencieux', desc: 'Aucune notification' },
              ].map((option) => (
                <label
                  key={option.value}
                  className="flex cursor-pointer items-start gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                >
                  <input
                    type="radio"
                    name="notifications"
                    checked={notifications === option.value}
                    onChange={() => changerNotifications(option.value)}
                    className="mt-0.5 size-4 text-action-600 focus:ring-action-500"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{option.label}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{option.desc}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>
        </section>

        {/* --- Bouton Membres (style Telegram) --- */}
        <button
          type="button"
          onClick={() => setVue('membres')}
          className="group flex w-full items-center gap-4 overflow-hidden rounded-3xl border border-slate-200 bg-papier p-5 text-left shadow-sm transition-all hover:bg-slate-50 hover:shadow-md dark:border-slate-700 dark:hover:bg-slate-800/50"
        >
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 transition-colors group-hover:bg-blue-100 dark:bg-blue-900/30 dark:text-blue-400 dark:group-hover:bg-blue-900/50">
            <Users className="size-6" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Membres
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {membresTries.length} membre{membresTries.length > 1 ? 's' : ''} · {admins.length} admin{admins.length > 1 ? 's' : ''}
            </p>
          </div>
          <ChevronRight className="size-5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1" />
        </button>

        {/* --- Contenu partagé (si admin) --- */}
        {estAdmin && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => navigate(`/canaux/${ref}/fichiers`)}
              className="group flex w-full items-center gap-4 overflow-hidden rounded-3xl border border-slate-200 bg-papier p-5 text-left shadow-sm transition-all hover:bg-slate-50 hover:shadow-md dark:border-slate-700 dark:hover:bg-slate-800/50"
            >
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-mangue-50 text-mangue-600 transition-colors group-hover:bg-mangue-100 dark:bg-mangue-900/30 dark:text-mangue-400">
                <Paperclip className="size-6" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Fichiers partagés
                </p>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {statsContenu.fichiers} fichier{statsContenu.fichiers > 1 ? 's' : ''}
                </p>
              </div>
              <ChevronRight className="size-5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1" />
            </button>

            <button
              type="button"
              onClick={() => navigate(`/canaux/${ref}/liens`)}
              className="group flex w-full items-center gap-4 overflow-hidden rounded-3xl border border-slate-200 bg-papier p-5 text-left shadow-sm transition-all hover:bg-slate-50 hover:shadow-md dark:border-slate-700 dark:hover:bg-slate-800/50"
            >
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 transition-colors group-hover:bg-blue-100 dark:bg-blue-900/30 dark:text-blue-400">
                <LinkIcon className="size-6" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Liens partagés
                </p>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {statsContenu.liens} lien{statsContenu.liens > 1 ? 's' : ''}
                </p>
              </div>
              <ChevronRight className="size-5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1" />
            </button>

            <button
              type="button"
              onClick={() => navigate(`/canaux/${ref}/epingles`)}
              className="group flex w-full items-center gap-4 overflow-hidden rounded-3xl border border-slate-200 bg-papier p-5 text-left shadow-sm transition-all hover:bg-slate-50 hover:shadow-md dark:border-slate-700 dark:hover:bg-slate-800/50"
            >
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 transition-colors group-hover:bg-amber-100 dark:bg-amber-900/30 dark:text-amber-400">
                <Pin className="size-6" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Messages épinglés
                </p>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {statsContenu.epingles} message{statsContenu.epingles > 1 ? 's' : ''}
                </p>
              </div>
              <ChevronRight className="size-5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1" />
            </button>
          </div>
        )}

        {/* --- Journal d'activité (si admin) --- */}
        {estAdmin && (
          <button
            type="button"
            onClick={() => navigate(`/canaux/${ref}/historique`)}
            className="group flex w-full items-center gap-4 overflow-hidden rounded-3xl border border-slate-200 bg-papier p-5 text-left shadow-sm transition-all hover:bg-slate-50 hover:shadow-md dark:border-slate-700 dark:hover:bg-slate-800/50"
          >
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-600 transition-colors group-hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400">
              <History className="size-6" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Journal d'activité
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Historique des actions du canal
              </p>
            </div>
            <ChevronRight className="size-5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1" />
          </button>
        )}

        {/* --- Export (si admin) --- */}
        {estAdmin && (
          <button
            type="button"
            onClick={async () => {
              try {
                const response = await api.get(`/api/canaux/${ref}/export`, { responseType: 'blob' })
                const url = window.URL.createObjectURL(new Blob([response.data]))
                const link = document.createElement('a')
                link.href = url
                link.setAttribute('download', `canal-${conversation.identifiant_canal}-${new Date().toISOString().split('T')[0]}.zip`)
                document.body.appendChild(link)
                link.click()
                link.remove()
                window.URL.revokeObjectURL(url)
              } catch (err) {
                setErreur(messageErreur(err))
              }
            }}
            className="group flex w-full items-center gap-4 overflow-hidden rounded-3xl border border-slate-200 bg-papier p-5 text-left shadow-sm transition-all hover:bg-slate-50 hover:shadow-md dark:border-slate-700 dark:hover:bg-slate-800/50"
          >
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-green-50 text-green-600 transition-colors group-hover:bg-green-100 dark:bg-green-900/30 dark:text-green-400">
              <Download className="size-6" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Exporter l'historique
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Télécharger tous les messages et fichiers
              </p>
            </div>
            <ChevronRight className="size-5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1" />
          </button>
        )}

        {/* --- Zone sensible --- */}
        <div className="space-y-2 pt-4">
          <button
            type="button"
            onClick={() => setConfirmation({ type: 'quitter' })}
            disabled={enCours}
            className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-papier px-5 py-3.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <LogOut className="size-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            Quitter le canal
          </button>

          {estAdmin && (
            <button
              type="button"
              onClick={() => setConfirmation({ type: 'supprimer' })}
              disabled={enCours}
              className="flex w-full items-center gap-3 rounded-2xl border border-red-200 bg-papier px-5 py-3.5 text-sm font-medium text-red-600 transition hover:bg-red-50 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Supprimer le canal
            </button>
          )}
        </div>
      </div>

      <ConfirmationModal
        ouvert={Boolean(configConfirmation)}
        onFermer={() => setConfirmation(null)}
        onConfirmer={confirmer}
        texteAnnuler="Annuler"
        enCours={enCours}
        {...(configConfirmation ?? {})}
      />
    </div>
  )
}