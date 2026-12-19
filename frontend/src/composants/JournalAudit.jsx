import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { appel, telechargerFichier } from '../api.js'
import Icone from './Icone.jsx'

const TEINTE = {
  connexion: 'bg-emerald-50 text-emerald-700', inscription: 'bg-sky-50 text-sky-700',
  connexion_refusee: 'bg-rose-50 text-rose-700', compte_suspendu: 'bg-rose-50 text-rose-700',
  compte_reactive: 'bg-emerald-50 text-emerald-700', role_modifie: 'bg-violet-50 text-violet-700',
  modele_recharge: 'bg-amber-50 text-amber-800', export_admin: 'bg-indigo-50 text-indigo-700',
  export_historique: 'bg-indigo-50 text-indigo-700',
}
const EXPORTS = [['estimations', 'Estimations', 'Toutes les estimations de la plateforme'], ['utilisateurs', 'Utilisateurs', 'Comptes, rôles, statut et activité'], ['audit', 'Journal d’audit', 'Les 5 000 derniers événements']]

export function ExportsAdmin({ onErreur, onFait }) {
  const [encours, setEncours] = useState('')
  async function lancer(jeu, format) {
    setEncours(jeu + format)
    try { await telechargerFichier(`/admin/export/${jeu}?format=${format}`, `immoai-${jeu}.${format}`); onFait?.() }
    catch (e) { onErreur?.(e.message) } finally { setEncours('') }
  }
  return <div className="grid gap-3 md:grid-cols-3">
    {EXPORTS.map(([jeu, titre, aide]) => <div key={jeu} className="rounded-xl border border-slate-200 p-4">
      <p className="flex items-center gap-2 font-semibold text-slate-900"><Icone nom="document" taille={16} className="text-indigo-600" />{titre}</p>
      <p className="mt-1 text-xs text-slate-500">{aide}</p>
      <div className="mt-3 flex gap-2">
        {[['xlsx', 'Excel', 'bg-emerald-600 text-white hover:bg-emerald-700'], ['csv', 'CSV', 'border border-slate-200 text-slate-700 hover:bg-slate-50']].map(([f, l, c]) =>
          <button key={f} disabled={!!encours} onClick={() => lancer(jeu, f)} className={'flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition disabled:opacity-60 ' + c}>{encours === jeu + f ? '…' : l}</button>)}
      </div>
    </div>)}
  </div>
}

export default function JournalAudit({ rafraichir = 0 }) {
  const [data, setData] = useState(null)
  const [action, setAction] = useState('')
  const [echecs, setEchecs] = useState(false)
  const [erreur, setErreur] = useState('')
  const charger = useCallback(() => {
    const q = new URLSearchParams({ limite: '150' })
    if (action) q.set('action', action)
    if (echecs) q.set('echecs', 'true')
    appel('/admin/audit?' + q).then((d) => { setData(d); setErreur('') }).catch((e) => setErreur(e.message))
  }, [action, echecs])
  useEffect(() => { charger() }, [charger, rafraichir])

  const h = data?.dernieres_24h
  return <div>
    {erreur && <p role="alert" className="mb-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{erreur}</p>}
    <div className="grid gap-3 sm:grid-cols-4">
      {[['Événements', h?.total, 'text-slate-900'], ['Connexions', h?.connexions, 'text-emerald-700'], ['Connexions refusées', h?.refus, h?.refus ? 'text-rose-700' : 'text-slate-900'], ['Actions admin', h?.actions_admin, 'text-indigo-700']].map(([l, v, c]) =>
        <div key={l} className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">{l} · 24 h</p><p className={'mt-1 text-2xl font-bold ' + c}>{v ?? '…'}</p></div>)}
    </div>

    <AnimatePresence>{data?.alertes?.map((a) => <motion.p key={a.ip} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="mt-3 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
      <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" /><b>Alerte sécurité</b> — {a.message} ({a.ip}).
    </motion.p>)}</AnimatePresence>

    <div className="mt-4 flex flex-wrap items-center gap-2">
      <select value={action} onChange={(e) => setAction(e.target.value)} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-400">
        <option value="">Toutes les actions</option>
        {data?.actions.map((a) => <option key={a.code} value={a.code}>{a.libelle}</option>)}
      </select>
      <label className={'cursor-pointer rounded-full border px-3.5 py-2 text-xs font-semibold transition ' + (echecs ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-slate-200 text-slate-600 hover:border-slate-300')}>
        <input type="checkbox" className="sr-only" checked={echecs} onChange={(e) => setEchecs(e.target.checked)} />Échecs uniquement
      </label>
      <button onClick={charger} className="ml-auto rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100">Actualiser</button>
    </div>

    <div className="mt-3 max-h-[420px] overflow-auto rounded-xl border border-slate-100">
      <table className="w-full text-left text-sm">
        <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-3 py-2.5">Date</th><th className="px-3 py-2.5">Action</th><th className="px-3 py-2.5">Auteur</th><th className="px-3 py-2.5">Compte concerné</th><th className="px-3 py-2.5">Détails</th><th className="px-3 py-2.5">IP</th></tr></thead>
        <tbody>{data?.evenements.map((e) => <tr key={e.id} className="border-t border-slate-100 align-top hover:bg-slate-50/60">
          <td className="whitespace-nowrap px-3 py-2.5 text-xs text-slate-500">{new Date(e.date.replace(' ', 'T') + 'Z').toLocaleString('fr-FR')}</td>
          <td className="px-3 py-2.5"><span className={'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ' + (TEINTE[e.code] || 'bg-slate-100 text-slate-700')}>{!e.succes && '✕ '}{e.action}</span></td>
          <td className="px-3 py-2.5 text-xs text-slate-700">{e.acteur}</td>
          <td className="px-3 py-2.5 text-xs text-slate-700">{e.cible || '—'}</td>
          <td className="px-3 py-2.5 text-xs text-slate-500">{e.details || '—'}</td>
          <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px] text-slate-400">{e.ip || '—'}</td>
        </tr>)}</tbody>
      </table>
      {data && !data.evenements.length && <p className="p-8 text-center text-sm text-slate-500">Aucun événement pour ce filtre.</p>}
    </div>
  </div>
}
