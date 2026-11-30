import { useEffect, useRef, useState, useCallback, useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  Download, File, FileImage, FileSpreadsheet, FileText,
  Loader2, MessageSquare, Search, FolderOpen,
  ExternalLink, ArrowUpDown, X, Eye, SlidersHorizontal,
  ChevronDown, ChevronLeft, ChevronRight, Presentation, MoreVertical, Check,
  ArrowUp, Clock, History, ArrowDownAZ, HardDrive, Share2, Files,
} from 'lucide-react'
import { motion, AnimatePresence, MotionConfig, useDragControls } from 'framer-motion'
import api from '../api'
import useDebounce from '../useDebounce'
import { messageErreur } from '../utils'

const LIMITE = 30

const FILTRES_RAPIDES = [
  { id: '', libelle: 'Tous' },
  { id: 'image', libelle: 'Images' },
]

const CATEGORIES = [
  { id: '', libelle: 'Tous', icone: Files },
  { id: 'image', libelle: 'Images', icone: FileImage },
  { id: 'pdf', libelle: 'PDF', icone: FileText },
  { id: 'texte', libelle: 'Textes', icone: FileText },
  { id: 'tableur', libelle: 'Tableurs', icone: FileSpreadsheet },
  { id: 'presentation', libelle: 'Présentations', icone: Presentation },
]

const TRIS = [
  { id: 'recent', libelle: 'Plus récents', icone: Clock },
  { id: 'ancien', libelle: 'Plus anciens', icone: History },
  { id: 'nom', libelle: 'Nom (A-Z)', icone: ArrowDownAZ },
  { id: 'taille', libelle: 'Taille', icone: HardDrive },
]

const PERIODES_RAPIDES = [
  { jours: 7, libelle: '7 jours' },
  { jours: 30, libelle: '30 jours' },
  { jours: 365, libelle: '1 an' },
]

// ✅ Couleurs 100% thémées (bleu, indigo, violet, mangue, slate)
const STYLES = {
  pdf: {
    icone: FileText,
    classes: 'bg-gradient-to-br from-blue-50 to-blue-100 text-blue-600 dark:from-blue-100 dark:to-blue-200 dark:text-blue-800',
    label: 'PDF',
  },
  texte: {
    icone: FileText,
    classes: 'bg-gradient-to-br from-indigo-50 to-indigo-100 text-indigo-600 dark:from-indigo-100 dark:to-indigo-200 dark:text-indigo-800',
    label: 'Texte',
  },
  tableur: {
    icone: FileSpreadsheet,
    classes: 'bg-gradient-to-br from-blue-100 to-blue-200 text-blue-700 dark:from-blue-200 dark:to-blue-300 dark:text-blue-900',
    label: 'Tableur',
  },
  presentation: {
    icone: Presentation,
    classes: 'bg-gradient-to-br from-violet-100 to-violet-200 text-violet-700 dark:from-violet-100 dark:to-violet-200 dark:text-violet-800',
    label: 'Présentation',
  },
  image: {
    icone: FileImage,
    classes: 'bg-gradient-to-br from-blue-50 to-blue-100 text-blue-500 dark:from-blue-100 dark:to-blue-200 dark:text-blue-700',
    label: 'Image',
  },
  autre: {
    icone: File,
    classes: 'bg-gradient-to-br from-slate-100 to-slate-200 text-slate-600 dark:from-slate-200 dark:to-slate-300 dark:text-slate-700',
    label: 'Fichier',
  },
}

const EXTENSIONS = {
  pdf: 'pdf',
  doc: 'texte', docx: 'texte', odt: 'texte', txt: 'texte',
  xls: 'tableur', xlsx: 'tableur', ods: 'tableur', csv: 'tableur',
  ppt: 'presentation', pptx: 'presentation',
  png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image',
}

/* Chrome Android et beaucoup de WebView n'affichent pas un PDF dans un <iframe> */
const PDF_INLINE = typeof navigator === 'undefined' || navigator.pdfViewerEnabled !== false
const PARTAGE_DISPO = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

function categorieDe(nom) {
  const ext = nom.includes('.') ? nom.split('.').pop().toLowerCase() : ''
  return EXTENSIONS[ext] ?? 'autre'
}

function peutApercevoir(d) {
  const estImage = d.type_mime?.startsWith('image/') && !!d.url_preview
  return estImage || (categorieDe(d.nom_original) === 'pdf' && PDF_INLINE)
}

function formaterDate(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
}

/* Version courte : l'année n'apparaît que si elle diffère de l'année en cours */
function formaterDateCourte(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  const options = { day: 'numeric', month: 'short' }
  if (d.getFullYear() !== new Date().getFullYear()) options.year = 'numeric'
  return d.toLocaleDateString('fr-FR', options)
}

function estRecent(iso) {
  if (!iso) return false
  const diff = Date.now() - new Date(iso).getTime()
  return diff < 24 * 60 * 60 * 1000
}

function auteurDe(d) {
  return d.envoye_par_moi ? 'Vous' : [d.expediteur?.prenom, d.expediteur?.nom].filter(Boolean).join(' ')
}

/* ⚠️ Adapte ce champ au nom réel renvoyé par ton API (taille_octets, taille…) */
function tailleDe(d) {
  return d.taille_octets ?? d.taille ?? null
}

function formaterTaille(octets) {
  if (octets == null || Number.isNaN(Number(octets))) return ''
  const n = Number(octets)
  if (n < 1024) return `${n} o`
  const unites = ['Ko', 'Mo', 'Go']
  let valeur = n / 1024
  let i = 0
  while (valeur >= 1024 && i < unites.length - 1) { valeur /= 1024; i++ }
  return `${valeur.toFixed(valeur < 10 ? 1 : 0).replace('.', ',')} ${unites[i]}`
}

