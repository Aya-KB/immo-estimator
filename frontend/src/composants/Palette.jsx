import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useLocation, useNavigate } from 'react-router-dom'
import Icone from './Icone.jsx'

// Palette de commandes (Ctrl+K) : aller a une page ou lancer une action au clavier
export const COMMANDES_UTILISATEUR = [
  ['Navigation', 'Tableau de bord', '/', 'accueil', 'accueil espace'],
  ['Navigation', 'Copilote IA', '/assistant', 'assistant', 'question chat ia agent'],
  ['Navigation', 'Estimer un bien', '/estimer', 'estimer', 'prix valeur'],
  ['Navigation', 'Que puis-je viser ?', '/budget', 'marche', 'budget plafond'],
  ['Navigation', 'Simulateurs', '/simulateurs', 'simulateurs', 'calcul'],
  ['Navigation', 'Repères par ville', '/marche', 'marche', 'marché carte villes'],
  ['Navigation', 'Capacité d’achat', '/capacite', 'budget', 'diagnostic revenu'],
  ['Navigation', 'Projets et planning', '/projets', 'suivi', 'projet planificateur'],
  ['Navigation', 'Analyse de documents', '/documents', 'document', 'pdf compromis ocr'],
  ['Navigation', 'Suivi des estimations', '/suivi', 'suivi', 'historique'],
  ['Navigation', 'Bibliothèque', '/bibliotheque', 'bibliotheque', 'guides'],
  ['Navigation', 'Mon profil', '/profil', 'profil', 'compte mot de passe'],
  ['Actions', 'Nouvelle estimation', '/estimer', 'plus', 'estimer créer'],
  ['Actions', 'Calculer le crédit immobilier', '/simulateurs?onglet=credit', 'simulateurs', 'mensualité prêt'],
  ['Actions', 'Calculer le coût total d’achat', '/simulateurs?onglet=cout', 'simulateurs', 'frais notaire'],
  ['Actions', 'Poser une question au copilote', '/assistant', 'envoyer', 'aide'],
  ['Actions', 'Analyser un compromis de vente', '/documents', 'trombone', 'contrat'],
]
export const COMMANDES_ADMIN = [
  ['Navigation', 'Vue d’ensemble', '/admin', 'accueil', 'tableau bord'],
  ['Navigation', 'Utilisateurs', '/admin/utilisateurs', 'profil', 'comptes'],
  ['Navigation', 'Surveillance du système', '/admin/surveillance', 'admin', 'monitoring api modèle'],
  ['Navigation', 'Journal d’audit', '/admin/journal', 'document', 'sécurité'],
  ['Navigation', 'Exports', '/admin/exports', 'telecharger', 'excel csv'],
  ['Navigation', 'Mon compte', '/admin/compte', 'profil', 'mot de passe'],
  ['Actions', 'Recharger le modèle', '/admin/surveillance', 'regenerer', 'modèle'],
  ['Actions', 'Vérifier la dérive des données', '/admin/surveillance', 'suivi', 'drift psi'],
]

const sansAccent = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export function usePalette() {
  const [ouverte, setOuverte] = useState(false)
  const lieu = useLocation()
  useEffect(() => {
    function touche(e) {
      // la page du copilote utilise deja Ctrl+K pour chercher dans ses conversations
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && lieu.pathname !== '/assistant') { e.preventDefault(); setOuverte((o) => !o) }
    }
    window.addEventListener('keydown', touche)
    return () => window.removeEventListener('keydown', touche)
  }, [lieu.pathname])
  useEffect(() => setOuverte(false), [lieu.pathname, lieu.search])
  return [ouverte, setOuverte]
}

export function BoutonPalette({ ouvrir, accent = 'indigo' }) {
  return <button onClick={ouvrir} data-sans-onde className={'group hidden items-center gap-2 rounded-xl border border-slate-200 bg-white/70 px-3 py-2 text-sm text-slate-400 transition hover:bg-white md:inline-flex ' + (accent === 'emerald' ? 'hover:border-emerald-300' : 'hover:border-indigo-300')}>
    <Icone nom="recherche" taille={16} className="transition group-hover:scale-110" /><span className="w-36 text-left">Rechercher…</span>
    <kbd className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold text-slate-500">Ctrl K</kbd>
  </button>
}

