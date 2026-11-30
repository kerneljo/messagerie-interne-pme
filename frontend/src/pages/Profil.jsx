import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Camera, Check, Copy, Lock, Mail, Pencil, Settings } from 'lucide-react'
import api from '../api'
import { useAuth } from '../AuthContext'
import { Bouton, Chargement } from '../components/ui'
import ConfirmationModal from '../components/ConfirmationModal'
import { CARTE, FOCUS, ChampMdp } from '../components/profilCommun'

const TAILLE_MAX_PHOTO = 5 * 1024 * 1024
const TYPES_PHOTO = ['image/jpeg', 'image/png', 'image/webp']
const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/* ───────────────────────────── Utilitaires ───────────────────────────── */

const libellePoste = (poste) => (typeof poste === 'string' ? poste : poste?.libelle) || ''

function formaterDate(iso, avecHeure = true) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    ...(avecHeure ? { hour: '2-digit', minute: '2-digit' } : {}),
  })
}

/* ───────────────────────────── Page ───────────────────────────── */

export default function Profil() {
  const { rafraichir } = useAuth()
  const [chargement, setChargement] = useState(true)
  const [echec, setEchec] = useState(false)
  const [profil, setProfil] = useState(null)

  async function charger() {
    try {
      const r = await api.get('/api/profil')
      setProfil(r.data)
      setEchec(false)
      await rafraichir?.()
    } catch {
      setEchec(true)
    } finally {
      setChargement(false)
    }
  }

  useEffect(() => {
    charger()
  }, [])

  if (chargement) return <Chargement />

  if (echec && !profil) {
    return (
      <div className="mx-auto max-w-[1400px] p-4 md:p-8">
        <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center dark:border-red-500/30 dark:bg-red-500/15">
          <AlertTriangle className="mx-auto mb-3 size-10 text-red-500 dark:text-red-400" aria-hidden="true" />
          <p className="text-sm text-red-700 dark:text-red-300">Impossible de charger le profil.</p>
        </div>
      </div>
    )
  }

  const poste = libellePoste(profil.poste)
  const actif = profil.statut_compte !== 'desactive'

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-6 pb-12 md:px-8 md:py-10 xl:max-w-[1600px]">
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[340px_minmax(0,1fr)] xl:gap-12">

        <CarteIdentite profil={profil} poste={poste} actif={actif} onChange={charger} />

        <div className="flex min-w-0 flex-col gap-6">
          <CarteCoordonnees profil={profil} onChange={charger} />
          <CarteInfosPro profil={profil} poste={poste} />
        </div>
      </div>
    </div>
  )
}

/* ───────────────────────────── Photo : logique ───────────────────────────── */

function usePhotoProfil(onChange) {
  const [uploadEnCours, setUploadEnCours] = useState(false)
  const [erreur, setErreur] = useState('')
  const [confirmation, setConfirmation] = useState(false)
  const [suppressionEnCours, setSuppressionEnCours] = useState(false)
  const inputRef = useRef(null)

  async function choisirFichier(e) {
    const fichier = e.target.files?.[0]
    if (inputRef.current) inputRef.current.value = ''
    if (!fichier) return
    setErreur('')

    if (fichier.size > TAILLE_MAX_PHOTO) {
      setErreur(`L'image ne doit pas dépasser ${TAILLE_MAX_PHOTO / (1024 * 1024)} Mo.`)
      return
    }
    if (!TYPES_PHOTO.includes(fichier.type)) {
      setErreur('Formats acceptés : JPG, PNG, WEBP.')
      return
    }

    setUploadEnCours(true)
    const donnees = new FormData()
    donnees.append('photo', fichier)

    try {
      await api.post('/api/profil/photo', donnees)
      await onChange()
    } catch (err) {
      const data = err.response?.data
      setErreur(data?.errors?.photo?.[0] || data?.message || "Erreur lors de l'envoi.")
    } finally {
      setUploadEnCours(false)
    }
  }

  async function supprimer() {
    setSuppressionEnCours(true)
    setErreur('')
    try {
      await api.delete('/api/profil/photo')
      setConfirmation(false)
      await onChange()
    } catch (err) {
      setConfirmation(false)
      setErreur(err.response?.data?.message || 'Suppression impossible.')
    } finally {
      setSuppressionEnCours(false)
    }
  }

  return {
    inputRef, uploadEnCours, erreur, confirmation, setConfirmation,
    suppressionEnCours, choisirFichier, supprimer,
  }
}

