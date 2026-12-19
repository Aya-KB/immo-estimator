import { motion } from 'framer-motion'
import Icone from '../Icone.jsx'
import { Compteur } from '../Effets.jsx'

// Briques visuelles communes aux pages de l'espace d'administration
export const fmt = (n) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(n || 0)
export const duree = (s) => (s >= 86400 ? `${Math.floor(s / 86400)} j ${Math.floor((s % 86400) / 3600)} h`
  : s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min` : `${Math.floor(s / 60)} min`)
export const ilYa = (iso) => {
  if (!iso) return 'jamais'
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'à l’instant'
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`
  if (s < 86400 * 30) return `il y a ${Math.floor(s / 86400)} j`
  return new Date(iso).toLocaleDateString('fr-FR')
}

export function Pastille({ ok, texte, neutre = false }) {
  const c = neutre ? 'bg-slate-100 text-slate-600' : ok ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
  const p = neutre ? 'bg-slate-400' : ok ? 'bg-emerald-500' : 'bg-rose-500'
  return <span className={'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ' + c}><span className={'h-1.5 w-1.5 rounded-full ' + p} />{texte}</span>
}

export function Carte({ titre, icone, action, sousTitre, children, className = '' }) {
  return <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}
    className={'rounded-2xl border border-slate-200 bg-white p-6 shadow-sm ' + className}>
    <div className="mb-4 flex items-start justify-between gap-3">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">{icone && <Icone nom={icone} taille={19} className="text-emerald-600" />}{titre}</h2>
        {sousTitre && <p className="mt-0.5 text-sm text-slate-500">{sousTitre}</p>}
      </div>
      {action}
    </div>
    {children}
  </motion.section>
}

export function Ligne({ label, children }) {
  return <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-2.5 text-sm last:border-0"><span className="text-slate-500">{label}</span><span className="text-right font-medium text-slate-800">{children}</span></div>
}

export function Indicateur({ titre, valeur, detail, icone, ton = 'emerald', i = 0 }) {
  const tons = { emerald: 'bg-emerald-50 text-emerald-700', indigo: 'bg-indigo-50 text-indigo-700', amber: 'bg-amber-50 text-amber-700', rose: 'bg-rose-50 text-rose-700', sky: 'bg-sky-50 text-sky-700' }
  return <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} whileHover={{ y: -4 }}
    className="spot group flex items-start gap-4 rounded-2xl border border-slate-200 bg-white/90 p-5 shadow-sm backdrop-blur transition-shadow hover:shadow-lg">
    <span className={'grid h-11 w-11 shrink-0 place-items-center rounded-xl transition duration-300 group-hover:rotate-[-8deg] group-hover:scale-110 ' + tons[ton]}><Icone nom={icone} taille={21} /></span>
    <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{titre}</p><p className="mt-1 truncate text-2xl font-bold text-slate-900">{valeur === '…' ? <span className="squelette inline-block h-7 w-16 align-middle" /> : <Compteur valeur={valeur} />}</p>{detail && <p className="truncate text-xs text-slate-500">{detail}</p>}</div>
  </motion.div>
}

export function EnTete({ titre, texte, action }) {
  return <div className="flex flex-wrap items-end justify-between gap-4">
    <div><h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{titre}</h1>{texte && <p className="mt-1 max-w-2xl text-sm text-slate-500">{texte}</p>}</div>
    {action}
  </div>
}

export function Bouton({ children, onClick, disabled, variante = 'clair', icone }) {
  const v = { clair: 'border border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:text-emerald-700',
    plein: 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm shadow-emerald-600/30' }
  return <button onClick={onClick} disabled={disabled} className={'inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition disabled:opacity-50 ' + v[variante]}>
    {icone && <Icone nom={icone} taille={16} />}{children}</button>
}

export function Messages({ erreur, message }) {
  return <>
    {erreur && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{erreur}</p>}
    {message && <p className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">{message}</p>}
  </>
}
