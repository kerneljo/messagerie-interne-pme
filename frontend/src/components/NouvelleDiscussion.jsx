import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence } from 'framer-motion'
import { Info, Megaphone, MessageCircle, Users, X } from 'lucide-react'
import api from '../api'
import { useAuth } from '../AuthContext'
import { useMessagerie } from '../MessagerieContext'
import { messageErreur } from '../utils'
import { Avatar } from './ui'
import SelecteurDestinataires from './SelecteurDestinataires'
import ZoneSaisie from './ZoneSaisie'
import Bulle, { BulleAnimee } from './Bulle'
import FondDiscussion from './FondDiscussion'

const AUCUNE_ACTION = () => {}
const ROUTE_NOUVEAU_GROUPE = '/canaux/nouveau-groupe'

/* ------------------------------------------------------------------
   Politique d'envoi : à aligner avec la validation côté serveur
   (le contrôle ici améliore l'expérience, il ne remplace pas celui du serveur)
   ------------------------------------------------------------------ */
const ROLES_SANS_LIMITE = ['Administrateur', 'Manager']
const LIMITE_DIFFUSION_DEFAUT = 10 // destinataires max pour les autres rôles
const SEUIL_ALERTE_DIFFUSION = 15 // au-delà : l'envoi est signalé comme large diffusion
const NB_RECENTS = 6

/* ------------------------------------------------------------------
   Brouillon : gardé dans sessionStorage (effacé à la fermeture de l'onglet,
   donc rien ne reste sur un poste partagé). Les fichiers ne sont pas conservés.
   ------------------------------------------------------------------ */
const cleBrouillon = (matricule) => `nouvelle-discussion:brouillon:${matricule}`

function lireBrouillon(cle) {
  try {
    const brut = sessionStorage.getItem(cle)
    return brut ? JSON.parse(brut) : null
  } catch {
    return null
  }
}

function supprimerBrouillon(cle) {
  try {
    sessionStorage.removeItem(cle)
  } catch {
    /* stockage indisponible : on ignore */
  }
}

function ecrireBrouillon(cle, etat) {
  const vide = etat.choisis.length === 0 && !etat.texte.trim()
  // Après un envoi partiellement réussi, un brouillon risquerait de provoquer des doublons
  if (vide || etat.reprise) return supprimerBrouillon(cle)
  try {
    const { choisis, texte } = etat
    sessionStorage.setItem(cle, JSON.stringify({ choisis, texte }))
  } catch {
    /* stockage plein ou indisponible : on ignore */
  }
}

/* Bandeau d'information : conversation ou groupe déjà existant */
function BandeauExistante({ children, onOuvrir }) {
  return (
    <div
      role="status"
      className="mx-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-papier/90 px-4 py-3 text-sm text-slate-700 shadow-sm ring-1 ring-black/5 backdrop-blur-md"
    >
      <Info className="size-4 shrink-0 text-action-600" aria-hidden="true" />
      <p className="min-w-0 flex-1">{children}</p>
      <button
        type="button"
        onClick={onOuvrir}
        className="shrink-0 rounded-full bg-action-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-action-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-600"
      >
        Ouvrir
      </button>
    </div>
  )
}

