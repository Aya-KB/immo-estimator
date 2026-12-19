import { useEffect, useState } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { appel } from '../api.js'

const fmt = (n) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(n)
const variables = [['surface', 'Surface'], ['age', 'Âge'], ['score_quartier', 'Standing quartier'], ['etage', 'Étage'], ['chambres', 'Chambres'], ['parking', 'Parking'], ['jardin', 'Jardin'], ['piscine', 'Piscine']]

export default function Sensibilite({ bien }) {
  const [variable, setVariable] = useState('surface')
  const [data, setData] = useState(null)
  const [erreur, setErreur] = useState('')
  useEffect(() => {
    let actif = true
    setErreur('')
    appel('/v1/estimate/sensibilite', { methode: 'POST', corps: { bien, variable } })
      .then((d) => actif && setData(d)).catch((e) => actif && setErreur(e.message))
    return () => { actif = false }
  }, [bien, variable])
  const binaire = ['parking', 'jardin', 'piscine'].includes(variable)
  const points = data?.points?.map((p) => ({ ...p, etiquette: binaire ? (p.valeur ? 'Oui' : 'Non') : p.valeur })) || []

  return <section className="rounded-2xl border border-slate-200 bg-white p-6">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h2 className="font-serif text-xl font-bold">Et si une caractéristique changeait ?</h2><p className="mt-1 text-xs text-slate-500">Courbe recalculée par le modèle en ne faisant varier qu’un paramètre. Rien n’est enregistré.</p></div>
      <div className="flex flex-wrap gap-1.5">{variables.map(([v, l]) => <button key={v} onClick={() => setVariable(v)} className={'rounded-full px-3 py-1.5 text-xs font-semibold transition ' + (variable === v ? 'bg-indigo-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-indigo-50')}>{l}</button>)}</div>
    </div>
    {erreur && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{erreur}</p>}
    {data && <>
      <div className="mt-5 h-64 w-full">
        <ResponsiveContainer>
          <LineChart data={points} margin={{ top: 10, right: 16, left: 8, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" />
            <XAxis dataKey="etiquette" tick={{ fontSize: 12 }} />
            <YAxis tickFormatter={(v) => (v / 1e6).toFixed(1) + ' M'} tick={{ fontSize: 12 }} width={56} />
            <Tooltip formatter={(v) => fmt(v) + ' DH'} labelFormatter={(l) => `${data.libelle} : ${l}`} />
            <Line type="monotone" dataKey="prix" stroke="#4338ca" strokeWidth={2.5} dot={{ r: 3 }} />
            <ReferenceDot x={binaire ? (data.valeur_actuelle ? 'Oui' : 'Non') : data.valeur_actuelle} y={data.prix_actuel} r={7} fill="#0d9488" stroke="#fff" />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-3 flex flex-wrap gap-3 text-sm">
        {[points[0], points[points.length - 1]].filter(Boolean).map((p, i) => <span key={i} className="rounded-xl bg-slate-50 px-3 py-2">{data.libelle} = {p.etiquette} → <b>{fmt(p.prix)} DH</b> <span className={p.ecart_pct >= 0 ? 'text-emerald-700' : 'text-rose-700'}>({p.ecart_pct > 0 ? '+' : ''}{p.ecart_pct} %)</span></span>)}
      </div>
      <p className="mt-3 text-xs text-slate-400">{data.limite} Le point vert indique votre bien.</p>
    </>}
  </section>
}
