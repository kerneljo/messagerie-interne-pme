import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
// ⚠️ Reprends ici le même import d'Echo que dans conversationTempsReel.js
import echo from '../echo'
import {
  afficherNotificationSysteme,
  installerDeblocageAudio,
  jouerSon,
} from '../sonNotification'

/** Types qui méritent un son. Les autres (information, réaction) restent silencieuses. */
const TYPES_SONORES = new Set(['mention', 'message'])

/**
 * L'utilisateur regarde-t-il déjà cette conversation ?
 * Onglet visible + fenêtre au premier plan + conversation ouverte.
 */
function conversationDejaVue(notification, pathname) {
  const vue = document.visibilityState === 'visible' && document.hasFocus()
  return vue && pathname === `/conversations/${notification.reference_conversation}`
}

/**
 * Écoute le canal privé de l'utilisateur et réagit à chaque nouvelle notification.
 *
 * @param {object}   options
 * @param {number}   options.matricule  matricule de l'utilisateur connecté
 * @param {function} options.onNouvelle appelée pour chaque notification reçue
 *                                      (mettre à jour badge / liste / compteur)
 */
export default function useNotificationsTempsReel({ matricule, onNouvelle }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()

  // Valeurs lues dans le callback sans réabonner le canal à chaque navigation
  const pathnameRef = useRef(pathname)
  const onNouvelleRef = useRef(onNouvelle)
  const navigateRef = useRef(navigate)
  useEffect(() => { pathnameRef.current = pathname }, [pathname])
  useEffect(() => { onNouvelleRef.current = onNouvelle }, [onNouvelle])
  useEffect(() => { navigateRef.current = navigate }, [navigate])

  useEffect(() => {
    if (!matricule) return undefined

    installerDeblocageAudio()

    const nomCanal = `utilisateur.${matricule}`
    echo.private(nomCanal).listen('.notification.creee', (n) => {
      // 1. Toujours mettre à jour l'interface (badge, liste)
      onNouvelleRef.current?.(n)
      window.dispatchEvent(new CustomEvent('notification:nouvelle', { detail: n }))

      // 2. Son et alerte seulement si l'utilisateur n'est pas déjà dessus.
      //    Une notification "regroupée" (mise à jour d'une existante) reste silencieuse.
      if (n.regroupee) return
      if (!TYPES_SONORES.has(n.type)) return
      if (conversationDejaVue(n, pathnameRef.current)) return

      jouerSon()

      // 3. Onglet en arrière-plan : notification du système
      if (document.visibilityState === 'hidden') {
        afficherNotificationSysteme({
          titre: n.type === 'mention' ? 'Vous avez été mentionné' : 'Nouveau message',
          corps: n.extrait,
          etiquette: `conversation-${n.reference_conversation}`,
          onClic: () => navigateRef.current(`/conversations/${n.reference_conversation}`),
        })
      }
    })

    return () => echo.leave(nomCanal)
  }, [matricule])
}
