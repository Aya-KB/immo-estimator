import { useEffect, useRef, useState } from 'react'
import { motion, useMotionValue, useScroll, useSpring, useTransform } from 'framer-motion'

// Effets d'interface partages : compteurs animes, inclinaison 3D, progression de defilement,
// et interactions globales (lumiere qui suit la souris, onde au clic, apparition au defilement).

const reduit = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })

// Anime un nombre de 0 (ou de sa valeur precedente) jusqu'a sa nouvelle valeur.
// Accepte un nombre ou une chaine commencant par un nombre ("12 %", "1 250 000 DH").
export function Compteur({ valeur, duree = 900, format = (n) => nf.format(n) }) {
  const texte = valeur == null ? '' : String(valeur)
  const m = typeof valeur === 'number' ? null : texte.match(/^(-?[\d\s\u202f\u00a0]+(?:[.,]\d+)?)(.*)$/)
  const cible = typeof valeur === 'number' ? valeur : m ? Number(m[1].replace(/[\s\u202f\u00a0]/g, '').replace(',', '.')) : NaN
  const suffixe = m ? m[2] : ''
  const [n, setN] = useState(Number.isFinite(cible) ? (reduit() ? cible : 0) : 0)
  const depart = useRef(0)
  useEffect(() => {
    if (!Number.isFinite(cible)) return
    if (reduit()) { setN(cible); return }
    const de = depart.current, t0 = performance.now()
    let id
    const pas = (t) => {
      const p = Math.min(1, (t - t0) / duree), e = 1 - Math.pow(1 - p, 3)
      setN(de + (cible - de) * e)
      if (p < 1) id = requestAnimationFrame(pas)
      else depart.current = cible
    }
    id = requestAnimationFrame(pas)
    return () => cancelAnimationFrame(id)
  }, [cible, duree])
  if (!Number.isFinite(cible)) return <>{texte}</>
  return <span className="tabular-nums">{format(Math.round(n))}{suffixe}</span>
}

// Inclinaison 3D douce qui suit la souris (cartes de mise en avant, bandeaux)
export function Inclinaison({ children, className = '', force = 6, ...props }) {
  const x = useMotionValue(0), y = useMotionValue(0)
  const rx = useSpring(useTransform(y, [-0.5, 0.5], [force, -force]), { stiffness: 180, damping: 18 })
  const ry = useSpring(useTransform(x, [-0.5, 0.5], [-force, force]), { stiffness: 180, damping: 18 })
  function bouger(e) {
    if (reduit()) return
    const r = e.currentTarget.getBoundingClientRect()
    x.set((e.clientX - r.left) / r.width - 0.5); y.set((e.clientY - r.top) / r.height - 0.5)
  }
  return <motion.div onPointerMove={bouger} onPointerLeave={() => { x.set(0); y.set(0) }}
    style={{ rotateX: rx, rotateY: ry, transformPerspective: 1100 }} className={className} {...props}>{children}</motion.div>
}

// Parallaxe : renvoie des decalages (px) qui suivent la souris sur un conteneur
export function useParallaxe(amplitude = 18) {
  const x = useMotionValue(0), y = useMotionValue(0)
  const sx = useSpring(x, { stiffness: 60, damping: 16 }), sy = useSpring(y, { stiffness: 60, damping: 16 })
  const handlers = {
    onPointerMove: (e) => {
      if (reduit()) return
      const r = e.currentTarget.getBoundingClientRect()
      x.set(((e.clientX - r.left) / r.width - 0.5) * amplitude); y.set(((e.clientY - r.top) / r.height - 0.5) * amplitude)
    },
    onPointerLeave: () => { x.set(0); y.set(0) },
  }
  return { x: sx, y: sy, handlers }
}

// Fine barre en haut de page indiquant la progression du defilement
export function BarreProgression({ couleur = 'from-indigo-500 via-sky-400 to-amber-400' }) {
  const { scrollYProgress } = useScroll()
  const echelle = useSpring(scrollYProgress, { stiffness: 140, damping: 26 })
  return <motion.div aria-hidden style={{ scaleX: echelle }} className={'fixed inset-x-0 top-0 z-[60] h-[3px] origin-left bg-gradient-to-r ' + couleur} />
}

