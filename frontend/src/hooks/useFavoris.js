import { useCallback, useEffect, useState } from 'react'

/*
 * Favoris (groupes et canaux), gardés dans le navigateur, par utilisateur.
 * Le changement est répercuté entre composants et entre onglets.
 */
const EVENEMENT = 'favoris-maj'
const cle = (matricule) => `favoris:${matricule}`

function lire(matricule) {
  try {
    const brut = localStorage.getItem(cle(matricule))
    const liste = brut ? JSON.parse(brut) : []
    return Array.isArray(liste) ? liste : []
  } catch {
    return []
  }
}

function ecrire(matricule, liste) {
  try {
    localStorage.setItem(cle(matricule), JSON.stringify(liste))
  } catch {
    /* stockage indisponible : on ignore */
  }
  window.dispatchEvent(new Event(EVENEMENT))
}

export default function useFavoris(matricule) {
  const [favoris, setFavoris] = useState(() => lire(matricule))

  useEffect(() => {
    const maj = () => setFavoris(lire(matricule))
    maj()
    window.addEventListener('storage', maj)
    window.addEventListener(EVENEMENT, maj)
    return () => {
      window.removeEventListener('storage', maj)
      window.removeEventListener(EVENEMENT, maj)
    }
  }, [matricule])

  const estFavori = useCallback((ref) => favoris.includes(ref), [favoris])

  const basculer = useCallback(
    (ref) => {
      const actuels = lire(matricule)
      ecrire(
        matricule,
        actuels.includes(ref) ? actuels.filter((r) => r !== ref) : [...actuels, ref],
      )
    },
    [matricule],
  )

  return { favoris, estFavori, basculer }
}
