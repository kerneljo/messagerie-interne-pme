import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams, useOutletContext } from 'react-router-dom'
import { createPortal } from 'react-dom'
import {
  AlertTriangle, ArrowLeft, Check, Info, KeyRound, Monitor, Moon, Palette, Shield, Smartphone, Sun, Laptop, ArrowRight, Loader2
} from 'lucide-react'
import api from '../api'
import { useTheme } from '../ThemeContext'
import { Bouton } from '../components/ui'
import ConfirmationModal from '../components/ConfirmationModal'
import { CARTE, FOCUS, ChampMdp } from '../components/profilCommun'

const LONGUEUR_CODE = 6
const DELAI_RENVOI = 30

const SECTIONS = [
  { id: 'securite', libelle: 'Mot de passe', description: 'Modifier votre mot de passe', icone: KeyRound },
  { id: 'appareils', libelle: 'Sessions & Appareils', description: 'Gérer les appareils connectés', icone: Laptop },
  { id: 'apparence', libelle: 'Apparence', description: 'Thème de l\'interface', icone: Palette },
]

const NIVEAUX_MDP = [
  { label: 'En attente…', couleur: 'bg-slate-300' },
  { label: 'Faible', couleur: 'bg-red-500' },
  { label: 'Moyen', couleur: 'bg-mangue-500' },
  { label: 'Bon', couleur: 'bg-blue-500' },
  { label: 'Excellent', couleur: 'bg-blue-700' },
]

/* ───────────────────────────── Page ───────────────────────────── */

