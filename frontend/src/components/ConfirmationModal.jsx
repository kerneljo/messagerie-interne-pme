import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { AlertTriangle, Info, Loader2, X } from 'lucide-react'

/* Les rouges ne sont pas redéfinis par le thème sombre : on fixe donc leur variante sombre ici.
   Le bleu et action-* suivent déjà le thème. */
const STYLES = {
  danger: {
    icone: 'bg-red-100 text-red-600 dark:bg-red-500/20 dark:text-red-300',
    bouton: 'bg-red-600 hover:bg-red-700 focus-visible:outline-red-600',
    symbole: AlertTriangle,
  },
  primary: {
    icone: 'bg-blue-100 text-blue-700',
    bouton: 'bg-action-600 hover:bg-action-700 focus-visible:outline-action-600',
    symbole: Info,
  },
}

export default function ConfirmationModal({
  ouvert,
  onFermer,
  onConfirmer,
  titre = 'Confirmer l\'action',
  message,
  texteConfirmer = 'Confirmer',
  texteAnnuler = 'Annuler',
  variant = 'danger',
  enCours = false,
}) {
  const reduit = useReducedMotion()
  const idTitre = useId()
  const idMessage = useId()
  const boutonAnnuler = useRef(null)
  const boutonConfirmer = useRef(null)
  const precedent = useRef(null)

  // « default » est accepté comme synonyme de « primary »
  const styles = STYLES[variant] ?? (variant === 'default' ? STYLES.primary : STYLES.danger)
  const Symbole = styles.symbole

  // Échap ferme, sauf pendant une action en cours
  useEffect(() => {
    if (!ouvert) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape' && !enCours) {
        e.stopPropagation()
        onFermer()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [ouvert, enCours, onFermer])

  // La page ne défile plus derrière la boîte
  useEffect(() => {
    if (!ouvert) return undefined
    const ancien = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ancien
    }
  }, [ouvert])

  // Focus à l'ouverture (sur « Annuler » si l'action est destructive), puis retour au déclencheur
  useEffect(() => {
    if (!ouvert) return undefined
    precedent.current = document.activeElement
    const cible = variant === 'danger' ? boutonAnnuler : boutonConfirmer
    const raf = requestAnimationFrame(() => cible.current?.focus())
    return () => {
      cancelAnimationFrame(raf)
      precedent.current?.focus?.()
    }
  }, [ouvert, variant])

  // Tab reste dans la boîte
  function surToucheDialogue(e) {
    if (e.key !== 'Tab') return
    const focalisables = [...e.currentTarget.querySelectorAll('button:not(:disabled)')]
    if (focalisables.length === 0) {
      e.preventDefault()
      return
    }
    const premier = focalisables[0]
    const dernier = focalisables[focalisables.length - 1]
    if (e.shiftKey && document.activeElement === premier) {
      e.preventDefault()
      dernier.focus()
    } else if (!e.shiftKey && document.activeElement === dernier) {
      e.preventDefault()
      premier.focus()
    }
  }

  // Rendue dans document.body : les parents d'une bulle sont animés (transform) ou masqués
  // (mask-image), ce qui coupait ou décalait une boîte « fixed » rendue à l'intérieur.
  return createPortal(
    <AnimatePresence>
      {ouvert && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduit ? 0.01 : 0.15 }}
          className="fixed inset-0 z-250 flex items-center justify-center p-4"
        >
          {/* Voile : bg-black (et non slate-900, qui s'inverse en mode sombre) */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-black/50 sm:backdrop-blur-sm"
            onClick={() => !enCours && onFermer()}
          />
          <motion.div
            initial={reduit ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduit ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: reduit ? 0.01 : 0.2, ease: [0.4, 0, 0.2, 1] }}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={idTitre}
            aria-describedby={message ? idMessage : undefined}
            onKeyDown={surToucheDialogue}
            className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-slate-200/60 bg-papier shadow-2xl"
          >
            <div className="flex items-start gap-4 border-b border-slate-200 px-6 py-4">
              <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${styles.icone}`}>
                <Symbole className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1 self-center">
                <h3 id={idTitre} className="text-base font-bold text-slate-900">{titre}</h3>
              </div>
              <button
                type="button"
                onClick={onFermer}
                disabled={enCours}
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-600 disabled:opacity-50"
                aria-label="Fermer"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            <div className="px-6 py-5">
              {message && (
                <p id={idMessage} className="text-sm leading-relaxed text-slate-600">{message}</p>
              )}

              <div className="mt-6 flex justify-end gap-2">
                <button
                  ref={boutonAnnuler}
                  type="button"
                  onClick={onFermer}
                  disabled={enCours}
                  className="h-10 rounded-lg border border-slate-200 bg-papier px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-600 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {texteAnnuler}
                </button>
                <button
                  ref={boutonConfirmer}
                  type="button"
                  onClick={onConfirmer}
                  disabled={enCours}
                  className={`flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${styles.bouton}`}
                >
                  {enCours && <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
                  {texteConfirmer}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  )
}
