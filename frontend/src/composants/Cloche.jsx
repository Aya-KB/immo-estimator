import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Link, useLocation } from 'react-router-dom'
import { appel } from '../api.js'
import Icone from './Icone.jsx'

const CLE = 'immo_alertes_vues'
const POINT = { danger: 'bg-rose-500', attention: 'bg-amber-500', info: 'bg-sky-500' }

// Alertes intelligentes : budget depasse, endettement eleve, saisies incoherentes...
export default function Cloche() {
  const [alertes, setAlertes] = useState([])
  const [ouvert, setOuvert] = useState(false)
  const [vues, setVues] = useState(() => new Set(JSON.parse(localStorage.getItem(CLE) || '[]')))
  const lieu = useLocation()
  const boite = useRef(null)
  const charger = useCallback(() => appel('/v1/alertes').then((r) => setAlertes(r.alertes)).catch(() => {}), [])
  useEffect(() => { charger() }, [charger, lieu.pathname])
  useEffect(() => {
    const fermer = (e) => { if (boite.current && !boite.current.contains(e.target)) setOuvert(false) }
    document.addEventListener('mousedown', fermer)
    return () => document.removeEventListener('mousedown', fermer)
  }, [])
  const nouvelles = alertes.filter((a) => !vues.has(a.id))
  function ouvrir() {
    setOuvert((o) => !o)
    const toutes = new Set([...vues, ...alertes.map((a) => a.id)])
    setVues(toutes); localStorage.setItem(CLE, JSON.stringify([...toutes].slice(-200)))
  }

  return <div ref={boite} className="relative">
    <button onClick={ouvrir} aria-label={`Alertes : ${alertes.length}`} aria-expanded={ouvert}
      className="relative grid h-9 w-9 place-items-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-indigo-700">
      <Icone nom="cloche" taille={20} />
      {nouvelles.length > 0 && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">{nouvelles.length}</motion.span>}
    </button>
    <AnimatePresence>{ouvert && <motion.div initial={{ opacity: 0, y: -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }}
      className="absolute right-0 z-50 mt-2 w-[min(380px,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-indigo-950/15">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3"><p className="font-semibold text-slate-900">Alertes intelligentes</p><span className="text-xs text-slate-400">{alertes.length}</span></div>
      {alertes.length ? <ul className="max-h-[420px] divide-y divide-slate-100 overflow-auto">{alertes.map((a) => <li key={a.id}>
        <Link to={a.lien} onClick={() => setOuvert(false)} className="flex gap-3 px-4 py-3 transition hover:bg-slate-50">
          <span className={'mt-1.5 h-2 w-2 shrink-0 rounded-full ' + (POINT[a.niveau] || POINT.info)} />
          <span className="text-sm"><b className="text-slate-900">{a.titre}</b><br /><span className="text-slate-600">{a.message}</span></span>
        </Link></li>)}</ul>
        : <div className="px-4 py-8 text-center text-sm text-slate-500"><span className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-emerald-50 text-emerald-600"><Icone nom="valider" taille={20} /></span><p className="mt-2">Aucune alerte : vos projets et simulations sont dans les repères.</p></div>}
    </motion.div>}</AnimatePresence>
  </div>
}
