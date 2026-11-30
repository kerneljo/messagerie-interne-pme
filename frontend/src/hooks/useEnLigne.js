import { useEffect, useState } from 'react'
import echo from '../echo'

/**
 * Indique si le collaborateur `matricule` est actuellement en ligne,
 * via le canal de présence « en-ligne » (Laravel Reverb).
 */
export function useEnLigne(matricule) {
  const [enLigne, setEnLigne] = useState(false)

  useEffect(() => {
    if (!matricule) return
    const cible = String(matricule)

    echo.join('en-ligne')
      .here((membres) => setEnLigne(membres.some((m) => String(m.matricule) === cible)))
      .joining((m) => { if (String(m.matricule) === cible) setEnLigne(true) })
      .leaving((m) => { if (String(m.matricule) === cible) setEnLigne(false) })

    return () => {
      echo.leave('en-ligne')
    }
  }, [matricule])

  return enLigne
}