/* ───────────────────────────── Carte d'identité ───────────────────────────── */

function CarteIdentite({ profil, poste, actif, onChange }) {
  const photo = usePhotoProfil(onChange)
  const nomComplet = `${profil.prenom ?? ''} ${profil.nom ?? ''}`.trim()
  const ligne = [poste, profil.service?.nom_service].filter(Boolean).join(' · ')

  return (
    <section className={`${CARTE} flex flex-col gap-6 px-8 py-8 lg:sticky lg:top-8`}>
      <div className="flex flex-col items-center gap-2 text-center">
        <div className="relative">
          {profil.photo_url ? (
            <img src={profil.photo_url} alt={nomComplet} className="size-32 rounded-full object-cover shadow-md" />
          ) : (
            <div className="flex size-32 items-center justify-center rounded-full bg-slate-100 font-display text-4xl font-extrabold text-slate-700 shadow-sm dark:bg-slate-200 dark:text-slate-800">
              {profil.prenom?.[0]}
              {profil.nom?.[0]}
            </div>
          )}

          <button
            type="button"
            onClick={() => photo.inputRef.current?.click()}
            disabled={photo.uploadEnCours}
            aria-busy={photo.uploadEnCours}
            aria-label="Changer la photo de profil"
            title="Changer la photo"
            className={`absolute -bottom-1 -right-1 flex size-10 items-center justify-center rounded-full border-2 border-papier bg-action-600 text-white shadow-md transition hover:bg-action-700 disabled:opacity-60 ${FOCUS}`}
          >
            {photo.uploadEnCours ? (
              <span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />
            ) : (
              <Camera className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <input
          ref={photo.inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={photo.choisirFichier}
          aria-label="Choisir une photo de profil"
        />

        {profil.photo_url && (
          <button
            type="button"
            onClick={() => photo.setConfirmation(true)}
            className={`min-h-11 rounded-lg px-3 text-[13px] text-slate-600 transition hover:text-red-600 ${FOCUS}`}
          >
            Retirer la photo
          </button>
        )}

        {photo.erreur && (
          <p className="text-sm text-red-600 dark:text-red-400" role="alert">
            {photo.erreur}
          </p>
        )}

        <h2 className="mt-3 font-display text-2xl font-extrabold text-slate-900">{nomComplet}</h2>
        {ligne && <p className="text-sm text-slate-600">{ligne}</p>}

        <div className="mt-2 flex flex-wrap justify-center gap-2">
          {profil.role?.libelle && (
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-200 dark:text-slate-800">
              {profil.role.libelle}
            </span>
          )}
          {!actif && (
            <span className="rounded-full bg-mangue-300/40 px-3 py-1 text-xs font-semibold text-mangue-500 dark:bg-mangue-400/20 dark:text-mangue-400">
              Compte désactivé
            </span>
          )}
        </div>
      </div>

      <dl className="flex flex-col gap-5 border-t border-slate-200/80 pt-6 text-sm dark:border-slate-300">
        <div className="flex flex-col gap-1">
          <dt className="text-[13px] text-slate-600">Compte créé le</dt>
          <dd className="font-semibold text-slate-900">{formaterDate(profil.date_creation, false)}</dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-[13px] text-slate-600">Dernière connexion</dt>
          <dd className="font-semibold text-slate-900">{formaterDate(profil.derniere_connexion)}</dd>
        </div>
      </dl>

      <Link
        to="/parametres/securite"
        className={`flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-papier px-5 text-[13px] font-semibold text-slate-900 shadow-sm transition hover:bg-slate-50 hover:shadow dark:border-slate-300 dark:hover:bg-slate-100 ${FOCUS}`}
      >
        <Settings className="size-4" aria-hidden="true" />
        Sécurité et apparence
      </Link>

      <ConfirmationModal
        ouvert={photo.confirmation}
        onFermer={() => photo.setConfirmation(false)}
        onConfirmer={photo.supprimer}
        titre="Retirer la photo ?"
        message="Vos initiales seront affichées à la place de votre photo de profil."
        texteConfirmer="Retirer"
        texteAnnuler="Annuler"
        variant="danger"
        enCours={photo.suppressionEnCours}
      />
    </section>
  )
}

/* ───────────────────────────── Informations professionnelles ───────────────────────────── */

function Ligne({ label, children, derniere = false }) {
  return (
    <div
      className={`grid grid-cols-1 gap-1 py-4 sm:grid-cols-[190px_minmax(0,1fr)] sm:gap-6 ${
        derniere ? '' : 'border-b border-slate-100 dark:border-slate-200'
      }`}
    >
      <dt className="text-slate-600">{label}</dt>
      <dd className="break-words font-semibold text-slate-900">{children}</dd>
    </div>
  )
}

function CarteInfosPro({ profil, poste }) {
  return (
    <section className={CARTE}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-8 py-5 dark:border-slate-300">
        <h3 className="font-display text-lg font-extrabold text-slate-900">Informations professionnelles</h3>
        <span className="flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-200 dark:text-slate-800">
          <Lock className="size-3" aria-hidden="true" />
          Géré par l'administrateur
        </span>
      </header>
      <dl className="px-8 pb-3 text-sm">
        <Ligne label="Prénom">{profil.prenom}</Ligne>
        <Ligne label="Nom">{profil.nom}</Ligne>
        <Ligne label="Intitulé">{poste || '—'}</Ligne>
        <Ligne label="Service">{profil.service?.nom_service || '—'}</Ligne>
        <Ligne label="Rôle" derniere>{profil.role?.libelle || '—'}</Ligne>
      </dl>
      <p className="border-t border-slate-100 px-8 py-4 text-[13px] text-slate-600 dark:border-slate-200">
        Une correction est nécessaire ? Contactez votre administrateur.
      </p>
    </section>
  )
}

/* ───────────────────────────── Coordonnées ───────────────────────────── */

function CarteCoordonnees({ profil, onChange }) {
  const [edition, setEdition] = useState(false)
  const [email, setEmail] = useState(profil.email || '')
  const [motDePasse, setMotDePasse] = useState('')
  const [voir, setVoir] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')
  const [erreursChamps, setErreursChamps] = useState({})
  const [succes, setSucces] = useState('')
  const [copie, setCopie] = useState(false)

  useEffect(() => {
    if (!copie) return undefined
    const t = setTimeout(() => setCopie(false), 1500)
    return () => clearTimeout(t)
  }, [copie])

  useEffect(() => {
    if (!succes) return undefined
    const t = setTimeout(() => setSucces(''), 5000)
    return () => clearTimeout(t)
  }, [succes])

  async function copier() {
    if (!profil.email) return
    try {
      await navigator.clipboard.writeText(profil.email)
      setCopie(true)
    } catch {
      // presse-papiers indisponible
    }
  }

  function ouvrir() {
    setEmail(profil.email || '')
    setMotDePasse('')
    setErreur('')
    setErreursChamps({})
    setSucces('')
    setEdition(true)
  }

  function annuler() {
    setEdition(false)
    setErreur('')
    setErreursChamps({})
    setMotDePasse('')
  }

  async function enregistrer(e) {
    e.preventDefault()
    setErreur('')
    setErreursChamps({})

    const propre = email.trim()
    if (!REGEX_EMAIL.test(propre)) {
      setErreursChamps({ email: ['Adresse e-mail invalide.'] })
      return
    }
    if (propre.toLowerCase() === (profil.email || '').toLowerCase()) {
      setErreursChamps({ email: ['C\'est déjà votre adresse actuelle.'] })
      return
    }

    setEnvoi(true)
    try {
      const r = await api.put('/api/profil/email', {
        email: propre,
        mot_de_passe_actuel: motDePasse,
      })
      setSucces(r.data?.message || 'Adresse e-mail mise à jour.')
      setEdition(false)
      setMotDePasse('')
      await onChange()
    } catch (err) {
      const data = err.response?.data
      if (data?.errors) setErreursChamps(data.errors)
      setErreur(data?.errors ? '' : data?.message || 'Modification impossible.')
    } finally {
      setEnvoi(false)
    }
  }

  const erreurEmail = erreursChamps.email?.[0]

  return (
    <section className={CARTE}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-8 py-5 dark:border-slate-300">
        <h3 className="font-display text-lg font-extrabold text-slate-900">Coordonnées</h3>
        {!edition && (
          <button
            type="button"
            onClick={ouvrir}
            className={`flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 bg-papier px-5 text-[13px] font-semibold text-slate-900 shadow-sm transition hover:bg-slate-50 hover:shadow dark:border-slate-300 dark:hover:bg-slate-100 ${FOCUS}`}
          >
            <Pencil className="size-4" aria-hidden="true" />
            Modifier
          </button>
        )}
      </header>

      {succes && (
        <div
          className="mx-8 mt-5 flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-400/30 dark:bg-blue-500/15"
          role="status"
        >
          <Check className="mt-0.5 size-4 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <p className="text-sm text-blue-800 dark:text-blue-300">{succes}</p>
        </div>
      )}

      {!edition ? (
        <dl className="px-8 pb-3 text-sm">
          <Ligne label="Adresse e-mail" derniere>
            <div className="flex items-center justify-between gap-4">
              <span className="flex min-w-0 items-center gap-2.5">
                <Mail className="size-5 shrink-0 text-slate-400" aria-hidden="true" />
                <span className="min-w-0 break-all text-base">{profil.email || '—'}</span>
              </span>
              {profil.email && (
                <button
                  type="button"
                  onClick={copier}
                  className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 ${FOCUS}`}
                  aria-label={copie ? 'Adresse copiée' : "Copier l'adresse e-mail"}
                >
                  {copie ? (
                    <Check className="size-4 text-blue-600" aria-hidden="true" />
                  ) : (
                    <Copy className="size-4" aria-hidden="true" />
                  )}
                  {copie ? 'Copié' : 'Copier'}
                </button>
              )}
            </div>
          </Ligne>
        </dl>
      ) : (
        <form onSubmit={enregistrer} className="space-y-6 px-8 py-6">
          <div>
            <label htmlFor="nouvel_email" className="mb-2 block text-sm font-semibold text-slate-700">
              Nouvelle adresse e-mail
            </label>
            <input
              id="nouvel_email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
              autoFocus
              aria-invalid={Boolean(erreurEmail)}
              aria-describedby={erreurEmail ? 'nouvel_email-aide' : undefined}
              className={`w-full rounded-xl border bg-papier px-4 py-3.5 text-sm text-slate-900 transition-all placeholder:text-slate-400 focus:outline-none focus:ring-4 ${
                erreurEmail
                  ? 'border-red-300 focus:border-red-400 focus:ring-red-500/15'
                  : 'border-slate-200 focus:border-action-600 focus:ring-action-600/15 dark:border-slate-300'
              }`}
            />
            {erreurEmail && (
              <p id="nouvel_email-aide" className="mt-2 flex items-center gap-1 text-xs text-red-600">
                <AlertTriangle className="size-3" aria-hidden="true" />
                {erreurEmail}
              </p>
            )}
          </div>

          <ChampMdp
            id="mdp_confirmation_email"
            label="Mot de passe actuel"
            value={motDePasse}
            onChange={setMotDePasse}
            erreur={erreursChamps.mot_de_passe_actuel?.[0]}
            voir={voir}
            setVoir={setVoir}
            autoComplete="current-password"
            aide="Demandé pour confirmer qu'il s'agit bien de vous."
          />

          {erreur && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-500/30 dark:bg-red-500/15" role="alert">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-500 dark:text-red-400" aria-hidden="true" />
              <p className="text-sm text-red-700 dark:text-red-300">{erreur}</p>
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-4 border-t border-slate-200/70 pt-6 dark:border-slate-300">
            <button
              type="button"
              onClick={annuler}
              disabled={envoi}
              className={`min-h-11 rounded-lg border border-slate-200 bg-papier px-5 text-[13px] font-semibold text-slate-900 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-300 dark:hover:bg-slate-100 ${FOCUS}`}
            >
              Annuler
            </button>
            <Bouton
              type="submit"
              variante="primaire"
              disabled={envoi || !email.trim() || !motDePasse}
              className="px-6 py-3 font-semibold"
            >
              {envoi ? 'Enregistrement…' : "Enregistrer l'adresse"}
            </Bouton>
          </div>
        </form>
      )}
    </section>
  )
}
