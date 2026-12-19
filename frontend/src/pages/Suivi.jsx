import { useEffect, useState } from 'react'
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { appel, telechargerFichier } from '../api.js'
import Icone from '../composants/Icone.jsx'
import BandeauPage from '../composants/BandeauPage.jsx'

const fmt = (n) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(n)
const jour = (d) => new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })

export default function Suivi() {
  const [data, setData] = useState(null)
  const [erreur, setErreur] = useState('')
  const [export_, setExport] = useState('')
  async function exporter(format) {
    setExport(format); setErreur('')
    try { await telechargerFichier(`/v1/history/export?format=${format}`, `immoai-mes-estimations.${format}`) }
    catch (e) { setErreur(e.message) } finally { setExport('') }
  }
  const charger = () => appel('/v1/history/suivi').then(setData).catch((e) => setErreur(e.message))
  useEffect(() => { charger() }, [])
  async function supprimer(ids, quoi) {
    if (!window.confirm(`Supprimer ${quoi} ? Cette action est définitive.`)) return
    setErreur('')
    try { for (const id of ids) await appel(`/v1/history/${id}`, { methode: 'DELETE' }); await charger() }
    catch (e) { setErreur(e.message) }
  }

  return <div className="space-y-7">
    <BandeauPage surtitre="Mon espace" titre="Suivi de mes estimations" texte="Chaque bien que vous avez estimé est regroupé, avec l’historique de ses repères et une réestimation par le modèle actuel." />
    {data && data.biens.length > 0 && <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
      <div><p className="font-semibold text-slate-900">{data.biens.length} bien(s) suivi(s)</p><p className="text-xs text-slate-500">Téléchargez toutes vos estimations : caractéristiques, prix, fourchette, prix au m² et version du modèle.</p></div>
      <div className="flex gap-2">
        {[['xlsx', 'Excel', 'bg-emerald-600 text-white hover:bg-emerald-700'], ['csv', 'CSV', 'border border-slate-200 text-slate-700 hover:bg-slate-50']].map(([f, l, c]) =>
          <button key={f} onClick={() => exporter(f)} disabled={!!export_} className={'inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:opacity-60 ' + c}><Icone nom="document" taille={16} />{export_ === f ? 'Préparation…' : 'Exporter en ' + l}</button>)}
      </div>
    </div>}
    {erreur && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-rose-700">{erreur}</p>}
    {data && data.biens.length === 0 && <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">Aucune estimation pour l’instant. Estimez un bien pour commencer son suivi.</p>}
    <div className="grid gap-5 lg:grid-cols-2">{data?.biens.map((b, i) => {
      const serie = [...b.serie.map((s) => ({ date: jour(s.date), prix: s.prix })), { date: 'Aujourd’hui', prix: b.reestimation.prix }]
      const e = b.reestimation.ecart_vs_premiere_pct
      return <article key={i} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold capitalize">{b.bien.type_bien} · {b.bien.ville}</h2><p className="text-xs text-slate-500">{b.bien.surface} m² · {b.bien.chambres} ch. · {b.bien.age} ans · {b.nb_estimations} estimation(s)</p></div><div className="flex items-center gap-2"><button onClick={() => supprimer(b.serie.map((x) => x.id), b.nb_estimations > 1 ? `ce bien et ses ${b.nb_estimations} estimations` : 'cette estimation')} title="Supprimer ce bien du suivi" aria-label="Supprimer ce bien du suivi" className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"><Icone nom="corbeille" taille={17} /></button><span className={'rounded-full px-3 py-1 text-xs font-semibold ' + (e > 0 ? 'bg-emerald-50 text-emerald-800' : e < 0 ? 'bg-rose-50 text-rose-800' : 'bg-slate-100 text-slate-600')}>{e > 0 ? '+' : ''}{e} %</span></div></div>
        <div className="mt-4 h-36"><ResponsiveContainer><LineChart data={serie}><XAxis dataKey="date" tick={{ fontSize: 10 }} /><YAxis hide domain={['auto', 'auto']} /><Tooltip formatter={(v) => fmt(v) + ' DH'} /><Line dataKey="prix" stroke="#4338ca" strokeWidth={2.5} dot={{ r: 3 }} /></LineChart></ResponsiveContainer></div>
        {b.nb_estimations > 1 && <details className="mt-2 text-xs text-slate-500"><summary className="cursor-pointer select-none font-medium text-indigo-700">Voir les {b.nb_estimations} estimations</summary><ul className="mt-2 divide-y divide-slate-100">{b.serie.map((x) => <li key={x.id} className="flex items-center justify-between py-1.5"><span>{jour(x.date)} · <b className="text-slate-700">{fmt(x.prix)} DH</b></span><button onClick={() => supprimer([x.id], 'cette estimation')} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Supprimer cette estimation"><Icone nom="corbeille" taille={14} /></button></li>)}</ul></details>}
        <p className="mt-2 text-sm">Repère actuel : <b>{fmt(b.reestimation.prix)} DH</b> <span className="text-xs text-slate-500">· modèle {String(b.reestimation.version_modele).replace(/\s*\((.*)\)/, " — $1").replace(/_/g, " ")}</span></p>
      </article>
    })}</div>
    {data && <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">{data.note} Un écart reflète un changement de version du modèle, pas une hausse ou une baisse du marché.</p>}
  </div>
}
