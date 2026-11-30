import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

const MARGE = 90 // espace autour de la bulle pour que les particules puissent s'envoler

/* Durées (ms) : l'effet complet dure environ DUREE_BALAYAGE + DECALAGE_MAX + VIE_MIN + VIE_VARIATION */
const DUREE_BALAYAGE = 400
const DECALAGE_MAX = 100
const VIE_MIN = 350
const VIE_VARIATION = 250

/* Au-delà de 2, des pixels en plus ne se voient pas sur de la poussière */
const DPR_MAX = 2

/* Nombre de particules : moins sur écran tactile ou machine peu puissante */
function nombreDeParticules(surface) {
  const tactile = window.matchMedia?.('(pointer: coarse)').matches
  const modeste = (navigator.hardwareConcurrency ?? 8) <= 4
  const leger = tactile || modeste
  const plafond = leger ? 600 : 1400
  const densite = leger ? 16 : 8
  return Math.min(plafond, Math.max(80, Math.round(surface / densite)))
}

/**
 * Désintégration façon Telegram : la bulle se transforme en poussière
 * qui balaie de gauche à droite et dérive vers le haut en s'estompant.
 *
 * L'effet est purement visuel : onFin sert à retirer la bulle de l'affichage.
 * La suppression côté serveur ne dépend pas de lui.
 */
export default function EffetPoussiere({ rect, couleurs, onFin }) {
  const canvasRef = useRef(null)
  const finRef = useRef(onFin)
  finRef.current = onFin

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const ctx = canvas.getContext('2d')
    const dpr = Math.min(window.devicePixelRatio || 1, DPR_MAX)
    const W = rect.width + MARGE * 2
    const H = rect.height + MARGE * 2

    canvas.width = W * dpr
    canvas.height = H * dpr
    ctx.scale(dpr, dpr)

    // Les particules sont rangées par couleur : une seule affectation de fillStyle par couleur
    const uniques = [...new Set(couleurs)]
    const groupes = uniques.map(() => [])
    const nombre = nombreDeParticules(rect.width * rect.height)
    let fin = 0

    for (let i = 0; i < nombre; i += 1) {
      const px = Math.random()
      const couleur = couleurs[Math.floor(Math.random() * couleurs.length)]
      const vie = VIE_MIN + Math.random() * VIE_VARIATION
      const depart = px * DUREE_BALAYAGE + Math.random() * DECALAGE_MAX
      fin = Math.max(fin, depart + vie)
      groupes[uniques.indexOf(couleur)].push({
        x: MARGE + px * rect.width,
        y: MARGE + Math.random() * rect.height,
        vx: 0.5 + Math.random() * 1.6,
        vy: -(0.3 + Math.random() * 1.3),
        ondulation: Math.random() * Math.PI * 2,
        taille: 1 + Math.random() * 2.2,
        depart,
        vie,
      })
    }
    fin += 30

    const debut = performance.now()
    let raf

    function image(maintenant) {
      const ecoule = maintenant - debut
      ctx.clearRect(0, 0, W, H)

      groupes.forEach((groupe, i) => {
        ctx.fillStyle = uniques[i]
        for (const p of groupe) {
          const t = ecoule - p.depart
          if (t >= p.vie) continue

          let x = p.x
          let y = p.y
          let alpha = 1

          if (t > 0) {
            const k = t / p.vie
            x += p.vx * t * 0.06
            y += p.vy * t * 0.06 + Math.sin(p.ondulation + t * 0.01) * 6 * k
            alpha = 1 - k * k
          }

          ctx.globalAlpha = alpha > 0 ? alpha : 0
          ctx.fillRect(x, y, p.taille, p.taille)
        }
      })

      if (ecoule < fin) {
        raf = requestAnimationFrame(image)
      } else {
        finRef.current?.()
      }
    }

    raf = requestAnimationFrame(image)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return createPortal(
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        left: rect.left - MARGE,
        top: rect.top - MARGE,
        width: rect.width + MARGE * 2,
        height: rect.height + MARGE * 2,
        pointerEvents: 'none',
        zIndex: 200,
      }}
    />,
    document.body
  )
}