/* Date locale au format yyyy-mm-dd (évite le décalage de fuseau de toISOString) */
function isoLocal(d) {
  const mois = String(d.getMonth() + 1).padStart(2, '0')
  const jour = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mois}-${jour}`
}

function ilYAJours(n) {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return isoLocal(d)
}

function libelleGroupe(iso) {
  if (!iso) return 'Autres'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'Autres'
  const minuit = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const ecart = Math.round((minuit(new Date()) - minuit(d)) / 86_400_000)
  if (ecart <= 0) return "Aujourd'hui"
  if (ecart === 1) return 'Hier'
  if (ecart < 7) return 'Cette semaine'
  const l = d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
  return l.charAt(0).toUpperCase() + l.slice(1)
}

const VARIANTES_APERCU = {
  entree: (dir) => ({ opacity: 0, x: dir * 60 }),
  centre: { opacity: 1, x: 0, transition: { duration: 0.2 } },
  sortie: (dir) => ({ opacity: 0, x: dir * -60, transition: { duration: 0.15 } }),
}

const CONTOUR = 'border-slate-200 dark:border-slate-300'
const ERREUR_BLOC = 'border border-red-200 bg-red-50 text-red-800 dark:border-red-400/30 dark:bg-red-400/10 dark:text-red-200'
const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-600'

export default function Documents() {
  const [documents, setDocuments] = useState([])
  const [peutPlus, setPeutPlus] = useState(false)
  const [chargement, setChargement] = useState(true)
  const [chargementPlus, setChargementPlus] = useState(false)
  const [erreur, setErreur] = useState('')

  const [recherche, setRecherche] = useState('')
  const [categorie, setCategorie] = useState('')
  const [tri, setTri] = useState('recent')
  const [dateDebut, setDateDebut] = useState('')
  const [dateFin, setDateFin] = useState('')

  const [telecharge, setTelecharge] = useState(null)
  const [enPartage, setEnPartage] = useState(false)
  const [apercuDocument, setApercuDocument] = useState(null)
  const [filtresOuverts, setFiltresOuverts] = useState(false) // panneau (grand écran)
  const [feuilleFiltres, setFeuilleFiltres] = useState(false) // feuille (mobile)
  const [feuilleDoc, setFeuilleDoc] = useState(null)
  const [feuilleDocOuverte, setFeuilleDocOuverte] = useState(false)
  const [pdfUrl, setPdfUrl] = useState(null)
  const [pdfErreur, setPdfErreur] = useState(false)
  const [montreRemonter, setMontreRemonter] = useState(false)

  const rechercheDebouncee = useDebounce(recherche, 300)
  const rechercheRef = useRef(null)
  const sentinelleRef = useRef(null)
  const panneauRef = useRef(null)
  const contenuRef = useRef(null)
  const directionApercu = useRef(0)

  const filtreRapideActif = categorie === 'image' ? 'image' : ''

  const nbFiltresActifs = [
    categorie !== '' && categorie !== 'image',
    dateDebut !== '',
    dateFin !== '',
  ].filter(Boolean).length

  // Mobile : le type est dans la feuille, le badge compte tout (type + tri + période)
  const nbFiltresMobile = [
    categorie !== '',
    tri !== 'recent',
    dateDebut !== '',
    dateFin !== '',
  ].filter(Boolean).length

  const filtreActif = rechercheDebouncee.trim() !== '' || categorie !== '' || tri !== 'recent' || dateDebut !== '' || dateFin !== ''

  /* Puces de filtres actifs (mobile) : visibles seulement si des filtres sont posés */
  const pucesActives = useMemo(() => {
    const puces = []
    if (categorie !== '') {
      puces.push({
        id: 'categorie',
        libelle: CATEGORIES.find((c) => c.id === categorie)?.libelle ?? categorie,
        retirer: () => setCategorie(''),
      })
    }
    if (tri !== 'recent') {
      puces.push({
        id: 'tri',
        libelle: TRIS.find((t) => t.id === tri)?.libelle ?? tri,
        retirer: () => setTri('recent'),
      })
    }
    if (dateDebut !== '' || dateFin !== '') {
      const libelle = dateDebut && dateFin
        ? `${formaterDateCourte(dateDebut)} → ${formaterDateCourte(dateFin)}`
        : dateDebut
          ? `Dès le ${formaterDateCourte(dateDebut)}`
          : `Jusqu'au ${formaterDateCourte(dateFin)}`
      puces.push({
        id: 'periode',
        libelle,
        retirer: () => { setDateDebut(''); setDateFin('') },
      })
    }
    return puces
  }, [categorie, tri, dateDebut, dateFin])

  /* Mobile : regroupement par date (uniquement pour les tris chronologiques) */
  const groupes = useMemo(() => {
    if (tri !== 'recent' && tri !== 'ancien') return [{ libelle: null, docs: documents }]
    const map = new Map()
    for (const d of documents) {
      const l = libelleGroupe(d.date_envoi)
      if (!map.has(l)) map.set(l, [])
      map.get(l).push(d)
    }
    return [...map].map(([libelle, docs]) => ({ libelle, docs }))
  }, [documents, tri])

  /* Navigation entre aperçus (swipe / flèches / clavier) */
  const listeApercus = useMemo(() => documents.filter(peutApercevoir), [documents])
  const indexApercu = apercuDocument
    ? listeApercus.findIndex((d) => d.reference_fichier === apercuDocument.reference_fichier)
    : -1
  const estImageApercu = !!apercuDocument?.type_mime?.startsWith('image/')

  const allerApercu = useCallback((delta) => {
    if (indexApercu < 0) return
    const suivant = listeApercus[indexApercu + delta]
    if (!suivant) return
    directionApercu.current = delta
    setApercuDocument(suivant)
  }, [listeApercus, indexApercu])

  // Fermeture panneau au clic extérieur (grand écran)
  useEffect(() => {
    function surClicExterieur(e) {
      if (panneauRef.current && !panneauRef.current.contains(e.target)) {
        setFiltresOuverts(false)
      }
    }
    if (filtresOuverts) {
      document.addEventListener('mousedown', surClicExterieur)
      return () => document.removeEventListener('mousedown', surClicExterieur)
    }
  }, [filtresOuverts])

  // Raccourcis clavier
  useEffect(() => {
    function surTouche(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        rechercheRef.current?.focus()
      }
      if (e.key === 'Escape') {
        if (apercuDocument) setApercuDocument(null)
        if (filtresOuverts) setFiltresOuverts(false)
      }
      if (apercuDocument && listeApercus.length > 1) {
        if (e.key === 'ArrowRight') allerApercu(1)
        if (e.key === 'ArrowLeft') allerApercu(-1)
      }
    }
    document.addEventListener('keydown', surTouche)
    return () => document.removeEventListener('keydown', surTouche)
  }, [apercuDocument, filtresOuverts, listeApercus.length, allerApercu])

  function parametres(extra = {}) {
    return {
      q: rechercheDebouncee.trim() || undefined,
      categorie: categorie || undefined,
      tri: tri || undefined,
      date_debut: dateDebut || undefined,
      date_fin: dateFin || undefined,
      limite: LIMITE,
      ...extra,
    }
  }

  useEffect(() => {
    let annule = false
    setChargement(true)
    setErreur('')

    api.get('/api/documents', { params: parametres() })
      .then(({ data }) => {
        if (annule) return
        setDocuments(data.documents)
        setPeutPlus(data.peut_charger_plus)
      })
      .catch((e) => {
        if (annule) return
        setDocuments([])
        setPeutPlus(false)
        setErreur(messageErreur(e))
      })
      .finally(() => {
        if (!annule) setChargement(false)
      })

    return () => { annule = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rechercheDebouncee, categorie, tri, dateDebut, dateFin])

  const chargerPlus = useCallback(async () => {
    if (chargement || chargementPlus || !peutPlus) return
    const dernier = documents[documents.length - 1]
    if (!dernier) return

    setChargementPlus(true)
    try {
      const { data } = await api.get('/api/documents', {
        params: parametres({ avant: dernier.reference_fichier }),
      })
      setDocuments((actuels) => [...actuels, ...data.documents])
      setPeutPlus(data.peut_charger_plus)
    } catch (e) {
      setErreur(messageErreur(e))
    } finally {
      setChargementPlus(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documents, peutPlus, chargement, chargementPlus, rechercheDebouncee, categorie, tri, dateDebut, dateFin])

  // Scroll infini
  useEffect(() => {
    if (!sentinelleRef.current || !peutPlus) return
    const observateur = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) chargerPlus()
      },
      { rootMargin: '200px' }
    )
    observateur.observe(sentinelleRef.current)
    return () => observateur.disconnect()
  }, [chargerPlus, peutPlus])

  // Chargement du blob PDF pour l'aperçu (avec vrai état d'erreur)
  useEffect(() => {
    setPdfUrl(null)
    setPdfErreur(false)
    if (!apercuDocument) return
    if (apercuDocument.type_mime?.startsWith('image/')) return

    let url = null
    let annule = false
    api.get(`/api/fichiers/${apercuDocument.reference_fichier}`, { responseType: 'blob' })
      .then(({ data }) => {
        if (annule) return
        url = URL.createObjectURL(data)
        setPdfUrl(url)
      })
      .catch(() => {
        if (!annule) setPdfErreur(true)
      })

    return () => {
      annule = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [apercuDocument])

  async function telecharger(doc) {
    setTelecharge(doc.reference_fichier)
    setErreur('')
    try {
      const { data } = await api.get(`/api/fichiers/${doc.reference_fichier}`, { responseType: 'blob' })
      const url = URL.createObjectURL(data)
      const lien = document.createElement('a')
      lien.href = url
      lien.download = doc.nom_original
      document.body.appendChild(lien)
      lien.click()
      lien.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10000)
    } catch {
      setErreur('Le téléchargement a échoué.')
    } finally {
      setTelecharge(null)
    }
  }

  /* Partage natif mobile. Sur iOS, le fetch async peut casser l'activation
     utilisateur : en cas d'échec du partage, on retombe sur le téléchargement. */
  async function partager(doc) {
    setEnPartage(true)
    try {
      const { data } = await api.get(`/api/fichiers/${doc.reference_fichier}`, { responseType: 'blob' })
      const fichier = new File([data], doc.nom_original, {
        type: data.type || doc.type_mime || 'application/octet-stream',
      })
      if (navigator.canShare?.({ files: [fichier] })) {
        await navigator.share({ files: [fichier], title: doc.nom_original })
      } else {
        await telecharger(doc)
      }
    } catch (e) {
      if (e?.name !== 'AbortError') setErreur('Le partage a échoué.')
    } finally {
      setEnPartage(false)
    }
  }

  function effacerFiltres() {
    setRecherche('')
    setCategorie('')
    setTri('recent')
    setDateDebut('')
    setDateFin('')
  }

  function reinitialiserFiltresMobile() {
    setCategorie('')
    setTri('recent')
    setDateDebut('')
    setDateFin('')
  }

  function appliquerPeriode(jours) {
    setDateDebut(ilYAJours(jours))
    setDateFin('')
  }

  /* Mobile : toucher une rangée ouvre l'aperçu si possible, sinon les actions */
  function ouvrirDocument(d) {
    if (peutApercevoir(d)) setApercuDocument(d)
    else ouvrirActions(d)
  }

  function ouvrirActions(d) {
    setFeuilleDoc(d)
    setFeuilleDocOuverte(true)
  }

  async function telechargerDepuisFeuille(d) {
    await telecharger(d)
    setFeuilleDocOuverte(false)
  }

  const fermerFeuilleFiltres = useCallback(() => setFeuilleFiltres(false), [])
  const fermerFeuilleDoc = useCallback(() => setFeuilleDocOuverte(false), [])

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-full flex-col bg-slate-50">

        {/* ===== En-tête mobile : UNE rangée (recherche permanente + filtres) ===== */}
        <div className="shrink-0 border-b border-slate-200 bg-papier/95 backdrop-blur dark:border-slate-300 sm:hidden">
          <div className="flex items-center gap-2 px-3 py-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                type="search"
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
                placeholder="Rechercher un document…"
                aria-label="Rechercher un document"
                enterKeyHint="search"
                className={`h-11 w-full rounded-xl border ${CONTOUR} bg-papier pl-10 pr-10 text-base text-slate-900 placeholder-slate-400 shadow-sm transition focus:border-action-500 focus:outline-none focus:ring-4 focus:ring-action-500/15`}
              />
              {recherche && (
                <button
                  type="button"
                  onClick={() => setRecherche('')}
                  aria-label="Effacer la recherche"
                  className="absolute right-0.5 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setFeuilleFiltres(true)}
              aria-haspopup="dialog"
              aria-label={nbFiltresMobile > 0 ? `Trier et filtrer (${nbFiltresMobile} actif${nbFiltresMobile > 1 ? 's' : ''})` : 'Trier et filtrer'}
              className={`relative flex size-11 shrink-0 items-center justify-center rounded-xl border transition ${FOCUS} ${
                nbFiltresMobile > 0
                  ? 'border-action-600 bg-action-600/10 text-action-700 dark:bg-action-600/20 dark:text-action-300'
                  : `${CONTOUR} bg-papier text-slate-600 active:bg-slate-100`
              }`}
            >
              <SlidersHorizontal className="size-5" aria-hidden="true" />
              {nbFiltresMobile > 0 && (
                <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-action-600 text-[9px] font-bold text-white">
                  {nbFiltresMobile}
                </span>
              )}
            </button>
          </div>

          {/* Filtres actifs : seulement quand il y en a, retirables d'un tap */}
          {pucesActives.length > 0 && (
            <div className="defilement-fin flex gap-1.5 overflow-x-auto px-3 pb-2">
              {pucesActives.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={p.retirer}
                  aria-label={`Retirer le filtre : ${p.libelle}`}
                  className={`flex h-7 shrink-0 items-center gap-1 rounded-full bg-action-600/10 pl-2.5 pr-1.5 text-[11px] font-semibold text-action-700 dark:bg-action-600/20 dark:text-action-300 ${FOCUS}`}
                >
                  {p.libelle}
                  <X className="size-3" aria-hidden="true" />
                </button>
              ))}
              {pucesActives.length > 1 && (
                <button
                  type="button"
                  onClick={reinitialiserFiltresMobile}
                  className={`h-7 shrink-0 rounded-full px-2 text-[11px] font-semibold text-slate-500 ${FOCUS}`}
                >
                  Tout effacer
                </button>
              )}
            </div>
          )}
        </div>

        {/* ===== En-tête grand écran ===== */}
        <div className="sticky top-0 z-10 hidden border-b border-slate-200 bg-papier/95 px-6 py-4 backdrop-blur dark:border-slate-300 sm:block md:px-8">
          <div className="mx-auto max-w-[1600px]">
            <div className="flex flex-wrap items-center gap-3">
              {/* Recherche */}
              <div className="relative w-full sm:w-80">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                <input
                  ref={rechercheRef}
                  type="search"
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                  placeholder="Rechercher un document… (Ctrl+K)"
                  className={`w-full rounded-lg border ${CONTOUR} bg-papier py-2 pl-9 pr-3 text-sm text-slate-900 placeholder-slate-400 shadow-sm transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/15`}
                />
                {recherche && (
                  <button
                    type="button"
                    onClick={() => setRecherche('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                    aria-label="Effacer la recherche"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>

              {/* Filtres rapides */}
              <div className="flex items-center gap-1.5">
                {FILTRES_RAPIDES.map((f) => {
                  const actif = filtreRapideActif === f.id
                  return (
                    <button
                      key={f.id || 'tous'}
                      type="button"
                      onClick={() => setCategorie(f.id)}
                      className={`whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                        actif
                          ? 'border-action-600 bg-action-600 text-white'
                          : `${CONTOUR} bg-papier text-slate-700 hover:border-slate-300 hover:bg-slate-50`
                      }`}
                    >
                      {f.libelle}
                    </button>
                  )
                })}
              </div>

              {/* Filtres avancés */}
              <div className="relative" ref={panneauRef}>
                <button
                  type="button"
                  onClick={() => setFiltresOuverts((v) => !v)}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                    nbFiltresActifs > 0
                      ? 'border-action-600 bg-action-600/10 text-action-700 dark:bg-action-600/20 dark:text-action-300'
                      : `${CONTOUR} bg-papier text-slate-700 hover:border-slate-300 hover:bg-slate-50`
                  }`}
                  aria-expanded={filtresOuverts}
                >
                  <SlidersHorizontal className="size-3.5" />
                  Filtres
                  {nbFiltresActifs > 0 && (
                    <span className="flex size-4 items-center justify-center rounded-full bg-action-600 text-[10px] font-bold text-white">
                      {nbFiltresActifs}
                    </span>
                  )}
                  <ChevronDown className={`size-3.5 transition-transform ${filtresOuverts ? 'rotate-180' : ''}`} />
                </button>

                <AnimatePresence>
                  {filtresOuverts && (
                    <motion.div
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.15 }}
                      className="absolute left-0 top-full z-20 mt-2 w-80 rounded-xl border border-slate-200 bg-papier p-4 shadow-xl dark:border-slate-300"
                    >
                      <div className="mb-4">
                        <label className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          Type de fichier
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          {CATEGORIES.map((c) => {
                            const actif = categorie === c.id
                            return (
                              <button
                                key={c.id || 'tous'}
                                type="button"
                                onClick={() => setCategorie(c.id)}
                                className={`whitespace-nowrap rounded-md border px-2.5 py-1 text-[11px] font-semibold transition ${
                                  actif
                                    ? 'border-action-600 bg-action-600 text-white'
                                    : `${CONTOUR} bg-papier text-slate-600 hover:bg-slate-50`
                                }`}
                              >
                                {c.libelle}
                              </button>
                            )
                          })}
                        </div>
                      </div>

                      <div>
                        <label className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          Période
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="date"
                            value={dateDebut}
                            max={dateFin || undefined}
                            onChange={(e) => setDateDebut(e.target.value)}
                            aria-label="Date de début"
                            className={`w-full rounded-md border ${CONTOUR} bg-papier px-2 py-1.5 text-xs text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15`}
                          />
                          <span className="text-xs text-slate-400">au</span>
                          <input
                            type="date"
                            value={dateFin}
                            min={dateDebut || undefined}
                            onChange={(e) => setDateFin(e.target.value)}
                            aria-label="Date de fin"
                            className={`w-full rounded-md border ${CONTOUR} bg-papier px-2 py-1.5 text-xs text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15`}
                          />
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-200">
                        <button
                          type="button"
                          onClick={() => { effacerFiltres(); setFiltresOuverts(false) }}
                          className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                        >
                          Tout effacer
                        </button>
                        <button
                          type="button"
                          onClick={() => setFiltresOuverts(false)}
                          className="rounded-md bg-action-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-action-700"
                        >
                          Appliquer
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Tri */}
              <div className={`flex items-center gap-1.5 rounded-lg border ${CONTOUR} bg-papier px-2 py-1.5 shadow-sm`}>
                <ArrowUpDown className="size-3.5 text-slate-400" />
                <select
                  value={tri}
                  onChange={(e) => setTri(e.target.value)}
                  className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none"
                >
                  {TRIS.map((t) => (
                    <option key={t.id} value={t.id}>{t.libelle}</option>
                  ))}
                </select>
              </div>

              {filtreActif && (
                <button
                  type="button"
                  onClick={effacerFiltres}
                  className="ml-auto flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                >
                  <X className="size-3.5" />
                  Effacer
                </button>
              )}
            </div>
          </div>
        </div>

        {/* ===== Contenu ===== */}
        <div
          ref={contenuRef}
          onScroll={(e) => setMontreRemonter(e.currentTarget.scrollTop > 600)}
          className="flex-1 overflow-y-auto overscroll-contain px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-6 md:px-8"
        >
          <div className="mx-auto max-w-[1600px]">
            {erreur && (
              <p className={`mb-4 rounded-xl px-4 py-3 text-sm sm:mb-6 ${ERREUR_BLOC}`} role="alert">
                {erreur}
              </p>
            )}

            {chargement && documents.length === 0 ? (
              <>
                {/* Mobile : squelette de lignes (premier chargement uniquement) */}
                <ul
                  aria-hidden="true"
                  className={`overflow-hidden rounded-2xl border ${CONTOUR} bg-papier sm:hidden`}
                >
                  {Array.from({ length: 7 }).map((_, i) => (
                    <li key={i} className="flex animate-pulse items-center gap-3 px-3 py-2.5">
                      <div className="size-12 shrink-0 rounded-xl bg-slate-200" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3.5 w-3/5 rounded bg-slate-200" />
                        <div className="h-3 w-2/5 rounded bg-slate-100" />
                      </div>
                    </li>
                  ))}
                </ul>
                {/* Grand écran : message centré */}
                <div className="hidden h-64 items-center justify-center gap-2 text-sm text-slate-500 sm:flex" role="status">
                  <Loader2 className="size-5 animate-spin text-blue-600" aria-hidden="true" />
                  Chargement des documents…
                </div>
              </>
            ) : documents.length === 0 ? (
              <div className="flex min-h-[300px] flex-col items-center justify-center px-6 text-center sm:min-h-[400px]">
                <div className="flex size-16 items-center justify-center rounded-full bg-slate-200 text-slate-500">
                  <FolderOpen className="size-8" aria-hidden="true" />
                </div>
                <p className="mt-4 text-base font-semibold text-slate-800">
                  {filtreActif ? 'Aucun document ne correspond' : 'Aucun document pour le moment'}
                </p>
                <p className="mt-1 max-w-sm text-sm text-slate-500">
                  {filtreActif
                    ? 'Essayez de modifier vos filtres ou votre recherche.'
                    : 'Les fichiers que vous partagez dans vos conversations apparaîtront ici.'}
                </p>
                {filtreActif && (
                  <button
                    type="button"
                    onClick={effacerFiltres}
                    className={`mt-4 inline-flex h-10 items-center gap-2 rounded-lg border ${CONTOUR} bg-papier px-4 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-100 ${FOCUS}`}
                  >
                    <X className="size-4" aria-hidden="true" />
                    Effacer les filtres
                  </button>
                )}
              </div>
            ) : (
              /* Pendant un refetch, on garde les résultats visibles (estompés) : pas de flash */
              <div
                aria-busy={chargement}
                className={`transition-opacity duration-200 ${chargement ? 'pointer-events-none opacity-40' : ''}`}
              >
                <p className="mb-2 flex items-center gap-2 px-1 text-xs font-medium text-slate-500 sm:mb-4 sm:px-0" aria-live="polite">
                  <span>
                    {documents.length}{peutPlus ? '+' : ''} document{documents.length > 1 ? 's' : ''} trouvé{documents.length > 1 ? 's' : ''}
                  </span>
                  {chargement && <Loader2 className="size-3.5 animate-spin text-action-600" aria-hidden="true" />}
                </p>

                {/* Mobile : groupes par date, en-têtes sticky */}
                <div className="space-y-4 sm:hidden">
                  {groupes.map((g) => (
                    <motion.section
                      key={g.libelle ?? 'tous'}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2 }}
                    >
                      {g.libelle && (
                        <h2 className="sticky top-0 z-[5] bg-slate-50/95 px-2 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 backdrop-blur">
                          {g.libelle}
                        </h2>
                      )}
                      <div className={`overflow-hidden rounded-2xl border ${CONTOUR} bg-papier`}>
                        {g.docs.map((d) => (
                          <RangeeDocument
                            key={d.reference_fichier}
                            d={d}
                            onOuvrir={() => ouvrirDocument(d)}
                            onActions={() => ouvrirActions(d)}
                          />
                        ))}
                      </div>
                    </motion.section>
                  ))}
                </div>

                {/* Grand écran : grille de cartes */}
                <div className="hidden sm:grid sm:grid-cols-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
                  {documents.map((d) => (
                    <CarteDocument
                      key={d.reference_fichier}
                      d={d}
                      telecharge={telecharge === d.reference_fichier}
                      onTelecharger={() => telecharger(d)}
                      onApercu={() => setApercuDocument(d)}
                    />
                  ))}
                </div>

                <div ref={sentinelleRef} className="h-4" />

                {chargementPlus && (
                  <div className="mt-4 flex items-center justify-center gap-2 text-sm text-slate-500">
                    <Loader2 className="size-4 animate-spin" />
                    Chargement…
                  </div>
                )}

                {!peutPlus && documents.length > 0 && (
                  <p className="mt-6 text-center text-xs text-slate-400 sm:mt-8">
                    — Fin des documents —
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ===== Bouton « remonter » (mobile) ===== */}
      <AnimatePresence>
        {montreRemonter && (
          <motion.button
            key="remonter"
            type="button"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            onClick={() => contenuRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label="Remonter en haut de la liste"
            className={`fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-40 flex size-11 items-center justify-center rounded-full bg-action-600 text-white shadow-lg shadow-action-600/30 sm:hidden ${FOCUS}`}
          >
            <ArrowUp className="size-5" aria-hidden="true" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* ===== Mobile : feuille « Trier et filtrer » (type + tri + période) ===== */}
      <FeuilleBasse ouvert={feuilleFiltres} onFermer={fermerFeuilleFiltres} titre="Trier et filtrer">
        <p id="libelle-type" className="px-1 pb-2 pt-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Type de fichier
        </p>
        <div role="group" aria-labelledby="libelle-type" className="grid grid-cols-3 gap-2">
          {CATEGORIES.map((c) => {
            const actif = categorie === c.id
            const Icone = c.icone
            return (
              <button
                key={c.id || 'tous'}
                type="button"
                onClick={() => setCategorie(c.id)}
                aria-pressed={actif}
                className={`flex h-16 flex-col items-center justify-center gap-1 rounded-xl border text-[11px] font-semibold transition ${FOCUS} ${
                  actif
                    ? 'border-action-600 bg-action-600/10 text-action-700 dark:bg-action-600/20 dark:text-action-300'
                    : `${CONTOUR} bg-papier text-slate-600 active:bg-slate-50`
                }`}
              >
                <Icone className="size-5" aria-hidden="true" />
                {c.libelle}
              </button>
            )
          })}
        </div>

        <p id="libelle-tri" className="px-1 pb-1 pt-4 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Trier par
        </p>
        <div role="radiogroup" aria-labelledby="libelle-tri">
          {TRIS.map((t) => {
            const actif = tri === t.id
            const Icone = t.icone
            return (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={actif}
                onClick={() => setTri(t.id)}
                className={CLASSES_ACTION_FEUILLE}
              >
                <Icone className="size-5 text-slate-500" aria-hidden="true" />
                <span className="flex-1">{t.libelle}</span>
                {actif && <Check className="size-5 text-action-600" aria-hidden="true" />}
              </button>
            )
          })}
        </div>

        <p className="px-1 pb-2 pt-4 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Période
        </p>
        <div className="flex gap-2 px-1 pb-3">
          {PERIODES_RAPIDES.map((p) => {
            const actif = dateDebut === ilYAJours(p.jours) && dateFin === ''
            return (
              <button
                key={p.jours}
                type="button"
                aria-pressed={actif}
                onClick={() => {
                  if (actif) { setDateDebut(''); setDateFin('') }
                  else appliquerPeriode(p.jours)
                }}
                className={`h-9 shrink-0 rounded-full border px-3.5 text-xs font-semibold transition ${FOCUS} ${
                  actif
                    ? 'border-action-600 bg-action-600 text-white'
                    : `${CONTOUR} bg-papier text-slate-600 active:bg-slate-50`
                }`}
              >
                {p.libelle}
              </button>
            )
          })}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1 block px-1 text-xs font-medium text-slate-500">Du</span>
            <input
              type="date"
              value={dateDebut}
              max={dateFin || undefined}
              onChange={(e) => setDateDebut(e.target.value)}
              className={`h-12 w-full rounded-xl border ${CONTOUR} bg-papier px-3 text-base text-slate-900 outline-none focus:border-action-500 focus:ring-4 focus:ring-action-500/15`}
            />
          </label>
          <label className="block">
            <span className="mb-1 block px-1 text-xs font-medium text-slate-500">Au</span>
            <input
              type="date"
              value={dateFin}
              min={dateDebut || undefined}
              onChange={(e) => setDateFin(e.target.value)}
              className={`h-12 w-full rounded-xl border ${CONTOUR} bg-papier px-3 text-base text-slate-900 outline-none focus:border-action-500 focus:ring-4 focus:ring-action-500/15`}
            />
          </label>
        </div>

        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={reinitialiserFiltresMobile}
            disabled={nbFiltresMobile === 0}
            className={`h-12 flex-1 rounded-xl border ${CONTOUR} bg-papier text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 ${FOCUS}`}
          >
            Réinitialiser
          </button>
          <button
            type="button"
            onClick={fermerFeuilleFiltres}
            className={`h-12 flex-1 rounded-xl bg-action-600 text-sm font-semibold text-white shadow-sm transition hover:bg-action-700 ${FOCUS}`}
          >
            Terminé
          </button>
        </div>
      </FeuilleBasse>

      {/* ===== Mobile : feuille d'actions d'un fichier ===== */}
      <FeuilleBasse ouvert={feuilleDocOuverte} onFermer={fermerFeuilleDoc} titre={feuilleDoc?.nom_original ?? ''}>
        {feuilleDoc && (
          <div className="pb-1">
            <p className="px-3 pb-2 text-xs text-slate-500">
              {auteurDe(feuilleDoc)} · {formaterDate(feuilleDoc.date_envoi)}
              {formaterTaille(tailleDe(feuilleDoc)) && ` · ${formaterTaille(tailleDe(feuilleDoc))}`}
            </p>

            {peutApercevoir(feuilleDoc) && (
              <button
                type="button"
                onClick={() => {
                  setFeuilleDocOuverte(false)
                  setApercuDocument(feuilleDoc)
                }}
                className={CLASSES_ACTION_FEUILLE}
              >
                <Eye className="size-5 text-slate-600" aria-hidden="true" />
                Aperçu
              </button>
            )}

            <button
              type="button"
              onClick={() => telechargerDepuisFeuille(feuilleDoc)}
              disabled={telecharge === feuilleDoc.reference_fichier}
              className={CLASSES_ACTION_FEUILLE}
            >
              {telecharge === feuilleDoc.reference_fichier ? (
                <Loader2 className="size-5 animate-spin text-slate-600" aria-hidden="true" />
              ) : (
                <Download className="size-5 text-slate-600" aria-hidden="true" />
              )}
              Télécharger
            </button>

            {PARTAGE_DISPO && (
              <button
                type="button"
                onClick={() => partager(feuilleDoc)}
                disabled={enPartage}
                className={CLASSES_ACTION_FEUILLE}
              >
                {enPartage ? (
                  <Loader2 className="size-5 animate-spin text-slate-600" aria-hidden="true" />
                ) : (
                  <Share2 className="size-5 text-slate-600" aria-hidden="true" />
                )}
                Partager
              </button>
            )}

            {feuilleDoc.conversation?.reference_conversation && (
              <Link
                to={`/conversations/${feuilleDoc.conversation.reference_conversation}`}
                onClick={fermerFeuilleDoc}
                className={CLASSES_ACTION_FEUILLE}
              >
                <MessageSquare className="size-5 text-slate-600" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">
                  Voir dans {feuilleDoc.conversation.titre ? `« ${feuilleDoc.conversation.titre} »` : 'la conversation'}
                </span>
              </Link>
            )}
          </div>
        )}
      </FeuilleBasse>

      {/* ===== Aperçu : plein écran mobile (swipe), modale grand écran ===== */}
      <AnimatePresence>
        {apercuDocument && (
          <div
            className="fixed inset-0 z-[100] flex flex-col sm:items-center sm:justify-center sm:p-8"
            role="dialog"
            aria-modal="true"
            aria-label={`Aperçu de ${apercuDocument.nom_original}`}
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setApercuDocument(null)}
              className="absolute inset-0 bg-black/90 backdrop-blur-sm sm:bg-black/85"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ type: 'spring', duration: 0.4 }}
              className="relative flex min-h-0 w-full flex-1 flex-col items-center sm:max-h-full sm:max-w-6xl sm:flex-none"
            >
              {/* Barre du haut (mobile) */}
              <div className="flex w-full shrink-0 items-center gap-1 bg-gradient-to-b from-black/60 to-transparent px-1 pb-1 pt-[max(0.25rem,env(safe-area-inset-top))] text-white sm:hidden">
                <button
                  type="button"
                  onClick={() => setApercuDocument(null)}
                  className="flex size-11 shrink-0 items-center justify-center rounded-full transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white"
                  aria-label="Fermer l'aperçu"
                >
                  <X className="size-6" aria-hidden="true" />
                </button>
                <div className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{apercuDocument.nom_original}</span>
                  {listeApercus.length > 1 && indexApercu >= 0 && (
                    <span className="block text-[11px] text-white/60">{indexApercu + 1} / {listeApercus.length}</span>
                  )}
                </div>
                {/* PDF : pas de swipe possible sur l'iframe → petites flèches */}
                {!estImageApercu && listeApercus.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => allerApercu(-1)}
                      disabled={indexApercu <= 0}
                      className="flex size-11 shrink-0 items-center justify-center rounded-full transition hover:bg-white/10 disabled:opacity-30"
                      aria-label="Document précédent"
                    >
                      <ChevronLeft className="size-5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => allerApercu(1)}
                      disabled={indexApercu >= listeApercus.length - 1}
                      className="flex size-11 shrink-0 items-center justify-center rounded-full transition hover:bg-white/10 disabled:opacity-30"
                      aria-label="Document suivant"
                    >
                      <ChevronRight className="size-5" aria-hidden="true" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => telecharger(apercuDocument)}
                  className="flex size-11 shrink-0 items-center justify-center rounded-full transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white"
                  aria-label="Télécharger"
                >
                  {telecharge === apercuDocument.reference_fichier ? (
                    <Loader2 className="size-5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="size-5" aria-hidden="true" />
                  )}
                </button>
              </div>

              {/* Bouton fermer (grand écran) */}
              <button
                type="button"
                onClick={() => setApercuDocument(null)}
                className="absolute -right-4 -top-12 hidden rounded-full bg-white/10 p-2 text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white sm:block"
                aria-label="Fermer l'aperçu"
              >
                <X className="size-6" />
              </button>

              {/* Flèches de navigation (grand écran) */}
              {listeApercus.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => allerApercu(-1)}
                    disabled={indexApercu <= 0}
                    className="absolute -left-16 top-1/2 hidden -translate-y-1/2 rounded-full bg-white/10 p-2 text-white transition hover:bg-white/20 disabled:opacity-30 sm:block"
                    aria-label="Document précédent"
                  >
                    <ChevronLeft className="size-6" />
                  </button>
                  <button
                    type="button"
                    onClick={() => allerApercu(1)}
                    disabled={indexApercu >= listeApercus.length - 1}
                    className="absolute -right-16 top-1/2 hidden -translate-y-1/2 rounded-full bg-white/10 p-2 text-white transition hover:bg-white/20 disabled:opacity-30 sm:block"
                    aria-label="Document suivant"
                  >
                    <ChevronRight className="size-6" />
                  </button>
                </>
              )}

              <div className="flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden sm:flex-none">
                {estImageApercu ? (
                  /* Image : swipe gauche/droite = naviguer, swipe bas = fermer */
                  <AnimatePresence mode="wait" initial={false} custom={directionApercu.current}>
                    <motion.div
                      key={apercuDocument.reference_fichier}
                      custom={directionApercu.current}
                      variants={VARIANTES_APERCU}
                      initial="entree"
                      animate="centre"
                      exit="sortie"
                      drag
                      dragDirectionLock
                      dragConstraints={{ top: 0, bottom: 0, left: 0, right: 0 }}
                      dragElastic={{ top: 0.05, bottom: 0.6, left: 0.4, right: 0.4 }}
                      onDragEnd={(_, info) => {
                        if (info.offset.y > 120 || info.velocity.y > 600) setApercuDocument(null)
                        else if (info.offset.x < -80 || info.velocity.x < -500) allerApercu(1)
                        else if (info.offset.x > 80 || info.velocity.x > 500) allerApercu(-1)
                      }}
                      className="flex max-h-full max-w-full touch-none items-center justify-center"
                    >
                      <img
                        src={apercuDocument.url_preview}
                        alt={apercuDocument.nom_original}
                        draggable={false}
                        className="max-h-[calc(100dvh-6rem)] max-w-full select-none object-contain sm:max-h-[80vh] sm:rounded-lg sm:shadow-2xl"
                      />
                    </motion.div>
                  </AnimatePresence>
                ) : pdfUrl ? (
                  <iframe
                    src={`${pdfUrl}#toolbar=0&navpanes=0&scrollbar=0`}
                    title={apercuDocument.nom_original}
                    className="h-full w-full bg-white sm:h-[80vh] sm:rounded-lg sm:shadow-2xl"
                  />
                ) : pdfErreur ? (
                  <div className="flex flex-col items-center gap-3 px-8 text-center text-white">
                    <FileText className="size-10 text-white/60" aria-hidden="true" />
                    <p className="text-sm font-medium">L'aperçu n'est pas disponible sur cet appareil.</p>
                    <button
                      type="button"
                      onClick={() => telecharger(apercuDocument)}
                      className="flex h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-slate-900 transition hover:bg-white/90"
                    >
                      {telecharge === apercuDocument.reference_fichier ? (
                        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Download className="size-4" aria-hidden="true" />
                      )}
                      Télécharger le fichier
                    </button>
                  </div>
                ) : (
                  <div className="flex h-64 items-center justify-center gap-2 px-8 text-white sm:rounded-lg sm:bg-white/10" role="status">
                    <Loader2 className="size-5 animate-spin" aria-hidden="true" />
                    Chargement de l'aperçu…
                  </div>
                )}
              </div>

              {/* Barre du bas (grand écran) */}
              <div className="mt-4 hidden w-full items-center justify-between rounded-lg bg-white/10 px-4 py-3 text-sm text-white backdrop-blur sm:flex">
                <span className="truncate font-medium">{apercuDocument.nom_original}</span>
                <div className="ml-4 flex shrink-0 items-center gap-3">
                  {listeApercus.length > 1 && indexApercu >= 0 && (
                    <span className="text-xs text-white/60">{indexApercu + 1} / {listeApercus.length}</span>
                  )}
                  <button
                    type="button"
                    onClick={() => telecharger(apercuDocument)}
                    className="flex shrink-0 items-center gap-2 rounded-md bg-white/20 px-3 py-1.5 text-xs font-semibold transition hover:bg-white/30"
                  >
                    <Download className="size-3.5" />
                    Télécharger
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </MotionConfig>
  )
}

