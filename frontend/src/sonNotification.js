/**
 * Son et notifications système.
 * Fichiers servis depuis frontend/public/sounds/.
 */

const CLE_PREFS = 'fulmar.notifications.prefs'
const DELAI_MIN_MS = 3000 // une seule alerte sonore toutes les 3 s (évite la rafale)
const PAR_DEFAUT = { son: true, volume: 0.6, systeme: true }

let audio = null
let dernierSon = 0
let deblocageInstalle = false

/* ---------- Préférences (localStorage) ---------- */

export function lirePrefs() {
  try {
    return { ...PAR_DEFAUT, ...JSON.parse(localStorage.getItem(CLE_PREFS) ?? '{}') }
  } catch {
    return { ...PAR_DEFAUT }
  }
}

export function ecrirePrefs(modifs) {
  const prefs = { ...lirePrefs(), ...modifs }
  try {
    localStorage.setItem(CLE_PREFS, JSON.stringify(prefs))
  } catch { /* stockage indisponible */ }
  return prefs
}

/* ---------- Audio ---------- */

function obtenirAudio() {
  if (!audio) {
    const a = new Audio()
    a.src = a.canPlayType('audio/mpeg') ? '/sounds/notification.mp3' : '/sounds/notification.wav'
    a.preload = 'auto'
    audio = a
  }
  return audio
}

/**
 * Les navigateurs bloquent le son tant que l'utilisateur n'a pas interagi
 * avec la page. On "débloque" l'audio au premier clic ou à la première touche.
 */
export function installerDeblocageAudio() {
  if (deblocageInstalle || typeof window === 'undefined') return
  deblocageInstalle = true

  const debloquer = () => {
    const a = obtenirAudio()
    a.muted = true
    a.play()
      .then(() => {
        a.pause()
        a.currentTime = 0
        a.muted = false
      })
      .catch(() => { a.muted = false })
    window.removeEventListener('pointerdown', debloquer)
    window.removeEventListener('keydown', debloquer)
  }

  window.addEventListener('pointerdown', debloquer)
  window.addEventListener('keydown', debloquer)
}

export function jouerSon({ forcer = false } = {}) {
  const prefs = lirePrefs()
  if (!prefs.son && !forcer) return

  const maintenant = Date.now()
  if (!forcer && maintenant - dernierSon < DELAI_MIN_MS) return
  dernierSon = maintenant

  const a = obtenirAudio()
  a.volume = Math.min(1, Math.max(0, prefs.volume))
  a.currentTime = 0
  a.play().catch(() => { /* pas encore débloqué : on ignore */ })
}

/* ---------- Notification système (onglet en arrière-plan) ---------- */

export function permissionSysteme() {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
}

/** À appeler depuis un clic (bouton dans les paramètres), jamais au chargement. */
export async function demanderPermissionSysteme() {
  if (typeof Notification === 'undefined') return 'unsupported'
  return Notification.requestPermission()
}

export function afficherNotificationSysteme({ titre, corps, etiquette, onClic }) {
  if (!lirePrefs().systeme) return
  if (permissionSysteme() !== 'granted') return

  const n = new Notification(titre, {
    body: corps,
    tag: etiquette, // remplace la précédente de la même conversation
    icon: '/assets/fulmar-logo.png',
    silent: true, // le son est géré par jouerSon()
  })
  n.onclick = () => {
    window.focus()
    onClic?.()
    n.close()
  }
}
