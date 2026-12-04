import { useAuth } from '../AuthContext'
import useNotificationsTempsReel from '../hooks/useNotificationsTempsReel'

/**
 * N'affiche rien : branche l'écoute temps réel des notifications (son,
 * notification système, mise à jour de la page Notifications).
 * À monter UNE SEULE FOIS, dans la partie connectée de l'application,
 * à l'intérieur du <BrowserRouter>.
 */
export default function NotificationsTempsReel() {
  const { utilisateur } = useAuth()

  useNotificationsTempsReel({ matricule: utilisateur?.matricule })

  return null
}