/* ============================================================
   Rangée d'un document (mobile)
   Toute la rangée ouvre le fichier, ⋮ ouvre les actions.
   Séparateur « inset » façon iOS (démarre après la vignette).
   ============================================================ */
function RangeeDocument({ d, onOuvrir, onActions }) {
  const [erreurImage, setErreurImage] = useState(false)

  const cat = categorieDe(d.nom_original)
  const style = STYLES[cat]
  const Icone = style.icone
  const afficheImage = d.type_mime?.startsWith('image/') && !!d.url_preview && !erreurImage
  const apercevable = peutApercevoir(d)
  const nouveau = estRecent(d.date_envoi)
  const taille = formaterTaille(tailleDe(d))

  return (
    <div className="group relative isolate flex items-center gap-3 px-3 py-2.5 transition-colors active:bg-slate-100/60 after:absolute after:bottom-0 after:left-[4.5rem] after:right-0 after:h-px after:bg-slate-100 last:after:hidden dark:after:bg-slate-200">
      <button
        type="button"
        onClick={onOuvrir}
        aria-label={apercevable ? `Aperçu de ${d.nom_original}` : `Actions pour ${d.nom_original}`}
        className={`absolute inset-0 z-0 ${FOCUS} focus-visible:-outline-offset-2`}
      />

      {/* Vignette */}
      <div className="relative size-12 shrink-0 overflow-hidden rounded-xl bg-slate-100">
        {afficheImage ? (
          <img
            src={d.url_preview}
            alt=""
            loading="lazy"
            onError={() => setErreurImage(true)}
            className="absolute inset-0 size-full object-cover"
          />
        ) : (
          <div className={`flex size-full items-center justify-center ${style.classes}`}>
            <Icone className="size-6" aria-hidden="true" />
          </div>
        )}
      </div>

      {/* Texte */}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold text-slate-900" title={d.nom_original}>
          {nouveau && (
            <>
              <span className="mr-1.5 inline-block size-2 rounded-full bg-mangue-500 align-middle" aria-hidden="true" />
              <span className="sr-only">Nouveau : </span>
            </>
          )}
          {d.nom_original}
        </p>
        <p className="mt-0.5 flex items-baseline gap-1.5 text-xs text-slate-500">
          <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide text-slate-400">{style.label}</span>
          {taille && <span className="shrink-0 tabular-nums">· {taille}</span>}
          <span className="min-w-0 truncate">· {auteurDe(d)}</span>
          <span className="ml-auto shrink-0 tabular-nums">{formaterDateCourte(d.date_envoi)}</span>
        </p>
      </div>

      {/* Actions du fichier */}
      <button
        type="button"
        onClick={onActions}
        aria-label={`Actions pour ${d.nom_original}`}
        aria-haspopup="dialog"
        className={`relative z-10 -mr-1 flex size-11 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 active:bg-slate-100 ${FOCUS}`}
      >
        <MoreVertical className="size-5" aria-hidden="true" />
      </button>
    </div>
  )
}

