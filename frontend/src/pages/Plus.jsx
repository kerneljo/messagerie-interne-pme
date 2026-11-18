import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, ChevronRight, LogOut, Shield, Contact, ShieldCheck, Moon, Sun } from 'lucide-react'
import api from '../api'
import { Avatar } from '../components/ui'
import ConfirmationModal from '../components/ConfirmationModal'
import { useAuth } from '../AuthContext'
import { useTheme } from '../ThemeContext'

const FOCUS =
  'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-action-600'
const CARTE = 'overflow-hidden rounded-2xl border border-slate-200 bg-papier shadow-sm dark:border-slate-300'
const LIGNE =
  `flex min-h-14 w-full items-center gap-3 px-4 text-left text-[15px] font-medium text-slate-900 transition-colors hover:bg-slate-50 active:bg-slate-100 ${FOCUS}`
const TUILE =
  'flex size-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-200'

/* ───────────────────── Toggle Switch style Android ───────────────────── */

function ToggleSwitch({ actif, onBasculer, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={actif}
      aria-label={label}
      onClick={onBasculer}
      className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-300 ease-in-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-600 ${
        actif ? 'bg-action-600' : 'bg-slate-300 dark:bg-slate-500'
      }`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none inline-block size-5 transform rounded-full bg-white shadow-sm ring-0 transition-transform duration-300 ease-in-out ${
          actif ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  )
}

/* ───────────────────────────── Page ───────────────────────────── */

export default function Plus() {
  const { utilisateur, deconnexion } = useAuth()
  const { theme, setTheme } = useTheme()

  const [photoUrl, setPhotoUrl] = useState(null)
  const [confirmationOuverte, setConfirmationOuverte] = useState(false)
  const [deconnexionEnCours, setDeconnexionEnCours] = useState(false)

  const estAdmin = utilisateur?.role?.libelle === 'Administrateur'
  const estSombre = theme === 'dark'

  /* Récupère toujours l'URL absolue depuis /api/profil */
  useEffect(() => {
    let annule = false

    api.get('/api/profil')
      .then(({ data }) => {
        if (!annule) setPhotoUrl(data.photo_url ?? null)
      })
      .catch(() => {
        if (!annule) setPhotoUrl(utilisateur?.photo_url ?? null)
      })

    return () => { annule = true }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  function basculerTheme() {
    setTheme(estSombre ? 'clair' : 'dark')
  }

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
    <div className="mx-auto max-w-lg pb-6">
      <div className="flex flex-col gap-4 px-3 pt-4">
        {/* Mon profil */}
        {utilisateur && (
          <Link
            to="/profil"
            className={`flex items-center gap-3 ${CARTE} p-4 transition hover:bg-slate-50 active:bg-slate-100 ${FOCUS}`}
          >
            <Avatar
              prenom={utilisateur.prenom}
              nom={utilisateur.nom}
              taille="lg"
              photoUrl={photoUrl}
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-base font-bold text-slate-900">
                {utilisateur.prenom} {utilisateur.nom}
              </span>
              <span className="block truncate text-sm text-slate-500">Voir mon profil</span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-slate-400" aria-hidden="true" />
          </Link>
        )}

        {/* Menus */}
        <nav aria-label="Menus" className={CARTE}>
          <ul className="divide-y divide-slate-100 dark:divide-slate-200">
            <li>
              <Link to="/profil?onglet=securite" className={LIGNE}>
                <span className={TUILE}><Shield className="size-5" aria-hidden="true" /></span>
                <span className="flex-1">Sécurité</span>
                <ChevronRight className="size-4 text-slate-400" aria-hidden="true" />
              </Link>
            </li>
            <li>
              <Link to="/notifications" className={LIGNE}>
                <span className={TUILE}><Bell className="size-5" aria-hidden="true" /></span>
                <span className="flex-1">Notifications</span>
                <ChevronRight className="size-4 text-slate-400" aria-hidden="true" />
              </Link>
            </li>
            <li>
              <Link to="/annuaire" className={LIGNE}>
                <span className={TUILE}><Contact className="size-5" aria-hidden="true" /></span>
                <span className="flex-1">Annuaire</span>
                <ChevronRight className="size-4 text-slate-400" aria-hidden="true" />
              </Link>
            </li>
            {estAdmin && (
              <li>
                <Link to="/admin" className={LIGNE}>
                  <span className={TUILE}><ShieldCheck className="size-5" aria-hidden="true" /></span>
                  <span className="flex-1">Administration</span>
                  <ChevronRight className="size-4 text-slate-400" aria-hidden="true" />
                </Link>
              </li>
            )}
          </ul>
        </nav>

        {/* Mode sombre / clair avec toggle Android */}
        <div className={CARTE}>
          <div className="flex min-h-14 w-full items-center gap-3 px-4">
            <span className={`${TUILE} ${estSombre ? 'bg-indigo-100 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-400' : ''}`}>
              {estSombre ? <Moon className="size-5" aria-hidden="true" /> : <Sun className="size-5" aria-hidden="true" />}
            </span>
            <span className="flex-1 text-[15px] font-medium text-slate-900">
              Mode sombre
            </span>
            <ToggleSwitch
              actif={estSombre}
              onBasculer={basculerTheme}
              label={estSombre ? 'Désactiver le mode sombre' : 'Activer le mode sombre'}
            />
          </div>
        </div>

        {/* Se déconnecter */}
        <div className={CARTE}>
          <button
            type="button"
            onClick={() => setConfirmationOuverte(true)}
            className={`${LIGNE} text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/15`}
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400">
              <LogOut className="size-5" aria-hidden="true" />
            </span>
            <span className="flex-1">Se déconnecter</span>
          </button>
        </div>
      </div>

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
    </div>
  )
}