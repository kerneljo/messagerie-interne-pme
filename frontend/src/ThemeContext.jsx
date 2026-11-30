import { createContext, useContext, useEffect, useState, useCallback } from 'react'

const ThemeContext = createContext(null)

// 1. Utilisation des noms standards recommandés (light, dark, system)
const THEMES = ['light', 'dark', 'system']
const STORAGE_KEY = 'app-theme'

// 2. Détection du thème système via les Media Queries (Standard Microsoft/W3C)
const MEDIA_QUERY = '(prefers-color-scheme: dark)'

function lireThemeInitial() {
  const stocke = localStorage.getItem(STORAGE_KEY)
  return THEMES.includes(stocke) ? stocke : 'system' // 'system' par défaut est la meilleure pratique
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(lireThemeInitial)
  // On garde une trace du thème système actuel
  const [systemTheme, setSystemTheme] = useState(
    window.matchMedia(MEDIA_QUERY).matches ? 'dark' : 'light'
  )

  // Écouter les changements du thème système en temps réel
  useEffect(() => {
    const mq = window.matchMedia(MEDIA_QUERY)

    const handleChange = (e) => {
      setSystemTheme(e.matches ? 'dark' : 'light')
    }

    // Pour les anciens navigateurs, on utilise addListener
    if (mq.addEventListener) {
      mq.addEventListener('change', handleChange)
    } else {
      mq.addListener(handleChange)
    }

    return () => {
      if (mq.removeEventListener) {
        mq.removeEventListener('change', handleChange)
      } else {
        mq.removeListener(handleChange)
      }
    }
  }, [])

  // 3. Calcul du thème effectif à appliquer
  const themeEffectif = theme === 'system' ? systemTheme : theme

  useEffect(() => {
    const racine = document.documentElement

    // Application du thème sur la balise <html>
    // Note: On utilise 'light' et 'dark' qui sont les standards.
    // Si tu utilises des CSS custom properties, tu peux adapter ici.
    racine.setAttribute('data-theme', themeEffectif)

    // Optionnel : Ajout de la classe 'dark' pour Tailwind si tu l'utilises
    if (themeEffectif === 'dark') {
      racine.classList.add('dark')
    } else {
      racine.classList.remove('dark')
    }

    localStorage.setItem(STORAGE_KEY, theme)
  }, [theme, themeEffectif])

  // Utilisation de useCallback pour éviter les re-rendus inutiles
  const changerTheme = useCallback((nouveauTheme) => {
    if (THEMES.includes(nouveauTheme)) {
      setTheme(nouveauTheme)
    }
  }, [])

  return (
    <ThemeContext.Provider value={{ theme, themeEffectif, setTheme: changerTheme, themes: THEMES }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme doit être utilisé dans ThemeProvider')
  return ctx
}
