import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, Info, Loader2, Users } from 'lucide-react'
import api from '../api'
import { useAuth } from '../AuthContext'
import { useMessagerie } from '../MessagerieContext'
import { messageErreur } from '../utils'
import SelecteurDestinataires from '../components/SelecteurDestinataires'

const LONGUEUR_TITRE = 150
const MIN_PARTICIPANTS = 2 // sans vous : un groupe compte au moins trois personnes

export default function NouveauGroupe() {
  const navigate = useNavigate()
  const { state } = useLocation()
  const { utilisateur } = useAuth()
  const { conversations, recharger } = useMessagerie()

  // Les destinataires peuvent arriver déjà choisis depuis « Nouvelle discussion »
  const [choisis, setChoisis] = useState(() => state?.choisis ?? [])
  const [titre, setTitre] = useState('')
  const [services, setServices] = useState([])
  const [ajoutService, setAjoutService] = useState({ chargement: false, notice: '' })
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')
  const champTitre = useRef(null)

  const nb = choisis.length
  const titreNettoye = titre.trim()
  const pret = titreNettoye !== '' && nb >= MIN_PARTICIPANTS

  const manque =
    titreNettoye === '' && nb < MIN_PARTICIPANTS
      ? 'Donnez un nom au groupe et ajoutez au moins deux personnes'
      : titreNettoye === ''
        ? 'Donnez un nom au groupe'
        : nb < MIN_PARTICIPANTS
          ? nb === 0
            ? 'Ajoutez au moins deux personnes'
            : 'Ajoutez encore une personne : un groupe compte au moins trois personnes, vous compris'
          : ''

  // Groupe déjà existant avec exactement les mêmes personnes
  const existant = useMemo(() => {
    if (nb < MIN_PARTICIPANTS) return null
    const ids = new Set([utilisateur.matricule, ...choisis.map((p) => p.matricule)])
    return (
      conversations.find(
        (c) =>
          c.type === 'GROUPE' &&
          c.participants?.length === ids.size &&
          c.participants.every((p) => ids.has(p.matricule)),
      ) ?? null
    )
  }, [conversations, choisis, nb, utilisateur.matricule])

  useEffect(() => {
    champTitre.current?.focus({ preventScroll: true })
  }, [])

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

  useEffect(() => {
    if (!ajoutService.notice) return
    const t = setTimeout(() => setAjoutService((a) => ({ ...a, notice: '' })), 4000)
    return () => clearTimeout(t)
  }, [ajoutService.notice])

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

  async function creer(e) {
    e?.preventDefault?.()
    if (!pret || envoi) return

    setEnvoi(true)
    setErreur('')
    try {
      const { data } = await api.post('/api/conversations/creer', {
        participants: choisis.map((p) => p.matricule),
        creer_groupe: true,
        titre: titreNettoye,
      })
      try {
        await recharger()
      } catch {
        /* la liste se mettra à jour au prochain cycle */
      }
      navigate(`/conversations/${data.conversation.reference_conversation}`)
    } catch (err) {
      setErreur(messageErreur(err))
      setEnvoi(false)
    }
  }

  return (
    <div className="flex h-full flex-col bg-slate-50">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-papier/95 backdrop-blur dark:border-slate-300">
        <div className="mx-auto max-w-2xl px-6 py-5 md:px-8">
          <Link
            to="/canaux"
            className="mb-3 inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-slate-500 transition hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-action-600"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Groupes et canaux
          </Link>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            <Users className="size-6 text-action-600" aria-hidden="true" />
            Nouveau groupe
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Un fil commun pour des personnes choisies : chacun voit les échanges et répond au même endroit.
          </p>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto">
        <form onSubmit={creer} className="mx-auto max-w-2xl space-y-6 px-6 py-8 md:px-8">

          {/* Nom */}
          <div>
            <div className="mb-2 flex items-baseline justify-between">
              <label htmlFor="nom-groupe" className="text-sm font-semibold text-slate-700">
                Nom du groupe
              </label>
              {titre.length > LONGUEUR_TITRE * 0.8 && (
                <span className="text-xs text-slate-500">
                  {titre.length}/{LONGUEUR_TITRE}
                </span>
              )}
            </div>
            <input
              ref={champTitre}
              id="nom-groupe"
              type="text"
              value={titre}
              onChange={(e) => setTitre(e.target.value)}
              maxLength={LONGUEUR_TITRE}
              autoComplete="off"
              disabled={envoi}
              aria-describedby="aide-nom-groupe"
              placeholder="Ex. : Projet de migration, Équipe Marketing…"
              className="w-full rounded-xl border border-slate-300 bg-papier px-4 py-3 text-base text-slate-900 placeholder-slate-400 shadow-sm transition focus:border-action-500 focus:outline-none focus:ring-4 focus:ring-action-500/15 disabled:opacity-60"
            />
            <p id="aide-nom-groupe" className="mt-2 text-xs text-slate-500">
              Ce nom sera visible par tous les participants.
            </p>
          </div>

          {/* Membres */}
          <div>
            <p id="libelle-membres" className="mb-2 text-sm font-semibold text-slate-700">
              Membres
            </p>
            <div role="group" aria-labelledby="libelle-membres">
              <SelecteurDestinataires choisis={choisis} onChange={setChoisis} />
            </div>

            {services.length > 0 && (
              <div className="mt-3">
                <label htmlFor="ajout-service" className="sr-only">
                  Ajouter tout un service
                </label>
                <select
                  id="ajout-service"
                  value=""
                  onChange={(e) => ajouterService(e.target.value)}
                  disabled={ajoutService.chargement || envoi}
                  className="h-9 rounded-full border border-slate-300 bg-papier pl-3.5 pr-8 text-sm font-medium text-slate-700 transition hover:border-slate-400 focus:border-action-500 focus:outline-none focus:ring-4 focus:ring-action-500/15 disabled:opacity-60"
                >
                  <option value="">
                    {ajoutService.chargement ? 'Ajout en cours…' : 'Ajouter un service entier…'}
                  </option>
                  {services.map((s) => (
                    <option key={s.code_service} value={s.code_service}>
                      {s.nom_service} ({s.nb_utilisateurs})
                    </option>
                  ))}
                </select>
                {ajoutService.notice && (
                  <p className="mt-2 text-xs text-slate-600" role="status">
                    {ajoutService.notice}
                  </p>
                )}
              </div>
            )}
          </div>

          {existant && (
            <div
              role="status"
              className="flex items-center gap-3 rounded-2xl bg-papier px-4 py-3 text-sm text-slate-700 shadow-sm ring-1 ring-slate-200"
            >
              <Info className="size-4 shrink-0 text-action-600" aria-hidden="true" />
              <p className="min-w-0 flex-1">
                Un groupe réunit déjà ces personnes : « {existant.titre} ».
              </p>
              <Link
                to={`/conversations/${existant.reference_conversation}`}
                className="shrink-0 rounded-full bg-action-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-action-700"
              >
                Ouvrir
              </Link>
            </div>
          )}

          {/* Validation */}
          <div className="flex flex-col items-center gap-3 pt-2">
            {erreur && (
              <p className="text-center text-sm text-red-600" role="alert">
                {erreur}
              </p>
            )}
            <p className="text-center text-sm text-slate-600" aria-live="polite">
              {manque || `Groupe de ${nb + 1} personnes, vous inclus`}
            </p>
            <button
              type="submit"
              disabled={!pret || envoi}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-action-600 px-10 py-3.5 text-base font-semibold text-white shadow-lg shadow-action-600/25 transition hover:bg-action-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-600 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {envoi ? (
                <>
                  <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  Création…
                </>
              ) : (
                <>
                  <Users className="size-5" aria-hidden="true" />
                  Créer le groupe
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
