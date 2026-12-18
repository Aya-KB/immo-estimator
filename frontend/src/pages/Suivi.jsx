import { useEffect, useState } from 'react'
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { appel } from '../api.js'

const fmt = (n) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(n)
const jour = (d) => new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })

export default function Suivi() {
  const [data, setData] = useState(null)
  const [erreur, setErreur] = useState('')
  useEffect(() => { appel('/v1/history/suivi').then(setData).catch((e) => setErreur(e.message)) }, [])

  return <div className="mx-auto max-w-6xl space-y-7">
    <header><p className="text-sm font-semibold uppercase tracking-widest text-indigo-700">Mon espace</p><h1 className="mt-2 font-serif text-3xl font-bold">Suivi de mes estimations</h1><p className="mt-2 max-w-3xl text-slate-500">Chaque bien que vous avez estimé est regroupé, avec l’historique de ses repères et une réestimation par le modèle actuel.</p></header>
    {erreur && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-rose-700">{erreur}</p>}
    {data && data.biens.length === 0 && <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">Aucune estimation pour l’instant. Estimez un bien pour commencer son suivi.</p>}
    <div className="grid gap-5 lg:grid-cols-2">{data?.biens.map((b, i) => {
      const serie = [...b.serie.map((s) => ({ date: jour(s.date), prix: s.prix })), { date: 'Aujourd’hui', prix: b.reestimation.prix }]
      const e = b.reestimation.ecart_vs_premiere_pct
      return <article key={i} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold capitalize">{b.bien.type_bien} · {b.bien.ville}</h2><p className="text-xs text-slate-500">{b.bien.surface} m² · {b.bien.chambres} ch. · {b.bien.age} ans · {b.nb_estimations} estimation(s)</p></div><span className={'rounded-full px-3 py-1 text-xs font-semibold ' + (e > 0 ? 'bg-emerald-50 text-emerald-800' : e < 0 ? 'bg-rose-50 text-rose-800' : 'bg-slate-100 text-slate-600')}>{e > 0 ? '+' : ''}{e} %</span></div>
        <div className="mt-4 h-36"><ResponsiveContainer><LineChart data={serie}><XAxis dataKey="date" tick={{ fontSize: 10 }} /><YAxis hide domain={['auto', 'auto']} /><Tooltip formatter={(v) => fmt(v) + ' DH'} /><Line dataKey="prix" stroke="#4338ca" strokeWidth={2.5} dot={{ r: 3 }} /></LineChart></ResponsiveContainer></div>
        <p className="mt-2 text-sm">Repère actuel : <b>{fmt(b.reestimation.prix)} DH</b> <span className="text-xs text-slate-500">({b.reestimation.version_modele})</span></p>
      </article>
    })}</div>
    {data && <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">{data.note} Un écart reflète un changement de version du modèle, pas une hausse ou une baisse du marché.</p>}
  </div>
}