export default function Palette({ ouverte, fermer, commandes, accent = 'indigo' }) {
  const [q, setQ] = useState('')
  const [actif, setActif] = useState(0)
  const naviguer = useNavigate()
  const champ = useRef(null)
  const liste = useRef(null)
  useEffect(() => { if (ouverte) { setQ(''); setActif(0); setTimeout(() => champ.current?.focus(), 30) } }, [ouverte])

  const resultats = useMemo(() => {
    const mots = sansAccent(q).split(/\s+/).filter(Boolean)
    return commandes.filter(([, t, , , cles]) => mots.every((m) => sansAccent(t + ' ' + cles).includes(m)))
  }, [q, commandes])
  useEffect(() => setActif(0), [q])
  useEffect(() => { liste.current?.querySelector(`[data-i="${actif}"]`)?.scrollIntoView({ block: 'nearest' }) }, [actif])

  function lancer(c) { fermer(); naviguer(c[2]) }
  function clavier(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActif((a) => Math.min(resultats.length - 1, a + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActif((a) => Math.max(0, a - 1)) }
    else if (e.key === 'Enter' && resultats[actif]) { e.preventDefault(); lancer(resultats[actif]) }
    else if (e.key === 'Escape') fermer()
  }
  const couleur = accent === 'emerald' ? 'bg-emerald-50 text-emerald-800' : 'bg-indigo-50 text-indigo-800'
  const groupes = [...new Set(resultats.map((r) => r[0]))]

  return <AnimatePresence>{ouverte && (
    <motion.div className="fixed inset-0 z-[70] flex items-start justify-center bg-slate-950/40 p-4 pt-[12vh] backdrop-blur-sm"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={fermer}>
      <motion.div role="dialog" aria-modal="true" aria-label="Palette de commandes" onMouseDown={(e) => e.stopPropagation()}
        initial={{ opacity: 0, y: -16, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10, scale: 0.97 }}
        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-white/60 bg-white/95 shadow-2xl shadow-indigo-950/25 backdrop-blur-xl">
        <div className="flex items-center gap-3 border-b border-slate-100 px-4">
          <Icone nom="recherche" taille={18} className="text-slate-400" />
          <input ref={champ} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={clavier} placeholder="Aller à une page, lancer une action…"
            className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-slate-400 focus:shadow-none" style={{ boxShadow: 'none' }} />
          <kbd className="rounded-md border border-slate-200 px-1.5 py-0.5 text-[11px] text-slate-400">Échap</kbd>
        </div>
        <div ref={liste} className="max-h-[52vh] overflow-y-auto p-2">
          {!resultats.length && <p className="px-3 py-10 text-center text-sm text-slate-400">Aucun résultat pour « {q} ».</p>}
          {groupes.map((g) => <div key={g} className="mb-1">
            <p className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-[.16em] text-slate-400">{g}</p>
            {resultats.map((c, i) => c[0] !== g ? null : (
              <button key={c[1] + c[2]} data-i={i} data-sans-onde onMouseMove={() => setActif(i)} onClick={() => lancer(c)}
                className={'relative isolate flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition ' + (i === actif ? couleur.split(' ')[1] : 'text-slate-700')}>
                {i === actif && <motion.span layoutId="palette-actif" className={'absolute inset-0 -z-10 rounded-xl ' + couleur} transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
                <span className={'grid h-8 w-8 place-items-center rounded-lg ' + (i === actif ? 'bg-white shadow-sm' : 'bg-slate-100')}><Icone nom={c[3]} taille={16} /></span>
                <span className="flex-1 font-medium">{c[1]}</span>
                {i === actif && <span className="text-xs opacity-60">Entrée ↵</span>}
              </button>))}
          </div>)}
        </div>
        <div className="flex gap-4 border-t border-slate-100 bg-slate-50/70 px-4 py-2 text-[11px] text-slate-400"><span>↑ ↓ pour naviguer</span><span>↵ pour ouvrir</span><span>Ctrl K pour fermer</span></div>
      </motion.div>
    </motion.div>)}</AnimatePresence>
}
