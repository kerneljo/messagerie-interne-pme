import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { FileText, Image as IconeImage, Paperclip, SendHorizontal, Smile, X } from 'lucide-react'
import { tailleLisible } from '../utils'
import EmojiPicker, { LARGEUR_PICKER, HAUTEUR_PICKER } from './EmojiPicker'

export const TYPES_ACCEPTES = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.txt,.csv,.png,.jpg,.jpeg,.gif,.webp'
const EXTENSIONS = new Set(TYPES_ACCEPTES.split(',').map((e) => e.slice(1)))
const EXTENSIONS_IMAGE = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp'])
export const MAX_FICHIERS = 5
export const MAX_OCTETS = 10 * 1024 * 1024
export const MAX_CARACTERES = 5000
const HAUTEUR_MAX_TEXTAREA = 160

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-600'

function extension(nom) {
  return nom.includes('.') ? nom.split('.').pop().toLowerCase() : ''
}

function IconeFichier({ nom }) {
  return EXTENSIONS_IMAGE.has(extension(nom))
    ? <IconeImage className="size-3.5" aria-hidden="true" />
    : <FileText className="size-3.5" aria-hidden="true" />
}

export default function ZoneSaisie({
  texte,
  onTexte,
  fichiers,
  onFichiers,
  onEnvoyer,
  onErreur,
  onFrappe,
  placeholder = 'Écrivez un message…',
  ariaLabel = 'Message',
  hauteurMin = 36,
  afficherEnvoi = true,
  peutEnvoyer = true,
  envoiSansContenu = false,
  libelleEnvoi = 'Envoyer',
  envoi = false,
}) {
  const textareaRef = useRef(null)
  const boutonEmojiRef = useRef(null)
  const pickerWrapperRef = useRef(null)
  const [survol, setSurvol] = useState(false)
  const [pickerOuvert, setPickerOuvert] = useState(false)
  const [pickerCoords, setPickerCoords] = useState({ top: 0, left: 0 })

  // Détection tactile réactive
  const [estTactile, setEstTactile] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
  )

  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)')
    const surChangement = (e) => setEstTactile(e.matches)
    mq.addEventListener('change', surChangement)
    return () => mq.removeEventListener('change', surChangement)
  }, [])

  // Hauteur automatique
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, HAUTEUR_MAX_TEXTAREA)}px`
  }, [texte])

  // Fermeture du picker au scroll
  useEffect(() => {
    if (!pickerOuvert) return undefined
    const surScroll = (e) => {
      if (pickerWrapperRef.current?.contains(e.target)) return
      setPickerOuvert(false)
    }
    const surRedimension = () => setPickerOuvert(false)
    window.addEventListener('scroll', surScroll, true)
    window.addEventListener('resize', surRedimension)
    return () => {
      window.removeEventListener('scroll', surScroll, true)
      window.removeEventListener('resize', surRedimension)
    }
  }, [pickerOuvert])

  function ajouter(liste) {
    if (liste.length === 0) return
    const total = [...fichiers, ...liste]
    if (total.length > MAX_FICHIERS) {
      onErreur?.(`${MAX_FICHIERS} fichiers maximum par message.`)
      return
    }
    const interdit = liste.find((f) => !EXTENSIONS.has(extension(f.name)))
    if (interdit) {
      onErreur?.(`Format non accepté : ${interdit.name}`)
      return
    }
    const trop = total.find((f) => f.size > MAX_OCTETS)
    if (trop) {
      onErreur?.(`${trop.name} dépasse 10 Mo.`)
      return
    }
    onErreur?.('')
    onFichiers(total)
  }

  function surChoixFichiers(e) {
    const choisis = Array.from(e.target.files)
    e.target.value = ''
    ajouter(choisis)
  }

  function surDepot(e) {
    e.preventDefault()
    setSurvol(false)
    ajouter(Array.from(e.dataTransfer.files))
  }

  function surColler(e) {
    const colles = Array.from(e.clipboardData?.files ?? [])
    if (colles.length > 0) {
      e.preventDefault()
      ajouter(colles)
    }
  }

  function surTouche(e) {
    if (e.key !== 'Enter' || e.nativeEvent?.isComposing) return
    if (estTactile) return
    if (e.shiftKey) return
    e.preventDefault()
    onEnvoyer?.()
  }

  function surFocus() {
    if (!estTactile) return
    window.setTimeout(() => {
      textareaRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }, 250)
  }

  function basculerPicker() {
    if (pickerOuvert) {
      setPickerOuvert(false)
      return
    }
    const rect = boutonEmojiRef.current?.getBoundingClientRect()
    if (!rect) return
    let top = rect.top >= HAUTEUR_PICKER + 16 ? rect.top - HAUTEUR_PICKER - 8 : rect.bottom + 8
    top = Math.max(8, Math.min(top, window.innerHeight - HAUTEUR_PICKER - 8))
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - LARGEUR_PICKER - 8))
    setPickerCoords({ top, left })
    setPickerOuvert(true)
  }

  function insererEmoji(emoji) {
    const el = textareaRef.current
    const debut = el?.selectionStart ?? texte.length
    const fin = el?.selectionEnd ?? texte.length
    const nouveau = texte.slice(0, debut) + emoji + texte.slice(fin)
    if (nouveau.length > MAX_CARACTERES) return
    onTexte(nouveau)
    onFrappe?.()
    requestAnimationFrame(() => {
      el?.focus()
      const position = debut + emoji.length
      el?.setSelectionRange(position, position)
    })
  }

  const actif =
    peutEnvoyer && !envoi && (envoiSansContenu || texte.trim() !== '' || fichiers.length > 0)
  const compteurVisible = texte.length > MAX_CARACTERES * 0.85

  return (
    <div className="flex items-end gap-2">
      {/* Zone de saisie principale */}
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setSurvol(true)
        }}
        onDragLeave={() => setSurvol(false)}
        onDrop={surDepot}
        className={`relative flex-1 rounded-[22px] border bg-papier shadow-md transition-all ${
          survol
            ? 'border-action-500 ring-2 ring-action-500/20'
            : 'border-slate-300 ring-1 ring-slate-900/5 shadow-slate-900/5 focus-within:border-action-500 focus-within:ring-2 focus-within:ring-action-500/20 dark:border-slate-600 dark:ring-white/10 dark:shadow-black/30 dark:focus-within:border-action-500'
        }`}
      >
        {/* Pièces jointes */}
        <AnimatePresence initial={false}>
          {fichiers.length > 0 && (
            <motion.ul
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden border-b border-slate-200 dark:border-slate-700"
            >
              <div className="flex flex-wrap gap-1.5 px-3 pb-2 pt-2.5">
                {fichiers.map((f, i) => (
                  <motion.li
                    key={`${f.name}-${i}`}
                    layout
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                  >
                    <span className="flex items-center gap-1.5 rounded-lg bg-slate-100 py-1 pl-2 pr-1 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      <IconeFichier nom={f.name} />
                      <span className="max-w-[140px] truncate font-medium sm:max-w-[220px]">{f.name}</span>
                      <span className="text-slate-500 dark:text-slate-400">{tailleLisible(f.size)}</span>
                      <button
                        type="button"
                        onClick={() => onFichiers(fichiers.filter((_, j) => j !== i))}
                        className="ml-0.5 rounded-md p-1 text-slate-500 transition-colors hover:bg-slate-200 hover:text-red-600 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-red-400"
                        aria-label={`Retirer ${f.name}`}
                      >
                        <X className="size-3.5" aria-hidden="true" />
                      </button>
                    </span>
                  </motion.li>
                ))}
              </div>
            </motion.ul>
          )}
        </AnimatePresence>

        {/* Ligne : outils + champ (sans bouton envoi sur mobile) */}
        <div className="flex items-end gap-0.5 px-1.5 py-1.5 sm:px-2 sm:py-2">
          <label
            className={`flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 ${FOCUS}`}
            title="Joindre un fichier"
          >
            <Paperclip className="size-[18px]" aria-hidden="true" />
            <span className="sr-only">Joindre un fichier</span>
            <input type="file" multiple accept={TYPES_ACCEPTES} onChange={surChoixFichiers} hidden />
          </label>

          {/* Emoji : uniquement sur desktop */}
          {!estTactile && (
            <button
              ref={boutonEmojiRef}
              type="button"
              onClick={basculerPicker}
              aria-expanded={pickerOuvert}
              title="Emojis"
              aria-label="Ouvrir le sélecteur d'emojis"
              className={`flex size-9 shrink-0 items-center justify-center rounded-full transition-colors ${FOCUS} ${
                pickerOuvert
                  ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Smile className="size-[18px]" aria-hidden="true" />
            </button>
          )}

          <textarea
            ref={textareaRef}
            value={texte}
            onChange={(e) => {
              onTexte(e.target.value)
              onFrappe?.()
            }}
            onKeyDown={surTouche}
            onPaste={surColler}
            onFocus={surFocus}
            placeholder={placeholder}
            aria-label={ariaLabel}
            readOnly={envoi}
            rows={1}
            maxLength={MAX_CARACTERES}
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="sentences"
            enterKeyHint={estTactile ? 'enter' : 'send'}
            style={{ minHeight: hauteurMin, maxHeight: HAUTEUR_MAX_TEXTAREA }}
            className="defilement-fin flex-1 resize-none overflow-y-auto bg-transparent px-2 py-1.5 text-base leading-6 text-slate-900 caret-action-600 placeholder-slate-500 focus:outline-none sm:text-[15px] dark:text-white dark:placeholder-slate-400"
          />

          {compteurVisible && (
            <span
              className="mb-2 shrink-0 text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400"
              aria-live="polite"
            >
              {texte.length}/{MAX_CARACTERES}
            </span>
          )}

          {/* Bouton envoi : uniquement sur desktop (à l'intérieur) */}
          {!estTactile && afficherEnvoi && (
            <button
              type="button"
              onClick={onEnvoyer}
              disabled={!actif}
              title={libelleEnvoi}
              aria-label={libelleEnvoi}
              className={`flex size-9 shrink-0 items-center justify-center rounded-full transition-all ${FOCUS} ${
                envoi
                  ? 'bg-action-600 text-white shadow-sm cursor-wait'
                  : actif
                    ? 'bg-action-600 text-white shadow-sm hover:bg-action-700 active:scale-95'
                    : 'bg-action-600/50 text-white/70 cursor-not-allowed'
              }`}
            >
              {envoi ? (
                <span
                  className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
                  role="status"
                  aria-label="Envoi en cours"
                />
              ) : (
                <SendHorizontal className="size-[18px]" aria-hidden="true" />
              )}
            </button>
          )}
        </div>

        {/* Voile de dépôt */}
        <AnimatePresence>
          {survol && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-[22px] bg-action-600/10 backdrop-blur-[2px] dark:bg-action-600/20"
            >
              <p className="rounded-full bg-papier px-4 py-1.5 text-sm font-semibold text-action-700 shadow-sm dark:bg-slate-800 dark:text-action-500">
                Déposez vos fichiers ici
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Sélecteur d'emojis (desktop uniquement) */}
        {!estTactile && pickerOuvert &&
          createPortal(
            <div
              className="fixed inset-0 z-[100]"
              data-ignorer-clic-exterieur
              onClick={() => setPickerOuvert(false)}
            >
              <div
                ref={pickerWrapperRef}
                className="absolute"
                style={{ top: pickerCoords.top, left: pickerCoords.left }}
                onClick={(e) => e.stopPropagation()}
              >
                <EmojiPicker onSelection={insererEmoji} onFermer={() => setPickerOuvert(false)} />
              </div>
            </div>,
            document.body
          )}
      </div>

      {/* Bouton envoi : à l'extérieur sur mobile */}
      {estTactile && afficherEnvoi && (
        <button
          type="button"
          onClick={onEnvoyer}
          disabled={!actif}
          title={libelleEnvoi}
          aria-label={libelleEnvoi}
          className={`flex size-11 shrink-0 items-center justify-center rounded-full transition-all ${FOCUS} ${
            envoi
              ? 'bg-action-600 text-white shadow-lg cursor-wait'
              : actif
                ? 'bg-action-600 text-white shadow-lg hover:bg-action-700 active:scale-95'
                : 'bg-action-600/50 text-white/70 cursor-not-allowed'
          }`}
        >
          {envoi ? (
            <span
              className="size-5 animate-spin rounded-full border-2 border-white/40 border-t-white"
              role="status"
              aria-label="Envoi en cours"
            />
          ) : (
            <SendHorizontal className="size-5" aria-hidden="true" />
          )}
        </button>
      )}
    </div>
  )
}