export default function Parametres() {
  const { section } = useParams()
  const contexte = useOutletContext() || {}
  const { refEmplacement } = contexte

  const [refPrete, setRefPrete] = useState(false)
  useEffect(() => {
    if (refEmplacement?.current) {
      setRefPrete(true)
    }
  }, [refEmplacement])

  if (!SECTIONS.some((s) => s.id === section)) {
    return <Navigate to="/parametres/securite" replace />
  }

  const contenuHeader = (
    <div className="flex items-center gap-4">
      <h1 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
        Paramètres
      </h1>
    </div>
  )

  return (
    <>
      {refPrete && refEmplacement?.current && createPortal(contenuHeader, refEmplacement.current)}

      <div className="flex-1 overflow-y-auto px-4 py-6 pb-12 md:px-8 md:py-8">
        <div className="mx-auto max-w-[1400px] xl:max-w-[1600px]">
          <div className="flex flex-col gap-8 md:flex-row">

            {/* Menu Latéral Interne (allégé) */}
            <nav
              aria-label="Sections des paramètres"
              className="flex w-full shrink-0 flex-col gap-1 md:w-72"
            >
              {SECTIONS.map(({ id, libelle, description, icone: Icone }) => {
                const selectionne = section === id
                return (
                  <Link
                    key={id}
                    to={`/parametres/${id}`}
                    aria-current={selectionne ? 'page' : undefined}
                    className={`group flex items-start gap-4 rounded-xl p-4 transition-all duration-200 ${FOCUS} ${
                      selectionne
                        ? 'bg-action-50 dark:bg-action-500/10'
                        : 'hover:bg-slate-100 dark:hover:bg-white/5'
                    }`}
                  >
                    <span className={`flex size-10 shrink-0 items-center justify-center rounded-lg transition-colors ${
                      selectionne
                        ? 'bg-action-600 text-white'
                        : 'bg-slate-100 text-slate-500 group-hover:bg-slate-200 dark:bg-white/10 dark:text-white/60 dark:group-hover:bg-white/20'
                    }`}>
                      <Icone className="size-5" aria-hidden="true" />
                    </span>

                    <div className="min-w-0 flex-1 pt-0.5">
                      <p className={`text-sm font-semibold transition-colors ${
                        selectionne ? 'text-action-700 dark:text-action-400' : 'text-slate-900 dark:text-white'
                      }`}>
                        {libelle}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-white/50">
                        {description}
                      </p>
                    </div>

                    {selectionne && (
                      <ArrowRight className="mt-2.5 size-4 shrink-0 text-action-600 dark:text-action-500" aria-hidden="true" />
                    )}
                  </Link>
                )
              })}
            </nav>

            {/* Contenu Principal */}
            <div className="min-w-0 flex-1">
              {section === 'securite' && <SectionMotDePasse />}
              {section === 'appareils' && <AppareilsConnectes />}
              {section === 'apparence' && <SectionApparence />}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

/* ───────────────────────────── Appareils connectés ───────────────────────────── */

function ilYA(iso) {
  if (!iso) return ''
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (Number.isNaN(min)) return ''
  if (min < 2) return 'active maintenant'
  if (min < 60) return `il y a ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `il y a ${h} h`
  const j = Math.floor(h / 24)
  return `il y a ${j} jour${j > 1 ? 's' : ''}`
}

function appareilLocal() {
  const ua = navigator.userAgent
  const nav = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox'
    : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Navigateur'
  const sys = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows'
    : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : ''
  return { id: 'local', appareil: nav, systeme: sys, lieu: '', derniere_activite: new Date().toISOString(), actuelle: true }
}

function IconeAppareil({ systeme }) {
  const mobile = /Android|iOS/.test(systeme || '')
  const Icone = mobile ? Smartphone : Monitor
  return (
    <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-200 dark:text-slate-700">
      <Icone className="size-6" aria-hidden="true" />
    </span>
  )
}

function AppareilsConnectes() {
  const [sessions, setSessions] = useState(undefined)
  const [erreur, setErreur] = useState('')
  const [confirmation, setConfirmation] = useState(false)
  const [enCours, setEnCours] = useState(false)

  async function charger() {
    try {
      const r = await api.get('/api/profil/sessions')
      const liste = Array.isArray(r.data) ? r.data : r.data?.data ?? []
      setSessions(liste)
    } catch {
      setSessions(null)
    }
  }

  useEffect(() => {
    charger()
  }, [])

  async function fermer(id) {
    setErreur('')
    try {
      await api.delete(`/api/profil/sessions/${id}`)
      await charger()
    } catch (err) {
      setErreur(err.response?.data?.message || 'Déconnexion impossible.')
    }
  }

  async function fermerAutres() {
    setEnCours(true)
    setErreur('')
    try {
      await api.delete('/api/profil/sessions')
      setConfirmation(false)
      await charger()
    } catch (err) {
      setConfirmation(false)
      setErreur(err.response?.data?.message || 'Déconnexion impossible.')
    } finally {
      setEnCours(false)
    }
  }

  if (sessions === undefined) return null
  const disponible = Array.isArray(sessions)
  const liste = disponible ? sessions : [appareilLocal()]
  const autres = liste.filter((s) => !s.actuelle)

  return (
    <section className={CARTE} aria-label="Sessions et appareils connectés">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 px-8 py-5 dark:border-slate-300">
        <div>
          <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">Sessions & Appareils</h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-white/60">Gérez les appareils qui ont accès à votre compte.</p>
        </div>
        {autres.length > 0 && (
          <button
            type="button"
            onClick={() => setConfirmation(true)}
            className={`min-h-11 rounded-lg bg-action-600 px-5 text-[13px] font-semibold text-white transition hover:bg-action-700 ${FOCUS}`}
          >
            Déconnecter les autres
          </button>
        )}
      </header>

      {erreur && (
        <p className="px-8 pt-4 text-sm text-red-600 dark:text-red-400" role="alert">
          {erreur}
        </p>
      )}

      <ul className="divide-y divide-slate-100 dark:divide-slate-200">
        {liste.map((s) => {
          const maintenant = ilYA(s.derniere_activite) === 'active maintenant'
          return (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-4 px-8 py-5">
              <div className="flex min-w-0 items-center gap-4">
                <IconeAppareil systeme={s.systeme} />
                <div className="min-w-0">
                  <p className="text-base font-semibold text-slate-900 dark:text-white">
                    {[s.appareil, s.systeme].filter(Boolean).join(' · ') || 'Appareil inconnu'}
                  </p>
                  <p className="mt-0.5 flex items-center gap-2 text-[13px] text-slate-600 dark:text-white/50">
                    {maintenant && (
                      <span className="size-2 shrink-0 rounded-full bg-blue-500 dark:bg-blue-400" aria-hidden="true" />
                    )}
                    {[s.lieu, ilYA(s.derniere_activite)].filter(Boolean).join(' · ')}
                  </p>
                </div>
              </div>
              {s.actuelle ? (
                <span className="rounded-full bg-nav-900 px-4 py-1.5 text-xs font-semibold text-white dark:bg-slate-800">
                  Cet appareil
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => fermer(s.id)}
                  className={`min-h-11 rounded-lg border border-slate-200 bg-papier px-5 text-[13px] font-semibold text-red-700 transition hover:bg-red-50 dark:border-slate-300 dark:text-red-400 dark:hover:bg-red-500/15 ${FOCUS}`}
                >
                  Déconnecter
                </button>
              )}
            </li>
          )
        })}
      </ul>

      {disponible && autres.length === 0 && (
        <p className="border-t border-slate-100 px-8 py-4 text-[13px] text-slate-600 dark:border-slate-200">
          Aucune autre session active.
        </p>
      )}

      <ConfirmationModal
        ouvert={confirmation}
        onFermer={() => setConfirmation(false)}
        onConfirmer={fermerAutres}
        titre="Déconnecter les autres appareils ?"
        message="Toutes les autres sessions seront fermées. Vous devrez vous reconnecter sur ces appareils."
        texteConfirmer="Déconnecter"
        texteAnnuler="Annuler"
        variant="danger"
        enCours={enCours}
      />
    </section>
  )
}

/* ───────────────────────────── Section Sécurité : mot de passe ───────────────────────────── */

function SectionMotDePasse() {
  const [etape, setEtape] = useState('actuel')

  const [motDePasseActuel, setMotDePasseActuel] = useState('')
  const [nouveau, setNouveau] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [voir, setVoir] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [succes, setSucces] = useState('')
  const [erreur, setErreur] = useState('')

  const [codeOtp, setCodeOtp] = useState('')
  const [cleSaisie, setCleSaisie] = useState(0)
  const [secousse, setSecousse] = useState(false)
  const [attente, setAttente] = useState(0)
  const [info, setInfo] = useState('')
  const [otpErreur, setOtpErreur] = useState('')

  useEffect(() => {
    if (attente <= 0) return
    const minuteur = setTimeout(() => setAttente((s) => s - 1), 1000)
    return () => clearTimeout(minuteur)
  }, [attente])

  useEffect(() => {
    if (etape === 'otp' && codeOtp.length === LONGUEUR_CODE) verifierOtp()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codeOtp, etape])

  async function verifierActuel(e) {
    e.preventDefault()
    setErreur('')
    setEnvoi(true)
    try {
      await api.post('/api/parametres/mot-de-passe/verifier-actuel', {
        mot_de_passe_actuel: motDePasseActuel,
      })
      setEtape('nouveau')
    } catch (err) {
      setErreur(err.response?.data?.message || 'Mot de passe incorrect.')
    } finally {
      setEnvoi(false)
    }
  }

  async function demanderCode(e) {
    e.preventDefault()
    setErreur('')

    if (nouveau !== confirmation) {
      setErreur('Les deux mots de passe ne correspondent pas.')
      return
    }
    if (nouveau.length < 8) {
      setErreur('Le nouveau mot de passe doit contenir au moins 8 caractères.')
      return
    }

    setEnvoi(true)
    try {
      await api.post('/api/parametres/mot-de-passe/demander-otp', {
        mot_de_passe_actuel: motDePasseActuel,
        nouveau_mot_de_passe: nouveau,
        nouveau_mot_de_passe_confirmation: confirmation,
      })
      setCodeOtp('')
      setSecousse(false)
      setAttente(DELAI_RENVOI)
      setEtape('otp')
    } catch (err) {
      setErreur(err.response?.data?.message || 'Erreur lors de l\'envoi du code.')
    } finally {
      setEnvoi(false)
    }
  }

  async function verifierOtp() {
    if (codeOtp.length !== LONGUEUR_CODE || envoi) return
    setOtpErreur('')
    setInfo('')
    setEnvoi(true)
    try {
      const r = await api.post('/api/parametres/mot-de-passe/valider-otp', {
        code: codeOtp,
      })
      setSucces(r.data.message || 'Mot de passe modifié avec succès.')
      setEtape('actuel')
      setMotDePasseActuel('')
      setNouveau('')
      setConfirmation('')
      setCodeOtp('')
    } catch (err) {
      setOtpErreur(err.response?.data?.message || 'Code invalide ou expiré.')
      setCodeOtp('')
      setCleSaisie((k) => k + 1)
      setSecousse(true)
    } finally {
      setEnvoi(false)
    }
  }

  async function renvoyerCode() {
    setOtpErreur('')
    setInfo('')
    setEnvoi(true)
    try {
      await api.post('/api/parametres/mot-de-passe/demander-otp', {
        mot_de_passe_actuel: motDePasseActuel,
        nouveau_mot_de_passe: nouveau,
        nouveau_mot_de_passe_confirmation: confirmation,
      })
      setCodeOtp('')
      setCleSaisie((k) => k + 1)
      setSecousse(false)
      setAttente(DELAI_RENVOI)
      setInfo('Un nouveau code vient d\'être envoyé.')
    } catch (err) {
      setOtpErreur(err.response?.data?.message || 'Impossible de renvoyer le code.')
    } finally {
      setEnvoi(false)
    }
  }

  const exigences = [
    { label: '8 caractères minimum', valide: nouveau.length >= 8 },
    { label: 'Une lettre majuscule', valide: /[A-Z]/.test(nouveau) },
    { label: 'Une lettre minuscule', valide: /[a-z]/.test(nouveau) },
    { label: 'Un chiffre', valide: /[0-9]/.test(nouveau) },
  ]
  const nbValides = exigences.filter((e) => e.valide).length
  const niveau = NIVEAUX_MDP[nbValides]

  return (
    <section className={`${CARTE} max-w-3xl p-8 sm:p-10 relative overflow-hidden`}>
      {envoi && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-papier/60 backdrop-blur-sm dark:bg-papier/80">
          <Loader2 className="size-8 animate-spin text-action-600" />
        </div>
      )}

      <header className="mb-8 flex items-start gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-200 dark:text-slate-800">
          <KeyRound className="size-6" aria-hidden="true" />
        </span>
        <div>
          <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            {etape === 'actuel' && 'Sécurisez votre compte'}
            {etape === 'nouveau' && 'Nouveau mot de passe'}
            {etape === 'otp' && 'Vérification par email'}
          </h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-white/60">
            {etape === 'actuel' && 'Confirmez votre mot de passe actuel pour commencer.'}
            {etape === 'nouveau' && 'Choisissez un mot de passe fort et unique.'}
            {etape === 'otp' && `Saisissez le code envoyé à votre adresse email.`}
          </p>
        </div>
      </header>

      {etape === 'actuel' && (
        <form onSubmit={verifierActuel} className="space-y-6 motion-safe:animate-fade-in-up">
          <ChampMdp
            id="mot_de_passe_actuel"
            label="Mot de passe actuel"
            value={motDePasseActuel}
            onChange={setMotDePasseActuel}
            erreur={erreur}
            voir={voir}
            setVoir={setVoir}
            autoComplete="current-password"
          />
          <div className="flex justify-end pt-2">
            <Bouton type="submit" variante="primaire" disabled={envoi || !motDePasseActuel} className="px-6 py-3 font-semibold relative">
              {envoi ? <Loader2 className="size-5 animate-spin" /> : 'Vérifier'}
            </Bouton>
          </div>
        </form>
      )}

      {etape === 'nouveau' && (
        <form onSubmit={demanderCode} className="space-y-6 motion-safe:animate-fade-in-up">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <ChampMdp
              id="nouveau_mot_de_passe"
              label="Nouveau mot de passe"
              value={nouveau}
              onChange={setNouveau}
              voir={voir}
              setVoir={setVoir}
              placeholder="Min. 8 caractères"
              aide="Un mélange de lettres, chiffres et symboles."
            />
            <ChampMdp
              id="nouveau_mot_de_passe_confirmation"
              label="Confirmer le mot de passe"
              value={confirmation}
              onChange={setConfirmation}
              voir={voir}
              setVoir={setVoir}
              valide={confirmation.length > 0 && nouveau === confirmation && nouveau.length >= 8}
            />
          </div>

          {/* Critères du mot de passe intégrés */}
          <div className="rounded-xl border border-slate-200/60 bg-slate-50/50 p-4 dark:border-white/10 dark:bg-white/5">
            <div className="mb-3 flex items-center gap-2">
              <Shield className="size-4 text-slate-500" aria-hidden="true" />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-white/50">
                Solidité du mot de passe
              </span>
              <span className={`ml-auto text-xs font-semibold ${nbValides >= 4 ? 'text-action-600' : 'text-slate-500'}`}>
                {niveau.label}
              </span>
            </div>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {exigences.map((e) => (
                <li key={e.label} className="flex items-center gap-2 text-xs">
                  <span className={`flex size-4 shrink-0 items-center justify-center rounded-full transition-colors ${
                    e.valide ? 'bg-action-600 text-white' : 'bg-slate-200 text-slate-400 dark:bg-white/10 dark:text-white/40'
                  }`}>
                    <Check className="size-2.5" strokeWidth={4} aria-hidden="true" />
                  </span>
                  <span className={e.valide ? 'font-medium text-slate-800 dark:text-white' : 'text-slate-500 dark:text-white/50'}>
                    {e.label}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {erreur && (
            <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-500/30 dark:bg-red-500/15">
              <AlertTriangle className="mt-0.5 size-5 shrink-0 text-red-500" />
              <p className="text-sm text-red-700 dark:text-red-300">{erreur}</p>
            </div>
          )}

          <div className="flex justify-between border-t border-slate-200/70 pt-6 dark:border-slate-300">
            <Bouton type="button" variante="secondaire" onClick={() => setEtape('actuel')} className="px-6 py-3">
              Retour
            </Bouton>
            <Bouton type="submit" variante="primaire" disabled={envoi || !nouveau || !confirmation} className="px-6 py-3 font-semibold relative">
              {envoi ? <Loader2 className="size-5 animate-spin" /> : 'Continuer'}
            </Bouton>
          </div>
        </form>
      )}

      {etape === 'otp' && (
        <div className="space-y-6 motion-safe:animate-fade-in-up">
          <div className={secousse ? 'motion-safe:animate-shake' : ''} key={cleSaisie}>
            <SaisieCode
              valeur={codeOtp}
              onChange={(v) => { setCodeOtp(v); setSecousse(false); if(otpErreur) setOtpErreur('') }}
              disabled={envoi}
              erreur={!!otpErreur}
            />
          </div>

          {otpErreur && <Alerte type="erreur">{otpErreur}</Alerte>}
          {info && <Alerte type="info">{info}</Alerte>}

          <div className="flex flex-col items-center gap-4 text-sm">
            <p className="text-center text-slate-600 dark:text-white/60">
              Vous n'avez rien reçu ?{' '}
              {attente > 0 ? (
                <span className="tabular-nums text-slate-500">Renvoyer dans {Math.floor(attente / 60)}:{String(attente % 60).padStart(2, '0')}</span>
              ) : (
                <button
                  type="button" onClick={renvoyerCode} disabled={envoi}
                  className="rounded font-semibold text-action-600 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-600/40"
                >
                  Renvoyer le code
                </button>
              )}
            </p>
            <button
              type="button" onClick={() => setEtape('nouveau')}
              className="flex min-h-11 items-center gap-1.5 rounded px-2 text-slate-600 transition hover:text-slate-900 dark:text-white/60 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-600/40"
            >
              <ArrowLeft className="size-4" /> Modifier le mot de passe
            </button>
          </div>
        </div>
      )}

      {succes && (
        <div className="mt-6 flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-400/30 dark:bg-blue-500/15" role="status">
          <Check className="mt-0.5 size-5 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <p className="text-sm text-blue-800 dark:text-blue-300">{succes}</p>
        </div>
      )}
    </section>
  )
}

/* ───────────────────────────── Composants utilitaires ───────────────────────────── */

function Alerte({ type = 'erreur', children }) {
  const erreur = type === 'erreur'
  const Icone = erreur ? AlertTriangle : Check
  return (
    <div
      role={erreur ? 'alert' : 'status'}
      className={`flex items-start gap-2.5 rounded-2xl border p-3.5 text-sm ${
        erreur
          ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-400/30 dark:bg-red-400/10 dark:text-red-200'
          : 'border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-400/30 dark:bg-blue-400/10 dark:text-blue-200'
      }`}
    >
      <Icone className="mt-0.5 size-4 shrink-0" />
      <p className="font-medium">{children}</p>
    </div>
  )
}

function SaisieCode({ valeur, onChange, disabled, erreur }) {
  const refs = useRef([])
  const aller = (i) => refs.current[Math.max(0, Math.min(i, LONGUEUR_CODE - 1))]?.focus()

  function surSaisie(i, e) {
    const chiffres = e.target.value.replace(/\D/g, '')
    if (!chiffres) return
    onChange((valeur.slice(0, i) + chiffres + valeur.slice(i + 1)).slice(0, LONGUEUR_CODE))
    aller(i + chiffres.length)
  }

  function surTouche(i, e) {
    if (e.key === 'Backspace') {
      e.preventDefault()
      if (valeur[i]) onChange(valeur.slice(0, i) + valeur.slice(i + 1))
      else if (i > 0) { onChange(valeur.slice(0, i - 1) + valeur.slice(i)); aller(i - 1) }
    } else if (e.key === 'ArrowLeft') aller(i - 1)
    else if (e.key === 'ArrowRight') aller(i + 1)
  }

  function surColler(e) {
    e.preventDefault()
    const chiffres = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, LONGUEUR_CODE)
    onChange(chiffres); aller(chiffres.length)
  }

  return (
    <div className="flex justify-center gap-1.5 sm:gap-3">
      {Array.from({ length: LONGUEUR_CODE }, (_, i) => (
        <input
          key={i} ref={(el) => (refs.current[i] = el)}
          type="text" inputMode="numeric" autoComplete={i === 0 ? 'one-time-code' : 'off'}
          aria-label={`Chiffre ${i + 1} sur ${LONGUEUR_CODE}`}
          autoFocus={i === 0} disabled={disabled} value={valeur[i] ?? ''}
          onChange={(e) => surSaisie(i, e)} onKeyDown={(e) => surTouche(i, e)} onPaste={surColler}
          onFocus={(e) => e.target.select()}
          className={`size-11 rounded-2xl border-2 text-center font-mono text-lg font-semibold text-slate-900 outline-none transition focus:bg-papier focus:ring-4 disabled:opacity-60 sm:size-14 sm:text-xl dark:text-white ${
            erreur
              ? 'border-red-300 bg-red-50/40 focus:border-red-400 focus:ring-red-500/10 dark:border-red-400/50 dark:bg-red-400/10'
              : 'border-slate-200 bg-slate-50 focus:border-action-600 focus:ring-action-600/15 dark:border-slate-300 dark:bg-white/5'
          }`}
        />
      ))}
    </div>
  )
}

/* ───────────────────────────── Section Apparence ───────────────────────────── */

const THEMES_DISPONIBLES = [
  {
    id: 'light',
    nom: 'Clair',
    description: 'Interface lumineuse et nette',
    icone: Sun,
  },
  {
    id: 'dark',
    nom: 'Sombre',
    description: 'Interface sombre, reposante pour les yeux',
    icone: Moon,
  },
  {
    id: 'system',
    nom: 'Système',
    description: 'Suit les paramètres de votre appareil',
    icone: Monitor,
  },
]

function SectionApparence() {
  const { theme, themeEffectif, setTheme } = useTheme()

  return (
    <div className={`${CARTE} max-w-3xl p-8`}>
      <header className="mb-8">
        <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">Apparence</h3>
        <p className="mt-1 text-sm text-slate-600 dark:text-white/60">
          Choisissez l'ambiance de l'interface. Le changement est appliqué immédiatement.
        </p>
      </header>

      <fieldset className="space-y-3">
        <legend className="sr-only">Choisir un thème</legend>

        {THEMES_DISPONIBLES.map((t) => {
          const Icone = t.icone
          const selectionne = theme === t.id

          return (
            <label
              key={t.id}
              className={`flex cursor-pointer items-center gap-4 rounded-xl border p-4 transition-all duration-200 ${FOCUS} ${
                selectionne
                  ? 'border-action-600 bg-action-50/50 dark:border-action-500 dark:bg-action-500/10'
                  : 'border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5'
              }`}
            >
              <input
                type="radio"
                name="theme"
                value={t.id}
                checked={selectionne}
                onChange={() => setTheme(t.id)}
                className="size-4 shrink-0 accent-action-600"
              />

              <span className={`flex size-10 shrink-0 items-center justify-center rounded-lg transition-colors ${
                selectionne ? 'bg-action-600 text-white' : 'bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-white/60'
              }`}>
                <Icone className="size-5" aria-hidden="true" />
              </span>

              <div className="flex-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {t.nom}
                  {t.id === 'system' && selectionne && (
                    <span className="ml-2 rounded bg-action-100 px-1.5 py-0.5 text-[10px] uppercase text-action-700 dark:bg-action-500/20 dark:text-action-300">
                      {themeEffectif === 'dark' ? 'Mode sombre' : 'Mode clair'}
                    </span>
                  )}
                </p>
                <p className="text-xs text-slate-500 dark:text-white/50">{t.description}</p>
              </div>

              {selectionne && (
                <Check className="size-5 shrink-0 text-action-600 dark:text-action-500" strokeWidth={3} aria-hidden="true" />
              )}
            </label>
          )
        })}
      </fieldset>
    </div>
  )
}