// Fond anime : halos colores qui derivent lentement derriere le contenu
export function Aurore({ teintes = ['bg-indigo-400/20', 'bg-sky-300/20', 'bg-amber-300/15'] }) {
  return <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
    <span className={'aurore aurore-1 ' + teintes[0]} />
    <span className={'aurore aurore-2 ' + teintes[1]} />
    <span className={'aurore aurore-3 ' + teintes[2]} />
    <span className="absolute inset-0 grille-fond" />
  </div>
}

const CARTES = 'main article, main section.rounded-2xl, main .spot, main a.rounded-2xl'
const BOUTONS = 'button, a.rounded-xl, a.rounded-lg'

// Interactions globales posees une seule fois par layout, par delegation d'evenements :
// aucune page n'a besoin d'etre modifiee pour en profiter.
export function useInteractionsGlobales() {
  useEffect(() => {
    if (reduit()) return undefined
    // 1. lumiere qui suit la souris sur les cartes
    let derniere = null
    function bouger(e) {
      const c = e.target.closest?.(CARTES)
      if (derniere && derniere !== c) derniere.classList.remove('spot-actif')
      if (!c) { derniere = null; return }
      const r = c.getBoundingClientRect()
      c.style.setProperty('--mx', `${e.clientX - r.left}px`); c.style.setProperty('--my', `${e.clientY - r.top}px`)
      c.classList.add('spot-actif'); derniere = c
    }
    // 2. onde au clic sur les boutons et liens-boutons
    function cliquer(e) {
      const b = e.target.closest?.(BOUTONS)
      if (!b || b.disabled || b.dataset.sansOnde !== undefined) return
      const r = b.getBoundingClientRect()
      if (r.width < 28 || r.height < 24) return
      const cadre = document.createElement('span'); cadre.className = 'onde-cadre'
      const onde = document.createElement('span'); onde.className = 'onde'
      const d = Math.max(r.width, r.height) * 2.2
      Object.assign(onde.style, { width: d + 'px', height: d + 'px', left: e.clientX - r.left - d / 2 + 'px', top: e.clientY - r.top - d / 2 + 'px' })
      const clair = /bg-(indigo|emerald|rose|amber|sky)-[5-9]|from-/.test(b.className)
      onde.style.background = clair ? 'rgba(255,255,255,.35)' : 'rgba(79,70,229,.16)'
      if (getComputedStyle(b).position === 'static') b.style.position = 'relative'
      cadre.appendChild(onde); b.appendChild(cadre)
      setTimeout(() => cadre.remove(), 650)
    }
    // 3. apparition progressive des blocs situes sous la ligne de flottaison
    const io = new IntersectionObserver((entrees) => entrees.forEach((en) => {
      if (en.isIntersecting) { en.target.classList.add('revele'); io.unobserve(en.target) }
    }), { rootMargin: '0px 0px -40px 0px', threshold: 0.08 })
    const observer = (racine) => racine.querySelectorAll?.('main section, main article').forEach((el) => {
      if (el.dataset.revele) return
      el.dataset.revele = '1'
      if (el.getBoundingClientRect().top > window.innerHeight) { el.classList.add('a-reveler'); io.observe(el) }
    })
    const mo = new MutationObserver((muts) => muts.forEach((m) => m.addedNodes.forEach((n) => n.nodeType === 1 && observer(n.parentElement || n))))
    observer(document)
    mo.observe(document.body, { childList: true, subtree: true })
    document.addEventListener('pointermove', bouger, { passive: true })
    document.addEventListener('pointerdown', cliquer)
    return () => { document.removeEventListener('pointermove', bouger); document.removeEventListener('pointerdown', cliquer); io.disconnect(); mo.disconnect() }
  }, [])
}
