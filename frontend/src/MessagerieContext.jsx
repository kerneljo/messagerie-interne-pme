import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import api from './api'
import usePolling from './usePolling'
import { useAuth } from './AuthContext'

const Contexte = createContext(null)

export function MessagerieProvider({ children }) {
  const { utilisateur } = useAuth()
  const [conversations, setConversations] = useState([])
  const [pret, setPret] = useState(false)

  // ---------------------------------------------------------
  // 1. Chargement des données (API)
  // ---------------------------------------------------------
  const recharger = useCallback(async () => {
    try {
      const [conversationsRes, canauxRes] = await Promise.allSettled([
        api.get('/api/conversations'),
        api.get('/api/canaux/mes-canaux'),
      ])

      const convs =
        conversationsRes.status === 'fulfilled'
          ? (Array.isArray(conversationsRes.value.data)
              ? conversationsRes.value.data
              : (conversationsRes.value.data.conversations ?? []))
          : []

      const canaux =
        canauxRes.status === 'fulfilled'
          ? (canauxRes.value.data.canaux ?? [])
          : []

      const canauxNormalises = canaux.map((c) => ({
        reference_conversation: c.reference_conversation,
        type: 'CANAL',
        titre: c.identifiant_canal,
        identifiant_canal: c.identifiant_canal,
        description_canal: c.description_canal,
        emoji_canal: c.emoji_canal ?? '#',
        participants: c.participants ?? [],
        nb_membres: c.nb_membres ?? c.participants?.length ?? 0,
        non_lus: c.non_lus ?? 0,
        date_derniere_activite: c.date_derniere_activite,
      }))

      const map = new Map()
      ;[...convs, ...canauxNormalises].forEach((c) => {
        map.set(c.reference_conversation, c)
      })
      setConversations(Array.from(map.values()))
    } catch (e) {
      console.error('[MessagerieContext] Erreur de chargement:', e)
    } finally {
      setPret(true)
    }
  }, [])

  // ---------------------------------------------------------
  // 2. Polling de secours (toutes les 60s)
  // ---------------------------------------------------------
  usePolling(recharger, 60000)

  // ---------------------------------------------------------
  // 3. Écoute du WebSocket en temps réel (Echo)
  // ---------------------------------------------------------
  useEffect(() => {
    if (!utilisateur?.matricule || typeof window === 'undefined' || !window.Echo) return

    const canalUtilisateur = window.Echo.private(`utilisateur.${utilisateur.matricule}`)

    // ✅ Recharge à chaque événement qui modifie l'aperçu ou les compteurs
    const surChangement = (e) => {
      console.log('⚡ [MessagerieContext] Événement WebSocket reçu:', e)
      recharger()
    }

    // On écoute les 4  événements
    canalUtilisateur.listen('.MessageEnvoye', surChangement)
    canalUtilisateur.listen('.MessageSupprime', surChangement)
    canalUtilisateur.listen('.MessageLu', surChangement)
    canalUtilisateur.listen('.MessageModifie', surChangement)

    return () => {
      canalUtilisateur.stopListening('.MessageEnvoye', surChangement)
      canalUtilisateur.stopListening('.MessageSupprime', surChangement)
      canalUtilisateur.stopListening('.MessageLu', surChangement)
      canalUtilisateur.stopListening('.MessageModifie', surChangement)
    }
  }, [utilisateur?.matricule, recharger])

  // ---------------------------------------------------------
  // 4. Calculs dérivés (Non lus, titre de la page, etc.)
  // ---------------------------------------------------------
  const conversationsNonLues = useMemo(
    () => conversations.filter((c) => (c.non_lus ?? 0) > 0),
    [conversations]
  )

  const nonLus = useMemo(
    () => conversations.reduce((total, c) => total + (c.non_lus || 0), 0),
    [conversations]
  )

  useEffect(() => {
    document.title = nonLus > 0 ? `(${nonLus}) Fulmar` : 'Fulmar'
  }, [nonLus])

  // ---------------------------------------------------------
  // 5. Valeur fournie au reste de l'application
  // ---------------------------------------------------------
  const valeur = useMemo(
    () => ({
      conversations,
      conversationsNonLues,
      nonLus,
      recharger,
      pret,
      canaux: conversations.filter((c) => c.type === 'CANAL'),
      messages: conversations.filter((c) => c.type !== 'CANAL'),
    }),
    [conversations, conversationsNonLues, nonLus, recharger, pret]
  )

  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>
}

export function useMessagerie() {
  return useContext(Contexte)
}