/* ============================================================
   Carte d'un document (grand écran), actions au survol
   ============================================================ */
function CarteDocument({ d, telecharge, onTelecharger, onApercu }) {
  const [erreurImage, setErreurImage] = useState(false)

  const cat = categorieDe(d.nom_original)
  const style = STYLES[cat]
  const Icone = style.icone
  const afficheImage = d.type_mime?.startsWith('image/') && !!d.url_preview && !erreurImage
  const apercevable = peutApercevoir(d)
  const nouveau = estRecent(d.date_envoi)
  const taille = formaterTaille(tailleDe(d))

  return (
    <div className="group relative flex min-h-[260px] flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-papier shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-blue-500/30 hover:shadow-lg dark:border-slate-300 dark:hover:shadow-black/40">
      {/* Vignette */}
      <div className="relative h-[120px] w-full shrink-0 overflow-hidden bg-slate-100">
        {afficheImage ? (
          <img
            src={d.url_preview}
            alt={d.nom_original}
            loading="lazy"
            onError={() => setErreurImage(true)}
            className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex size-full items-center justify-center">
            <div className={`flex size-12 items-center justify-center rounded-xl border border-white/50 shadow-sm ${style.classes}`}>
              <Icone className="size-6" aria-hidden="true" />
            </div>
          </div>
        )}

        {nouveau && (
          <span className="absolute left-2 top-2 rounded-full bg-mangue-500 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white shadow-md">
            Nouveau
          </span>
        )}

        {/* Actions au survol ou au clavier */}
        <div className="absolute right-1.5 top-1.5 flex flex-col gap-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
          {apercevable && (
            <button
              type="button"
              onClick={onApercu}
              title="Aperçu"
              aria-label={`Aperçu de ${d.nom_original}`}
              className="rounded-md bg-black/60 p-1.5 text-white backdrop-blur transition hover:bg-black/80"
            >
              <Eye className="size-3.5" />
            </button>
          )}
          {d.conversation?.reference_conversation && (
            <Link
              to={`/conversations/${d.conversation.reference_conversation}`}
              title="Voir dans la conversation"
              aria-label="Voir dans la conversation"
              className="rounded-md bg-black/60 p-1.5 text-white backdrop-blur transition hover:bg-black/80"
            >
              <ExternalLink className="size-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* Texte */}
      <div className="flex flex-1 flex-col justify-between p-3">
        <div>
          <div className="flex items-start justify-between gap-2">
            <p className="line-clamp-2 text-[13px] font-bold leading-tight text-slate-900" title={d.nom_original}>
              {d.nom_original}
            </p>
            <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600">
              {style.label}
            </span>
          </div>
          <p className="mt-1.5 truncate text-[11px] text-slate-500">
            <strong className="font-semibold text-slate-700">{auteurDe(d)}</strong>
            {' · '}{formaterDate(d.date_envoi)}
            {taille && ` · ${taille}`}
          </p>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
          {d.conversation?.titre ? (
            <span className="flex max-w-[45%] items-center gap-1.5 truncate text-[11px] font-medium text-slate-500">
              <MessageSquare className="size-3.5 shrink-0 text-slate-400" />
              <span className="truncate">{d.conversation.titre}</span>
            </span>
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={onTelecharger}
            disabled={telecharge}
            className="flex items-center gap-1.5 rounded-lg bg-blue-50 px-2.5 py-1.5 text-[11px] font-bold text-blue-600 transition-colors hover:bg-action-600 hover:text-white disabled:opacity-50"
          >
            {telecharge ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
            Télécharger
          </button>
        </div>
      </div>
    </div>
  )
}

/* ============================================================
   Feuille qui monte du bas (mobile)
   Drag-to-dismiss depuis la poignée, verrou de scroll,
   focus piégé + rendu au déclencheur, Échap.
   ============================================================ */
const CLASSES_ACTION_FEUILLE =
  `flex h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] font-medium text-slate-900 transition hover:bg-slate-100 active:bg-slate-100 disabled:opacity-50 ${FOCUS}`

function FeuilleBasse({ ouvert, onFermer, titre, children }) {
  const feuille = useRef(null)
  const controles = useDragControls()

  useEffect(() => {
    if (!ouvert) return undefined
    const declencheur = document.activeElement
    const overflowInitial = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function surTouche(e) {
      if (e.key === 'Escape') { onFermer(); return }
      if (e.key === 'Tab' && feuille.current) {
        const focusables = feuille.current.querySelectorAll(
          'button:not([disabled]), a[href], input:not([disabled]), select, [tabindex]:not([tabindex="-1"])'
        )
        if (focusables.length === 0) return
        const premier = focusables[0]
        const dernier = focusables[focusables.length - 1]
        if (e.shiftKey && document.activeElement === premier) { e.preventDefault(); dernier.focus() }
        else if (!e.shiftKey && document.activeElement === dernier) { e.preventDefault(); premier.focus() }
      }
    }
    document.addEventListener('keydown', surTouche)
    const id = requestAnimationFrame(() => feuille.current?.querySelector('button, a, input')?.focus())

    return () => {
      document.body.style.overflow = overflowInitial
      document.removeEventListener('keydown', surTouche)
      cancelAnimationFrame(id)
      if (declencheur instanceof HTMLElement) declencheur.focus()
    }
  }, [ouvert, onFermer])

  return (
    <AnimatePresence>
      {ouvert && (
        <>
          <motion.div
            key="voile"
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onFermer}
            className="fixed inset-0 z-[90] bg-black/50 sm:hidden"
          />
          <motion.div
            key="feuille"
            ref={feuille}
            role="dialog"
            aria-modal="true"
            aria-label={titre}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
            drag="y"
            dragListener={false}
            dragControls={controles}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.5 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 100 || info.velocity.y > 500) onFermer()
            }}
            className="fixed inset-x-0 bottom-0 z-[95] flex max-h-[85dvh] flex-col rounded-t-3xl bg-papier shadow-2xl sm:hidden"
          >
            {/* Poignée + titre : zone de drag (touch-none pour capter le geste) */}
            <div
              onPointerDown={(e) => controles.start(e)}
              className="shrink-0 cursor-grab touch-none active:cursor-grabbing"
            >
              <div className="mx-auto mb-1 mt-2 h-1 w-10 rounded-full bg-slate-300" aria-hidden="true" />
              <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-1">
                <h2 className="min-w-0 flex-1 truncate text-base font-bold text-slate-900">{titre}</h2>
                <button
                  type="button"
                  onClick={onFermer}
                  aria-label="Fermer"
                  className={`flex size-10 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 ${FOCUS}`}
                >
                  <X className="size-5" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="overflow-y-auto overscroll-contain px-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {children}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
