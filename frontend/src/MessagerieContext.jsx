import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import api from './api'
import usePolling from './usePolling'

const Contexte = createContext(null)

export function MessagerieProvider({ children }) {
  const [conversations, setConversations] = useState([])
  const [pret, setPret] = useState(false)

  const recharger = useCallback(async () => {
    try {
      // ✅ Charge en parallèle les conversations ET les canaux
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

      // ✅ Normalise les canaux au format "conversation"
      //    ET garde les participants (crucial pour le header)
      const canauxNormalises = canaux.map((c) => ({
        reference_conversation: c.reference_conversation,
        type: 'CANAL',
        titre: c.identifiant_canal,
        identifiant_canal: c.identifiant_canal,
        description_canal: c.description_canal,
        emoji_canal: c.emoji_canal ?? '#',
        participants: c.participants ?? [],           // ← ✅ participants complets
        nb_membres: c.nb_membres ?? c.participants?.length ?? 0,
        non_lus: c.non_lus ?? 0,
        date_derniere_activite: c.date_derniere_activite,
      }))

      // ✅ Fusion sans doublons (une conversation ne peut pas être en double)
      const map = new Map()
      ;[...convs, ...canauxNormalises].forEach((c) => {
        map.set(c.reference_conversation, c)
      })
      setConversations(Array.from(map.values()))
    } catch {
      // erreur réseau ponctuelle : le prochain cycle réessaie
    } finally {
      setPret(true)
    }
  }, [])

  usePolling(recharger, 60000)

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

  const valeur = useMemo(
    () => ({
      conversations,
      conversationsNonLues,
      nonLus,
      recharger,
      pret,
      // ✅ Helpers pour séparer les types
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