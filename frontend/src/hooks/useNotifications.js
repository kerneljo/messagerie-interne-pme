import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../api'

const EVENEMENT_BADGES = 'fulmar:badges'
const INTERVALLE = 60_000
const DELAI_MIN = 10_000

export default function useNotifications(actif, pathname) {
  const [liste, setListe] = useState([])
  const dernier = useRef(0)

  const charger = useCallback(async (force = false) => {
    if (document.visibilityState !== 'visible') return
    if (!force && Date.now() - dernier.current < DELAI_MIN) return
    dernier.current = Date.now()
    try {
      const { data } = await api.get('/api/notifications')
      setListe(Array.isArray(data) ? data : (data?.data ?? []))
    } catch {
      /* on garde la liste précédente */
    }
  }, [])

  useEffect(() => {
    if (!actif) return undefined
    charger()
    const timer = setInterval(() => charger(true), INTERVALLE)
    const surRetour = () => charger()
    const surDemande = () => charger(true)
    document.addEventListener('visibilitychange', surRetour)
    window.addEventListener(EVENEMENT_BADGES, surDemande)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', surRetour)
      window.removeEventListener(EVENEMENT_BADGES, surDemande)
    }
  }, [actif, charger])

  useEffect(() => {
    if (actif) charger()
  }, [actif, pathname, charger])

  const nonLues = liste.filter((n) => !n.est_lue)
  return {
    recentes: liste.slice(0, 5),
    nombre: nonLues.length,
    urgent: false,
  }
}