export default function NouvelleDiscussion({ onFermer }) {
  const navigate = useNavigate()
  const { search } = useLocation()
  const { utilisateur } = useAuth()
  const { conversations, recharger } = useMessagerie()

  const cle = cleBrouillon(utilisateur.matricule)
  const [brouillon] = useState(() => lireBrouillon(cle))
  const [brouillonRestaure, setBrouillonRestaure] = useState(Boolean(brouillon))

  const [choisis, setChoisis] = useState(brouillon?.choisis ?? [])
  const [texte, setTexte] = useState(brouillon?.texte ?? '')
  const [fichiers, setFichiers] = useState([])

  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')
  const [visible, setVisible] = useState(false)

  // Conversations déjà créées dont l'envoi du message a échoué :
  // un nouvel essai renvoie le message sans recréer les conversations (pas de doublons)
  const [reprise, setReprise] = useState(null) // { toutes: [ref], echouees: [ref] }

  // Ajout d'un service entier
  const [services, setServices] = useState([])
  const [ajoutService, setAjoutService] = useState({ chargement: false, notice: '' })

  const panneauRef = useRef(null)
  const fermerRef = useRef(null)
  const fermetureRef = useRef(false)
  const termineRef = useRef(false)
  const etatRef = useRef(null)

  /* Le type de discussion se déduit du nombre de destinataires */
  const nb = choisis.length
  const estDirect = nb === 1
  const estDiffusion = nb >= 2
  const contenu = texte.trim()
  const aUnMessage = contenu !== '' || fichiers.length > 0
  const verrouille = envoi || reprise !== null

  // Limite de diffusion selon le rôle
  const limiteDiffusion = ROLES_SANS_LIMITE.includes(utilisateur?.role?.libelle)
    ? Infinity
    : LIMITE_DIFFUSION_DEFAUT
  const depasseLimite = estDiffusion && nb > limiteDiffusion
  const largeDiffusion = estDiffusion && !depasseLimite && nb >= SEUIL_ALERTE_DIFFUSION

  const pret = estDirect || (estDiffusion && aUnMessage && !depasseLimite)

  const manque =
    nb === 0
      ? 'Choisissez un ou plusieurs destinataires'
      : depasseLimite
        ? `Votre rôle permet de diffuser à ${limiteDiffusion} personnes au maximum`
        : estDiffusion && !aUnMessage
          ? 'Écrivez un message ou joignez un fichier'
          : ''

  const nomUnique = choisis[0] ? `${choisis[0].prenom ?? ''} ${choisis[0].nom ?? ''}`.trim() : ''
  const resume = estDirect
    ? `Message direct${nomUnique ? ` à ${nomUnique}` : ''}`
    : estDiffusion
      ? largeDiffusion
        ? `Diffusion à ${nb} personnes : relisez votre message avant l'envoi`
        : `Diffusion à ${nb} personnes : une conversation privée par personne`
      : ''

  const libelleEnvoi = reprise
    ? `Renvoyer à ${reprise.echouees.length} personne${reprise.echouees.length > 1 ? 's' : ''}`
    : estDiffusion
      ? `Envoyer à ${nb} personnes`
      : !aUnMessage
        ? 'Ouvrir la conversation'
        : 'Envoyer'

  // Conversation directe déjà existante avec cette personne
  const existanteDirecte = useMemo(() => {
    if (!estDirect) return null
    const cible = choisis[0].matricule
    return (
      conversations.find(
        (c) => c.type === 'DIRECT' && c.participants?.some((p) => p.matricule === cible),
      ) ?? null
    )
  }, [conversations, choisis, estDirect])

  // Groupe existant qui réunit exactement ces personnes (et vous)
  const groupeExistant = useMemo(() => {
    if (!estDiffusion) return null
    const ids = new Set([utilisateur.matricule, ...choisis.map((p) => p.matricule)])
    return (
      conversations.find(
        (c) =>
          c.type === 'GROUPE' &&
          c.participants?.length === ids.size &&
          c.participants.every((p) => ids.has(p.matricule)),
      ) ?? null
    )
  }, [conversations, choisis, estDiffusion, utilisateur.matricule])

  // Collègues récents : interlocuteurs de vos conversations directes, les plus récentes d'abord
  const recents = useMemo(() => {
    const deja = new Set(choisis.map((p) => p.matricule))
    const vus = new Set()
    const liste = []
    for (const c of conversations) {
      if (c.type !== 'DIRECT') continue
      const autre = c.participants?.find((p) => p.matricule !== utilisateur.matricule)
      if (!autre || vus.has(autre.matricule)) continue
      vus.add(autre.matricule)
      if (!deja.has(autre.matricule)) liste.push(autre)
      if (liste.length >= NB_RECENTS) break
    }
    return liste
  }, [conversations, choisis, utilisateur.matricule])

  // Aperçu du message
  const afficherApercu = contenu !== ''
  const messageApercu = {
    reference_message: 0,
    contenu: texte,
    date_envoi: new Date().toISOString(),
    date_modification: null,
    nb_lecteurs: 0,
    expediteur: utilisateur,
    reactions: [],
    fichiers: [],
  }
  const conversationApercu = {
    type: estDirect ? 'DIRECT' : 'DIFFUSION',
    participants: [utilisateur, ...choisis],
  }

  // Dernier état connu, pour sauvegarder le brouillon à la fermeture
  etatRef.current = { choisis, texte, reprise: reprise !== null }

  /* ---------- Cycle de vie ---------- */

  // Animation d'ouverture
  useEffect(() => {
    const t = setTimeout(() => setVisible(true), 10)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    if (visible) panneauRef.current?.focus({ preventScroll: true })
  }, [visible])

  // Ancien lien « Nouveau groupe » (?mode=groupe) : la création de groupe a sa propre page
  useEffect(() => {
    if (new URLSearchParams(search).get('mode') === 'groupe') {
      termineRef.current = true
      navigate(ROUTE_NOUVEAU_GROUPE, { replace: true })
    }
  }, [search, navigate])

  // Le brouillon est sauvegardé à la fermeture, quelle qu'en soit la cause
  // (clic extérieur, Échap, changement de conversation…), sauf après un envoi réussi
  useEffect(
    () => () => {
      if (!termineRef.current) ecrireBrouillon(cle, etatRef.current)
    },
    [cle],
  )

  // Liste des services (pour ajouter un service entier)
  useEffect(() => {
    let annule = false
    api
      .get('/api/annuaire/services')
      .then(({ data }) => !annule && setServices(data || []))
      .catch(() => !annule && setServices([]))
    return () => {
      annule = true
    }
  }, [])

  // La notice d'ajout de service disparaît d'elle-même
  useEffect(() => {
    if (!ajoutService.notice) return
    const t = setTimeout(() => setAjoutService((a) => ({ ...a, notice: '' })), 4000)
    return () => clearTimeout(t)
  }, [ajoutService.notice])

  function fermer() {
    if (envoi || fermetureRef.current) return
    fermetureRef.current = true
    setVisible(false)
    setTimeout(() => onFermer(), 300)
  }
  fermerRef.current = fermer

  // Échap et clic en dehors du panneau ferment le panneau (le brouillon est conservé)
  useEffect(() => {
    function surTouche(e) {
      if (e.key === 'Escape' && !e.defaultPrevented) fermerRef.current?.()
    }

    function surClicExterieur(e) {
      const panneau = panneauRef.current
      if (!panneau || panneau.contains(e.target)) return
      // Ne pas fermer pour : menus et listes (souvent affichés dans un portail),
      // sélecteur d'emojis, et boutons « Nouvelle discussion » qui rouvrent le panneau
      const ignore = e.target.closest?.(
        '[role="menu"], [role="listbox"], [role="option"], [data-ignorer-clic-exterieur], ' +
          '[aria-label="Nouvelle discussion"], a[href*="nouvelle=1"]',
      )
      if (ignore) return
      fermerRef.current?.()
    }

    document.addEventListener('keydown', surTouche)
    document.addEventListener('pointerdown', surClicExterieur)
    return () => {
      document.removeEventListener('keydown', surTouche)
      document.removeEventListener('pointerdown', surClicExterieur)
    }
  }, [])

  /* ---------- Actions ---------- */

  function ajouterContact(p) {
    setChoisis((actuels) => (actuels.some((x) => x.matricule === p.matricule) ? actuels : [...actuels, p]))
  }

  async function ajouterService(code) {
    if (!code) return
    const nomService =
      services.find((s) => String(s.code_service) === String(code))?.nom_service ?? 'ce service'
    setAjoutService({ chargement: true, notice: '' })
    try {
      const { data } = await api.get('/api/annuaire', { params: { code_service: code, limite: 200 } })
      let ajoutes = 0
      setChoisis((actuels) => {
        const ids = new Set(actuels.map((p) => p.matricule))
        const nouveaux = (data || []).filter((p) => !ids.has(p.matricule))
        ajoutes = nouveaux.length
        return [...actuels, ...nouveaux]
      })
      setAjoutService({
        chargement: false,
        notice:
          ajoutes > 0
            ? `${ajoutes} personne${ajoutes > 1 ? 's' : ''} ajoutée${ajoutes > 1 ? 's' : ''} depuis « ${nomService} »`
            : `Tout le service « ${nomService} » est déjà sélectionné`,
      })
    } catch (err) {
      setAjoutService({ chargement: false, notice: messageErreur(err) })
    }
  }

  function reinitialiser() {
    setChoisis([])
    setTexte('')
    setFichiers([])
    setErreur('')
    setBrouillonRestaure(false)
    supprimerBrouillon(cle)
  }

  function ouvrir(conversation) {
    if (!conversation) return
    termineRef.current = true
    supprimerBrouillon(cle)
    navigate(`/conversations/${conversation.reference_conversation}`)
  }

  // Passe à la page de création de groupe en emmenant les destinataires déjà choisis
  function creerPlutotUnGroupe() {
    termineRef.current = true
    supprimerBrouillon(cle)
    navigate(ROUTE_NOUVEAU_GROUPE, { state: { choisis } })
  }

  function construireMessage() {
    const donnees = new FormData()
    if (contenu) donnees.append('contenu', contenu)
    fichiers.forEach((f) => donnees.append('fichiers[]', f))
    return donnees
  }

  // Un échec de rafraîchissement de la liste ne doit pas bloquer la suite
  async function rafraichir() {
    try {
      await recharger()
    } catch {
      /* la liste se mettra à jour au prochain cycle */
    }
  }

  async function envoyer(e) {
    e?.preventDefault?.()
    if (!pret || envoi) return

    setEnvoi(true)
    setErreur('')

    try {
      let toutes
      let aEnvoyer

      if (reprise) {
        // Nouvel essai : on ne recrée rien, on renvoie seulement aux échecs
        toutes = reprise.toutes
        aEnvoyer = reprise.echouees
      } else {
        const { data } = await api.post('/api/conversations/creer', {
          participants: choisis.map((p) => p.matricule),
          creer_groupe: false,
          titre: null,
        })

        toutes =
          data.type === 'DIFFUSION'
            ? data.conversations.map((c) => c.reference_conversation)
            : [data.conversation.reference_conversation]
        aEnvoyer = toutes

        // Mémorisé tout de suite : si la suite échoue, un nouvel essai ne crée pas de doublons
        setReprise({ toutes, echouees: toutes })
      }

      if (aUnMessage) {
        const resultats = await Promise.allSettled(
          aEnvoyer.map((ref) => api.post(`/api/conversations/${ref}/messages`, construireMessage())),
        )
        const echouees = aEnvoyer.filter((_, i) => resultats[i].status === 'rejected')

        if (echouees.length > 0) {
          const premiereErreur = resultats.find((r) => r.status === 'rejected')
          setReprise({ toutes, echouees })
          await rafraichir()
          setErreur(
            `Le message n'a pas pu être envoyé à ${echouees.length} destinataire${
              echouees.length > 1 ? 's' : ''
            }. ${messageErreur(premiereErreur.reason)} Vous pouvez réessayer.`,
          )
          setEnvoi(false)
          return
        }
      }

      // Succès : le brouillon n'a plus lieu d'être
      termineRef.current = true
      supprimerBrouillon(cle)
      await rafraichir()
      navigate(`/conversations/${toutes[0]}`)
    } catch (err) {
      setErreur(messageErreur(err))
      setEnvoi(false)
    }
  }

  const IconeType = estDiffusion ? Megaphone : MessageCircle

  return (
    <div
      ref={panneauRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="false"
      aria-labelledby="titre-nouvelle-discussion"
      className={`pointer-events-auto absolute inset-y-0 right-0 isolate flex w-full flex-col overflow-hidden border-l border-slate-200 bg-slate-50 shadow-[-8px_0_24px_-12px_rgba(0,0,0,0.15)] outline-none transition-transform duration-300 ease-out motion-reduce:transition-none ${
        visible ? 'translate-x-0' : 'translate-x-full'
      }`}
    >
      <h2 id="titre-nouvelle-discussion" className="sr-only">
        Nouvelle discussion
      </h2>

      <FondDiscussion className="pointer-events-none absolute inset-0 -z-10 size-full" />

      {/* ===== En-tête : destinataires et ajout rapide ===== */}
      <div className="relative z-20 shrink-0 border-b border-slate-200/70 bg-papier/90 py-3 pl-4 pr-16 backdrop-blur-xl md:pl-6">
        <button
          type="button"
          onClick={fermer}
          disabled={envoi}
          aria-label="Fermer"
          title="Fermer (Échap)"
          className="absolute right-4 top-3 flex size-9 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-900/5 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-600 disabled:opacity-50 md:right-6"
        >
          <X className="size-[18px]" aria-hidden="true" />
        </button>

        <fieldset disabled={verrouille} className="m-0 min-w-0 border-0 p-0">
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
            <IconeType className="size-4 text-action-600" aria-hidden="true" />
            {estDiffusion ? 'Diffusion' : 'Nouveau message'}
          </p>

          <div className="grid grid-cols-1 items-start gap-x-3 gap-y-3 sm:grid-cols-[4.25rem_minmax(0,1fr)]">

            {/* Destinataires */}
            <span
              id="libelle-destinataires"
              className="hidden pt-3 text-xs font-semibold uppercase tracking-wider text-slate-600 sm:block"
            >
              À
            </span>
            <div className="min-w-0" role="group" aria-labelledby="libelle-destinataires">
              <SelecteurDestinataires choisis={choisis} onChange={setChoisis} />
            </div>

            {/* Ajout rapide : récents et service entier, même hauteur */}
            {(recents.length > 0 || services.length > 0) && (
              <>
                <span className="hidden pt-2 text-xs font-semibold uppercase tracking-wider text-slate-600 sm:block">
                  Ajouter
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {recents.map((p) => (
                      <button
                        key={p.matricule}
                        type="button"
                        onClick={() => ajouterContact(p)}
                        title={`Ajouter ${p.prenom ?? ''} ${p.nom ?? ''}`}
                        className="inline-flex h-8 items-center gap-2 rounded-full border border-slate-300 bg-papier pl-1 pr-3 text-xs font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-action-600"
                      >
                        <Avatar prenom={p.prenom} nom={p.nom} photoUrl={p.photo_url} taille="sm" />
                        {p.prenom}
                      </button>
                    ))}

                    {recents.length > 0 && services.length > 0 && (
                      <span className="mx-1 h-5 w-px bg-slate-300" aria-hidden="true" />
                    )}

                    {services.length > 0 && (
                      <>
                        <label htmlFor="ajout-service" className="sr-only">
                          Ajouter tout un service
                        </label>
                        <select
                          id="ajout-service"
                          value=""
                          onChange={(e) => ajouterService(e.target.value)}
                          disabled={ajoutService.chargement}
                          className="h-8 rounded-full border border-slate-300 bg-papier pl-3.5 pr-8 text-xs font-medium text-slate-700 transition hover:border-slate-400 focus:border-action-500 focus:outline-none focus:ring-4 focus:ring-action-500/15 disabled:opacity-60"
                        >
                          <option value="">
                            {ajoutService.chargement ? 'Ajout en cours…' : 'Un service entier…'}
                          </option>
                          {services.map((s) => (
                            <option key={s.code_service} value={s.code_service}>
                              {s.nom_service} ({s.nb_utilisateurs})
                            </option>
                          ))}
                        </select>
                      </>
                    )}
                  </div>

                  {ajoutService.notice && (
                    <p className="mt-2 text-xs text-slate-600" role="status">
                      {ajoutService.notice}
                    </p>
                  )}
                </div>
              </>
            )}

            {/* Plusieurs destinataires : on explique la diffusion et on propose le groupe */}
            {estDiffusion && (
              <>
                <span className="hidden sm:block" aria-hidden="true" />
                <p className="text-xs leading-relaxed text-slate-600" aria-live="polite">
                  Chaque personne recevra le message dans sa propre conversation privée, sans voir
                  les autres destinataires.{' '}
                  <button
                    type="button"
                    onClick={creerPlutotUnGroupe}
                    className="font-semibold text-action-700 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-action-600"
                  >
                    Créer plutôt un groupe
                  </button>
                </p>
              </>
            )}
          </div>
        </fieldset>
      </div>

      {/* ===== Zone centrale ===== */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-4 pt-3 md:px-6">
        {brouillonRestaure && (
          <div
            role="status"
            className="mx-auto mb-3 flex w-full max-w-md items-center justify-between gap-3 rounded-full bg-papier/85 px-4 py-2 text-xs text-slate-600 shadow-sm ring-1 ring-black/5 backdrop-blur-md"
          >
            <span>Brouillon restauré (les fichiers joints ne sont pas conservés)</span>
            <button
              type="button"
              onClick={reinitialiser}
              className="shrink-0 font-semibold text-slate-800 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-action-600"
            >
              Effacer
            </button>
          </div>
        )}

        <div className="sticky top-0 z-10 flex justify-center pb-2">
          <span
            className={`rounded-full px-3 py-1 text-xs font-medium shadow-sm backdrop-blur-md ${
              depasseLimite || largeDiffusion
                ? 'bg-amber-100/90 text-amber-900'
                : 'bg-papier/80 text-slate-600'
            }`}
            aria-live="polite"
          >
            {manque || resume}
          </span>
        </div>

        {existanteDirecte && (
          <div className="mt-2">
            <BandeauExistante onOuvrir={() => ouvrir(existanteDirecte)}>
              Vous avez déjà une conversation avec {nomUnique || 'cette personne'}.
            </BandeauExistante>
          </div>
        )}

        {groupeExistant && (
          <div className="mt-2">
            <BandeauExistante onOuvrir={() => ouvrir(groupeExistant)}>
              Un groupe réunit déjà ces personnes : « {groupeExistant.titre} ».
            </BandeauExistante>
          </div>
        )}

        <div
          className="mt-auto pt-4"
          aria-hidden="true"
          ref={(el) => {
            if (el) el.setAttribute('inert', '')
          }}
        >
          <AnimatePresence>
            {afficherApercu && (
              <BulleAnimee key="apercu">
                <Bulle
                  m={messageApercu}
                  moi
                  conversation={conversationApercu}
                  premierDuGroupe
                  onRepondre={AUCUNE_ACTION}
                  onModifier={AUCUNE_ACTION}
                  onSupprimer={AUCUNE_ACTION}
                  onReagir={AUCUNE_ACTION}
                  onOuvrirEmoji={AUCUNE_ACTION}
                />
              </BulleAnimee>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* ===== Zone de saisie ===== */}
      <footer className="relative z-10 shrink-0 px-4 pb-6 pt-2 md:px-6">
        <div className="mx-auto w-full max-w-4xl">
          {erreur && (
            <p className="mb-2 text-center text-sm text-red-600" role="alert">
              {erreur}
            </p>
          )}

          <ZoneSaisie
            texte={texte}
            onTexte={setTexte}
            fichiers={fichiers}
            onFichiers={setFichiers}
            onEnvoyer={envoyer}
            onErreur={setErreur}
            peutEnvoyer={pret}
            envoiSansContenu={estDirect}
            libelleEnvoi={libelleEnvoi}
            envoi={envoi}
            ariaLabel="Message"
            placeholder={
              estDiffusion
                ? 'Écrivez un message pour chaque destinataire… '
                : 'Écrivez un message… '
            }
          />
        </div>
      </footer>
    </div>
  )
}
