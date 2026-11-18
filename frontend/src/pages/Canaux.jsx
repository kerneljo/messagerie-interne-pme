import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion, useAnimationControls } from 'framer-motion'
import {
  ArrowRight, Hash, Loader2, Search, Sparkles, Star, Users, X,
} from 'lucide-react'
import api from '../api'
import { useAuth } from '../AuthContext'
import { useMessagerie } from '../MessagerieContext'
import useFavoris from '../hooks/useFavoris'
import { Avatar } from '../components/ui'

const ONGLETS = [
  { id: 'mes', libelle: 'Mes espaces' },
  { id: 'decouvrir', libelle: 'Découvrir' },
]

const FILTRES = [
  { id: 'tous', libelle: 'Tous' },
  { id: 'groupes', libelle: 'Groupes' },
  { id: 'canaux', libelle: 'Canaux' },
]

const LIEN_NOUVEAU_GROUPE = '/canaux/nouveau-groupe'
const LIEN_NOUVEAU_CANAL = '/canaux/nouveau'
const NB_APERCU_DECOUVERTE = 3

const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-600'

function normaliser(s) {
  return (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

export default function Canaux() {
  const navigate = useNavigate()
  const { utilisateur } = useAuth()
  const { conversations, recharger } = useMessagerie()
  const { favoris, estFavori, basculer } = useFavoris(utilisateur?.matricule)

  const [canaux, setCanaux] = useState([])
  const [onglet, setOnglet] = useState('mes')
  const [filtre, setFiltre] = useState('tous')

  const [rechercheOuverte, setRechercheOuverte] = useState(false)
  const [recherche, setRecherche] = useState('')
  const [rechercheApi, setRechercheApi] = useState('')
  const champRechercheRef = useRef(null)

  const [chargement, setChargement] = useState(true)
  const [erreur, setErreur] = useState('')
  const [enCours, setEnCours] = useState(null)

  // Refs et mesures pour le carrousel et le soulignement
  const conteneurRef = useRef(null)
  const ongletRefs = useRef([])
  const [largeurConteneur, setLargeurConteneur] = useState(0)
  const [positionsOnglets, setPositionsOnglets] = useState([])

  // ✅ Contrôle manuel de l'animation du carrousel (évite les conflits avec animate)
  const xControls = useAnimationControls()

  const indexOnglet = ONGLETS.findIndex((o) => o.id === onglet)

  // Mesure la largeur du conteneur et la position de chaque onglet
  useLayoutEffect(() => {
    if (!conteneurRef.current) return

    function mesurer() {
      const largeur = conteneurRef.current?.offsetWidth ?? 0
      setLargeurConteneur(largeur)
      setPositionsOnglets(
        ongletRefs.current.map((el) => ({
          left: el?.offsetLeft ?? 0,
          width: el?.offsetWidth ?? 0,
        }))
      )
    }

    mesurer()
    window.addEventListener('resize', mesurer)
    return () => window.removeEventListener('resize', mesurer)
  }, [])

  // ✅ Synchronise la position du carrousel quand l'onglet ou la largeur change
  useEffect(() => {
    if (largeurConteneur === 0) return
    xControls.start({
      x: -indexOnglet * largeurConteneur,
      transition: { type: 'spring', stiffness: 400, damping: 40, mass: 0.7 },
    })
  }, [indexOnglet, largeurConteneur, xControls])

  function changerOnglet(nouvelOnglet) {
    setOnglet(nouvelOnglet)
  }

  useEffect(() => {
    if (rechercheOuverte) champRechercheRef.current?.focus()
  }, [rechercheOuverte])

  useEffect(() => {
    function surTouche(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setRechercheOuverte(true)
      }
      if (e.key === 'Escape' && rechercheOuverte) {
        setRechercheOuverte(false)
        setRecherche('')
      }
    }
    document.addEventListener('keydown', surTouche)
    return () => document.removeEventListener('keydown', surTouche)
  }, [rechercheOuverte])

  useEffect(() => {
    const t = setTimeout(() => setRechercheApi(recherche), 250)
    return () => clearTimeout(t)
  }, [recherche])

  useEffect(() => {
    let annule = false
    setChargement(true)
    setErreur('')
    api.get('/api/canaux', { params: { q: rechercheApi || undefined } })
      .then(({ data }) => {
        if (annule) return
        setCanaux(Array.isArray(data) ? data : (data.canaux ?? []))
      })
      .catch((err) => {
        if (annule) return
        setErreur(
          err.response?.status === 401
            ? 'Session expirée. Reconnectez-vous.'
            : err.response?.data?.message || 'Impossible de charger les canaux.'
        )
      })
      .finally(() => {
        if (!annule) setChargement(false)
      })
    return () => { annule = true }
  }, [rechercheApi])

  async function rejoindre(espace) {
    if (enCours) return
    setEnCours(espace.ref)
    setErreur('')
    try {
      await api.post(`/api/canaux/${espace.ref}/rejoindre`)
      await recharger()
      navigate(`/conversations/${espace.ref}`)
    } catch (err) {
      setErreur(err.response?.data?.message || 'Impossible de rejoindre ce canal.')
      setEnCours(null)
    }
  }

  const { groupes, mesCanaux, aDecouvrir } = useMemo(() => {
    const q = normaliser(recherche.trim())
    const groupes = (conversations ?? [])
      .filter((c) => c.type === 'GROUPE')
      .map((c) => ({
        type: 'GROUPE',
        ref: c.reference_conversation,
        nom: c.titre,
        description: (c.participants ?? []).map((p) => p.prenom).join(', '),
        nb: c.participants?.length ?? 0,
        membre: true,
        photo_url: c.photo_url,
      }))
      .filter((g) => !q || normaliser(`${g.nom} ${g.description}`).includes(q))
    const tousCanaux = canaux.map((c) => ({
      type: 'CANAL',
      ref: c.reference_conversation,
      nom: c.identifiant_canal,
      description: c.description_canal,
      nb: c.nb_membres,
      membre: Boolean(c.je_suis_membre),
      emoji: c.emoji_canal,
    }))
    return {
      groupes,
      mesCanaux: tousCanaux.filter((c) => c.membre),
      aDecouvrir: tousCanaux.filter((c) => !c.membre),
    }
  }, [conversations, canaux, recherche])

  const { favorisListe, groupesSection, canauxSection } = useMemo(() => {
    const base = filtre === 'groupes' ? groupes : filtre === 'canaux' ? mesCanaux : [...groupes, ...mesCanaux]
    const favorisListe = favoris.map((ref) => base.find((e) => e.ref === ref)).filter(Boolean)
    const ids = new Set(favorisListe.map((e) => e.ref))
    return {
      favorisListe,
      groupesSection: base.filter((e) => e.type === 'GROUPE' && !ids.has(e.ref)),
      canauxSection: base.filter((e) => e.type === 'CANAL' && !ids.has(e.ref)),
    }
  }, [filtre, groupes, mesCanaux, favoris])

  const nbMes = groupes.length + mesCanaux.length
  const nbAffiches = favorisListe.length + groupesSection.length + canauxSection.length
  const compteursFiltres = { tous: nbMes, groupes: groupes.length, canaux: mesCanaux.length }
  const aucunResultat = recherche.trim() !== ''
  const apercuDecouverte = onglet === 'mes' && filtre !== 'groupes' ? aDecouvrir.slice(0, NB_APERCU_DECOUVERTE) : []
  const attendCanaux = chargement && canaux.length === 0 && (onglet === 'decouvrir' || filtre !== 'groupes')

  function ligne(e) {
    return (
      <LigneEspace
        key={e.ref}
        espace={e}
        favori={estFavori(e.ref)}
        onFavori={() => basculer(e.ref)}
        enCours={enCours === e.ref}
        desactive={enCours !== null}
        onRejoindre={() => rejoindre(e)}
      />
    )
  }

  // Position du soulignement (basé sur la position réelle de l'onglet)
  const positionSoulignement = positionsOnglets[indexOnglet] ?? { left: 0, width: 0 }

  return (
    <div className="flex h-full flex-col bg-slate-50">
      {/* ===== En-tête ===== */}
      <header className="shrink-0 border-b border-slate-200 bg-papier/95 backdrop-blur dark:border-slate-300">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6 md:px-8">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Groupes & canaux</h1>
          <button
            type="button"
            onClick={() => setRechercheOuverte((v) => !v)}
            className={`flex size-9 shrink-0 items-center justify-center rounded-full transition-colors ${FOCUS} ${
              rechercheOuverte
                ? 'bg-action-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-200'
            }`}
            aria-label={rechercheOuverte ? 'Fermer la recherche' : 'Rechercher'}
            aria-expanded={rechercheOuverte}
            title="Rechercher (Ctrl+K)"
          >
            {rechercheOuverte ? <X className="size-5" /> : <Search className="size-5" />}
          </button>
        </div>

        {rechercheOuverte && (
          <div className="mx-auto max-w-5xl px-4 pb-3 sm:px-6 md:px-8">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input
                ref={champRechercheRef}
                type="search"
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
                placeholder="Rechercher un groupe ou un canal…"
                aria-label="Rechercher un groupe ou un canal"
                className="h-11 w-full rounded-xl border border-slate-200 bg-papier pl-10 pr-11 text-sm text-slate-900 placeholder-slate-400 shadow-sm transition focus:border-action-500 focus:outline-none focus:ring-4 focus:ring-action-500/15 dark:border-slate-300"
              />
              {recherche && (
                <button
                  type="button"
                  onClick={() => setRecherche('')}
                  className="absolute right-1 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                  aria-label="Effacer la recherche"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Onglets avec soulignement ajusté à la largeur réelle */}
        <div className="mx-auto max-w-5xl px-4 sm:px-6 md:px-8">
          <div role="tablist" aria-label="Espaces" className="relative flex items-center gap-1">
            {ONGLETS.map((o, i) => {
              const actif = onglet === o.id
              const n = o.id === 'mes' ? nbMes : aDecouvrir.length
              const aSignaler = o.id === 'decouvrir' && n > 0 && !actif
              return (
                <button
                  key={o.id}
                  type="button"
                  role="tab"
                  aria-selected={actif}
                  ref={(el) => (ongletRefs.current[i] = el)}
                  onClick={() => changerOnglet(o.id)}
                  className={`relative flex items-center gap-2 px-4 py-3 text-sm font-semibold transition-colors ${FOCUS} ${
                    actif ? 'text-action-600' : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {o.libelle}
                  <span
                    className={`rounded-full px-1.5 text-[11px] font-bold leading-5 ${
                      actif || aSignaler
                        ? 'bg-action-600 text-white'
                        : 'bg-slate-200 text-slate-600 dark:bg-slate-300 dark:text-slate-800'
                    }`}
                  >
                    {n}
                  </span>
                </button>
              )
            })}

            {/* Soulignement ajusté à la largeur réelle de l'onglet actif */}
            <motion.span
              aria-hidden="true"
              className="absolute bottom-0 h-0.5 rounded-full bg-action-600"
              animate={{
                left: positionSoulignement.left,
                width: positionSoulignement.width,
              }}
              transition={{ type: 'spring', stiffness: 500, damping: 40, mass: 0.6 }}
            />
          </div>
        </div>
      </header>

      {/* ===== Carrousel : swipe fiable ===== */}
      <div className="relative flex-1 overflow-hidden" ref={conteneurRef}>
        <motion.div
          className="flex h-full"
          drag={largeurConteneur > 0 ? 'x' : false}
          dragDirectionLock
          dragConstraints={{ left: -largeurConteneur, right: 0 }}
          dragElastic={0.05}
          dragMomentum={false}
          dragSnapToOrigin={false}
          onDragEnd={(e, info) => {
            // Seuils plus permissifs (swipe naturel mobile)
            const seuilDistance = 50
            const seuilVitesse = 300

            const { offset, velocity } = info
            const swipeGauche = offset.x < -seuilDistance || velocity.x < -seuilVitesse
            const swipeDroite = offset.x > seuilDistance || velocity.x > seuilVitesse

            let nouvelIndex = indexOnglet
            if (swipeGauche && indexOnglet < ONGLETS.length - 1) nouvelIndex = indexOnglet + 1
            else if (swipeDroite && indexOnglet > 0) nouvelIndex = indexOnglet - 1

            // TOUJOURS animer vers la position cible (même si pas de changement)
            // → évite de rester coincé à mi-chemin après un swipe trop faible
            xControls.start({
              x: -nouvelIndex * largeurConteneur,
              transition: { type: 'spring', stiffness: 400, damping: 40, mass: 0.7 },
            })

            if (nouvelIndex !== indexOnglet) {
              changerOnglet(ONGLETS[nouvelIndex].id)
            }
          }}
          animate={xControls}
        >
          {/* Vue 1 : Mes espaces */}
          <div className="h-full shrink-0 overflow-y-auto overscroll-contain" style={{ width: largeurConteneur || '100%' }}>
            <div className="mx-auto max-w-5xl px-4 py-4 sm:px-6 sm:py-6 md:px-8">
              {erreur && (
                <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300">
                  {erreur}
                </div>
              )}

              {attendCanaux ? (
                <Skeleton />
              ) : (
                <>
                  {nbMes > 0 && (
                    <div role="group" aria-label="Filtrer par type" className="mb-4 hidden gap-1.5 md:flex">
                      {FILTRES.map((f) => {
                        const actif = filtre === f.id
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setFiltre(f.id)}
                            aria-pressed={actif}
                            className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${FOCUS} ${
                              actif
                                ? 'bg-action-600 text-white'
                                : 'bg-slate-200/70 text-slate-600 hover:bg-slate-200 dark:bg-slate-200'
                            }`}
                          >
                            {f.libelle}
                            <span className={actif ? 'text-white/80' : 'text-slate-500'}>{compteursFiltres[f.id]}</span>
                          </button>
                        )
                      })}
                    </div>
                  )}

                  {nbAffiches === 0 && apercuDecouverte.length === 0 ? (
                    <EtatVide
                      titre={aucunResultat ? 'Aucun résultat' : 'Vous n’êtes dans aucun groupe ni canal'}
                      texte={aucunResultat ? 'Essayez une autre recherche.' : 'Créez un espace, ou rejoignez un canal ouvert.'}
                      actions={
                        aucunResultat ? null : (
                          <>
                            <ActionLien to={LIEN_NOUVEAU_GROUPE} icone={Users}>Créer un groupe</ActionLien>
                            <ActionLien to={LIEN_NOUVEAU_CANAL} icone={Hash}>Créer un canal</ActionLien>
                          </>
                        )
                      }
                    />
                  ) : (
                    <div className="space-y-6">
                      {favorisListe.length > 0 && (
                        <Section titre="Favoris" icone={<Star className="size-3.5 fill-current text-amber-500" />} nb={favorisListe.length}>
                          {favorisListe.map(ligne)}
                        </Section>
                      )}
                      {groupesSection.length > 0 && (
                        <Section titre="Groupes" icone={<Users className="size-3.5 text-action-600" />} nb={groupesSection.length}>
                          {groupesSection.map(ligne)}
                        </Section>
                      )}
                      {canauxSection.length > 0 && (
                        <Section titre="Canaux" icone={<Hash className="size-3.5 text-action-600" />} nb={canauxSection.length}>
                          {canauxSection.map(ligne)}
                        </Section>
                      )}

                      {apercuDecouverte.length > 0 && (
                        <Section
                          titre={aucunResultat ? 'Canaux à rejoindre correspondants' : 'Canaux à rejoindre'}
                          icone={<Sparkles className="size-3.5 text-mangue-500" />}
                          nb={aDecouvrir.length}
                        >
                          {apercuDecouverte.map(ligne)}
                          {aDecouvrir.length > NB_APERCU_DECOUVERTE && (
                            <li>
                              <button
                                type="button"
                                onClick={() => changerOnglet('decouvrir')}
                                className={`flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 text-sm font-semibold text-action-700 transition hover:bg-slate-100 ${FOCUS}`}
                              >
                                Voir les {aDecouvrir.length} canaux
                                <ArrowRight className="size-4" />
                              </button>
                            </li>
                          )}
                        </Section>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Vue 2 : Découvrir */}
          <div className="h-full shrink-0 overflow-y-auto overscroll-contain" style={{ width: largeurConteneur || '100%' }}>
            <div className="mx-auto max-w-5xl px-4 py-4 sm:px-6 sm:py-6 md:px-8">
              <p className="mb-4 text-xs leading-relaxed text-slate-500 sm:text-sm">
                Les canaux ci-dessous sont ouverts à tous. Les groupes se rejoignent uniquement sur invitation.
              </p>

              {aDecouvrir.length === 0 ? (
                <EtatVide
                  titre={aucunResultat ? 'Aucun canal trouvé' : 'Rien de nouveau à découvrir'}
                  texte={
                    aucunResultat
                      ? 'Essayez une autre recherche.'
                      : 'Vous avez déjà rejoint tous les canaux, ou aucun autre n’existe encore.'
                  }
                  actions={aucunResultat ? null : <ActionLien to={LIEN_NOUVEAU_CANAL} icone={Hash}>Créer un canal</ActionLien>}
                />
              ) : (
                <ul className="space-y-2">{aDecouvrir.map(ligne)}</ul>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  )
}

/* ============================================================
   Composants
   ============================================================ */
function Section({ titre, icone, nb, children }) {
  return (
    <section>
      <h2 className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 sm:mb-3 sm:text-xs">
        {icone}
        {titre}
        <span className="ml-1 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">{nb}</span>
      </h2>
      <ul className="space-y-2">{children}</ul>
    </section>
  )
}

function Icone({ espace: e }) {
  if (e.type === 'CANAL') {
    return (
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-50 to-blue-100 text-lg text-blue-600 shadow-sm dark:from-blue-100 dark:to-blue-200 dark:text-blue-800 sm:size-12 sm:text-xl">
        {e.emoji || '#'}
      </span>
    )
  }
  return (
    <span className="flex size-10 shrink-0 items-center justify-center sm:size-12">
      <Avatar prenom={e.nom} nom="" photoUrl={e.photo_url} />
    </span>
  )
}

function Texte({ espace: e, detaille }) {
  const canal = e.type === 'CANAL'
  return (
    <div className="min-w-0 flex-1">
      <div className="flex items-center gap-1.5">
        <p className="truncate text-[15px] font-semibold text-slate-900 sm:text-base">
          {canal ? `#${e.nom}` : e.nom}
        </p>
        <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-600 dark:bg-slate-200 sm:px-2 sm:text-[10px]">
          {canal ? 'Canal' : 'Groupe'}
        </span>
      </div>
      <p className={`mt-0.5 text-xs text-slate-500 sm:truncate sm:text-sm ${detaille ? 'line-clamp-2' : 'truncate'}`}>
        {e.description || (canal ? 'Aucune description' : 'Aucun membre')}
      </p>
      {detaille && (
        <p className="mt-0.5 text-[11px] font-medium text-slate-400 sm:hidden">
          {e.nb} membre{e.nb > 1 ? 's' : ''}
        </p>
      )}
    </div>
  )
}

function Membres({ nb }) {
  return (
    <span className="hidden shrink-0 items-center gap-1.5 text-xs font-medium text-slate-500 sm:flex">
      <Users className="size-3.5" />
      {nb} membre{nb > 1 ? 's' : ''}
    </span>
  )
}

const CARTE =
  'relative flex items-center gap-2 rounded-2xl border border-slate-200 bg-papier p-2.5 pr-2 transition-all hover:border-slate-300 hover:shadow-md dark:border-slate-300 sm:gap-4 sm:p-4'

function LigneEspace({ espace: e, favori, onFavori, enCours, desactive, onRejoindre }) {
  if (e.membre) {
    return (
      <li>
        <div className={CARTE}>
          <Link to={`/conversations/${e.ref}`} className={`flex min-w-0 flex-1 items-center gap-3 rounded-xl sm:gap-4 ${FOCUS}`}>
            <Icone espace={e} />
            <Texte espace={e} />
            <Membres nb={e.nb} />
            <span className="hidden shrink-0 items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 dark:bg-slate-200 dark:text-slate-800 sm:flex">
              Ouvrir <ArrowRight className="size-3.5" />
            </span>
          </Link>
          <button
            type="button"
            onClick={onFavori}
            aria-pressed={favori}
            aria-label={favori ? `Retirer ${e.nom} des favoris` : `Ajouter ${e.nom} aux favoris`}
            className={`relative z-10 flex size-11 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-amber-500 sm:size-10 ${FOCUS}`}
          >
            <Star className={`size-[18px] ${favori ? 'fill-amber-400 text-amber-500' : ''}`} />
          </button>
        </div>
      </li>
    )
  }

  return (
    <li>
      <div className={CARTE}>
        <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
          <Icone espace={e} />
          <Texte espace={e} detaille />
        </div>
        <Membres nb={e.nb} />
        <button
          type="button"
          onClick={onRejoindre}
          disabled={desactive}
          className={`flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-action-600 px-4 text-xs font-semibold text-white transition hover:bg-action-700 disabled:opacity-60 ${FOCUS}`}
        >
          {enCours && <Loader2 className="size-3.5 animate-spin" />}
          {enCours ? 'Connexion…' : 'Rejoindre'}
        </button>
      </div>
    </li>
  )
}

function ActionLien({ to, icone: Ico, children }) {
  return (
    <Link to={to} className={`inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-papier px-4 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-100 ${FOCUS}`}>
      <Ico className="size-4" />
      {children}
    </Link>
  )
}

function EtatVide({ titre, texte, actions }) {
  return (
    <div className="flex min-h-[240px] flex-col items-center justify-center px-4 text-center sm:min-h-[320px] sm:px-6">
      <div className="flex size-14 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-100 dark:text-blue-800 sm:size-16">
        <Users className="size-7 sm:size-8" />
      </div>
      <p className="mt-3 text-sm font-semibold text-slate-800 sm:mt-4 sm:text-base">{titre}</p>
      <p className="mt-1 max-w-sm text-xs text-slate-500 sm:text-sm">{texte}</p>
      {actions && <div className="mt-4 flex flex-wrap justify-center gap-2">{actions}</div>}
    </div>
  )
}

function Skeleton() {
  return (
    <div className="space-y-2">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="flex animate-pulse items-center gap-3 rounded-2xl border border-slate-200 bg-papier p-2.5 dark:border-slate-300 sm:gap-4 sm:p-4">
          <div className="size-10 shrink-0 rounded-xl bg-slate-200 dark:bg-slate-300 sm:size-12" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-1/3 rounded bg-slate-200 dark:bg-slate-300" />
            <div className="h-3 w-2/3 rounded bg-slate-100 dark:bg-slate-200" />
          </div>
        </div>
      ))}
    </div>
  )
}
