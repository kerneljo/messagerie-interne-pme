import { useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import {
  ArrowLeft, Mail, Briefcase, Building2,
  AlertTriangle, Copy, Check, Clock, MessageSquare,
  Users, Hash, ChevronRight, CircleDot,
} from 'lucide-react'
import api from '../api'
import { useAuth } from '../AuthContext'
import { Chargement } from '../components/ui'
import { useEnLigne } from '../hooks/useEnLigne'

export default function ProfilUtilisateur() {
  const { matricule } = useParams()
  const navigate = useNavigate()
  const { utilisateur: moi } = useAuth()
  const [profil, setProfil] = useState(null)
  const [communes, setCommunes] = useState([])
  const [chargement, setChargement] = useState(true)
  const [erreur, setErreur] = useState('')
  const [copie, setCopie] = useState(false)
  const [ouvertureEnCours, setOuvertureEnCours] = useState(false)
  const enLigne = useEnLigne(matricule)

  useEffect(() => {
    if (moi?.matricule && String(moi.matricule) === String(matricule)) {
      navigate('/profil', { replace: true })
    }
  }, [moi, matricule, navigate])

  useEffect(() => {
    setChargement(true)
    setErreur('')
    api.get(`/api/utilisateurs/${matricule}/profil`)
      .then((r) => setProfil(r.data))
      .catch((err) => {
        setErreur(err.response?.data?.message || 'Impossible de charger ce profil.')
        setProfil(null)
      })
      .finally(() => setChargement(false))
  }, [matricule])

  useEffect(() => {
    setCommunes([])
    api.get(`/api/utilisateurs/${matricule}/conversations-communes`)
      .then((r) => setCommunes(Array.isArray(r.data) ? r.data : []))
      .catch(() => setCommunes([]))
  }, [matricule])

  function copierEmail() {
    if (!profil?.email) return
    navigator.clipboard.writeText(profil.email)
    setCopie(true)
    setTimeout(() => setCopie(false), 1500)
  }

  async function ouvrirDansMessenger() {
    setOuvertureEnCours(true)
    try {
      const r = await api.post(`/api/conversations/ouvrir/${profil.matricule}`)
      navigate(`/conversations/${r.data.reference_conversation}`)
    } catch (err) {
      alert(err.response?.data?.message || 'Impossible d’ouvrir la conversation.')
    } finally {
      setOuvertureEnCours(false)
    }
  }

  if (chargement) return <Chargement />

  if (erreur || !profil) {
    return (
      <div className="w-full p-6">
        <BoutonRetour onClick={() => navigate(-1)} />
        <div className="mt-6 flex flex-col items-center rounded-2xl border border-red-200 bg-red-50 p-8 text-center dark:border-red-500/30 dark:bg-red-500/15">
          <AlertTriangle className="mb-3 size-10 text-red-500 dark:text-red-400" />
          <h2 className="text-lg font-semibold text-red-900 dark:text-red-200">Profil introuvable</h2>
          <p className="mt-1 text-sm text-red-700 dark:text-red-300">{erreur}</p>
        </div>
      </div>
    )
  }

  const informations = [
    {
      icone: CircleDot,
      label: 'Statut',
      valeur: enLigne ? 'En ligne' : 'Hors ligne',
      accent: enLigne,
    },
    profil.poste?.libelle && { icone: Briefcase, label: 'Poste', valeur: profil.poste.libelle },
    profil.service?.nom_service && { icone: Building2, label: 'Service', valeur: profil.service.nom_service },
    !enLigne && profil.derniere_connexion && {
      icone: Clock,
      label: 'Dernière connexion',
      valeur: formaterDateRelative(profil.derniere_connexion),
    },
  ].filter(Boolean)

  return (
    <div className="min-h-full bg-slate-50 dark:bg-slate-50">
      <div className="mx-auto w-full max-w-[1600px] px-6 py-6">

        {/* Barre supérieure */}
        <div className="mb-4 flex items-center justify-between">
          <BoutonRetour onClick={() => navigate(-1)} />
          <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">
            Profil collaborateur
          </span>
        </div>

        {/* En-tête : identité + actions */}
        <div className="rounded-2xl border border-slate-200 bg-papier p-5">
          <div className="flex flex-col items-start gap-5 lg:flex-row lg:items-center">

            {/* Avatar + pastille de présence */}
            <div className="relative shrink-0">
              {profil.photo_url ? (
                <img
                  src={profil.photo_url}
                  alt={`${profil.prenom} ${profil.nom}`}
                  className="size-20 rounded-2xl object-cover ring-1 ring-slate-200"
                />
              ) : (
                <div className="flex size-20 items-center justify-center rounded-2xl bg-slate-100 ring-1 ring-slate-200">
                  <span className="text-2xl font-semibold text-slate-600">
                    {profil.prenom?.[0]}{profil.nom?.[0]}
                  </span>
                </div>
              )}
              <span
                title={enLigne ? 'En ligne' : 'Hors ligne'}
                className={`absolute -bottom-0.5 -right-0.5 size-4 rounded-full ring-2 ring-papier ${
                  enLigne ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
            </div>

            {/* Nom + e-mail */}
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                {profil.prenom} {profil.nom}
              </h1>

              <div className="mt-1 flex items-center gap-2 text-slate-500">
                <Mail className="size-3.5 shrink-0" />
                <span className="truncate text-sm">{profil.email}</span>
                <button
                  onClick={copierEmail}
                  className="rounded p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  aria-label="Copier l'e-mail"
                  title="Copier l'e-mail"
                >
                  {copie ? <Check className="size-3 text-blue-600" /> : <Copy className="size-3" />}
                </button>
              </div>
            </div>

            {/* Actions */}
            <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:flex-row">
              <button
                onClick={ouvrirDansMessenger}
                disabled={ouvertureEnCours}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-action-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-action-700 disabled:opacity-60"
              >
                <MessageSquare className="size-4" />
                {ouvertureEnCours ? 'Ouverture…' : 'Envoyer un message'}
              </button>
              <a
                href={`mailto:${profil.email}`}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-papier px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-300 dark:hover:bg-slate-100"
              >
                <Mail className="size-4" />
                E-mail
              </a>
            </div>
          </div>
        </div>

        {/* Informations */}
        <div className="mt-5 rounded-2xl border border-slate-200 bg-papier p-6">
          <h3 className="mb-4 text-base font-bold text-slate-900">Informations</h3>
          <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2 xl:grid-cols-4">
            {informations.map((info) => (
              <LigneInfo key={info.label} {...info} />
            ))}
          </div>
        </div>

        {/* Groupes et canaux en commun */}
        <div className="mt-5 rounded-2xl border border-slate-200 bg-papier p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Groupes et canaux en commun</h3>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-200 dark:text-slate-700">
              {communes.length}
            </span>
          </div>

          {communes.length === 0 ? (
            <p className="py-2 text-sm text-slate-500">
              Aucun groupe ni canal en commun avec {profil.prenom}.
            </p>
          ) : (
            <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
              {communes.map((c) => (
                <li key={c.reference_conversation}>
                  <Link
                    to={`/conversations/${c.reference_conversation}`}
                    className="group flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2.5 transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-300 dark:hover:bg-slate-100"
                  >
                    <IconeConversation conversation={c} />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">
                      {c.nom}
                    </span>
                    {estAdmin(c.role) && (
                      <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                        Admin
                      </span>
                    )}
                    <ChevronRight className="size-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}

/* ============================================================
   Bouton Retour
   ============================================================ */
function BoutonRetour({ onClick }) {
  return (
    <button
      onClick={onClick}
      className="group inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-papier px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-300 dark:hover:bg-slate-100"
    >
      <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-0.5" />
      Retour
    </button>
  )
}

/* ============================================================
   Ligne d'information
   ============================================================ */
function LigneInfo({ icone: Icone, label, valeur, accent }) {
  return (
    <div className="flex items-center gap-3 py-2.5">
      <span
        className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${
          accent
            ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400'
            : 'bg-slate-100 text-slate-600 dark:bg-slate-200 dark:text-slate-700'
        }`}
      >
        <Icone className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
        <p className="truncate text-sm font-semibold text-slate-900">{valeur}</p>
      </div>
    </div>
  )
}

/* ============================================================
   Icône d'une conversation : emoji pour un canal, icône sinon
   ============================================================ */
function IconeConversation({ conversation }) {
  const emoji = conversation.type === 'CANAL' ? conversation.emoji_canal : null
  const Icone = conversation.type === 'GROUPE' ? Users : Hash

  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-200 dark:text-slate-700">
      {emoji && emoji !== '#' ? (
        <span className="text-base leading-none">{emoji}</span>
      ) : (
        <Icone className="size-4" />
      )}
    </span>
  )
}

/* ============================================================
   Utilitaires
   ============================================================ */
// Tout rôle différent de « MEMBRE » est considéré comme administrateur
function estAdmin(role) {
  return !!role && String(role).toUpperCase() !== 'MEMBRE'
}

function formaterDateRelative(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (isNaN(d)) return '—'
  const maintenant = new Date()
  const diff = maintenant - d
  const minutes = Math.floor(diff / 60000)
  const heures = Math.floor(diff / 3600000)
  const jours = Math.floor(diff / 86400000)

  if (minutes < 1) return 'à l’instant'
  if (minutes < 60) return `il y a ${minutes} min`
  if (heures < 24) return `il y a ${heures} h`
  if (jours < 7) return `il y a ${jours} j`
  if (jours < 30) return `il y a ${Math.floor(jours / 7)} sem.`
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
}
