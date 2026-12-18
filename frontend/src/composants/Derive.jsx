import { useEffect, useState } from 'react'
import { appel } from '../api.js'

export default function Derive() {
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  const charger = () => appel('/admin/drift').then((x) => { setD(x); setErr('') }).catch((e) => setErr(e.message))
  useEffect(() => { charger() }, [])
  return <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
    <div className="flex items-center justify-between gap-3"><div><h2 className="font-serif text-xl font-bold">Surveillance de dérive des données</h2><p className="text-xs text-slate-500">Saisies récentes des utilisateurs comparées au jeu d’entraînement (PSI, écart de moyenne).</p></div><button onClick={charger} className="rounded-lg bg-indigo-50 px-3 py-2 text-sm font-semibold text-indigo-700">Recalculer</button></div>
    {err && <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{err}</p>}
    {d && (d.statut === 'insuffisant' ? <p className="mt-4 text-sm text-slate-500">{d.detail} ({d.observations} actuellement)</p> : <>
      <p className={'mt-4 inline-block rounded-full px-3 py-1 text-sm font-semibold ' + (d.statut === 'alerte' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700')}>{d.statut === 'alerte' ? `Alerte : ${d.variables_en_alerte.join(', ')}` : 'Stable'} · {d.observations} saisies</p>
      <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-2">Variable</th><th className="px-4 py-2">PSI</th><th className="px-4 py-2">Écart (σ)</th><th className="px-4 py-2">Moy. réf. → obs.</th><th className="px-4 py-2">État</th></tr></thead><tbody className="divide-y divide-slate-100">{d.variables.map((v) => <tr key={v.variable}><td className="px-4 py-2 font-medium">{v.variable}</td><td className="px-4 py-2">{v.psi}</td><td className="px-4 py-2">{v.ecart_moyenne_sd ?? '—'}</td><td className="px-4 py-2">{v.moyenne_reference != null ? `${v.moyenne_reference} → ${v.moyenne_observee}` : '—'}</td><td className="px-4 py-2">{v.alerte ? '⚠️' : '✓'}</td></tr>)}</tbody></table></div>
      <p className="mt-3 text-xs text-slate-500">{d.regle}. {d.action}</p></>)}
  </section>
}
