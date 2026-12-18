import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { appel } from '../api.js'

const fmt = (n) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(n)
const types = ['appartement', 'maison', 'studio', 'villa', 'riad']

export default function Budget() {
  const [budget, setBudget] = useState(1500000)
  const [type, setType] = useState('appartement')
  const [quartier, setQuartier] = useState(5)
  const [age, setAge] = useState(10)
  const [data, setData] = useState(null)
  const [erreur, setErreur] = useState('')
  const [charge, setCharge] = useState(false)

  async function calculer(e) {
    e.preventDefault(); setCharge(true); setErreur('')
    try { setData(await appel(`/v1/budget/potentiel?budget=${Number(budget)}&type_bien=${type}&score_quartier=${quartier}&age=${age}`)) }
    catch (x) { setErreur(x.message) } finally { setCharge(false) }
  }
  const graph = data?.villes.filter((v) => v.accessible).map((v) => ({ ville: v.ville, surface: v.surface_max, hors: v.hors_domaine })) || []

  return <div className="mx-auto max-w-6xl space-y-7">
    <header><p className="text-sm font-semibold uppercase tracking-widest text-indigo-700">Projet d’achat</p><h1 className="mt-2 font-serif text-3xl font-bold">Que puis-je viser avec mon budget ?</h1><p className="mt-2 max-w-3xl text-slate-500">Le modèle calcule, ville par ville, la surface accessible pour un bien « type ». Ce sont des profils simulés, pas des annonces disponibles.</p></header>
    <form onSubmit={calculer} className="grid gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
      <label className="text-sm font-medium lg:col-span-2">Budget (DH)<input type="number" min={100000} max={100000000} step={50000} required value={budget} onChange={(e) => setBudget(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 p-3" /><span className="mt-1 block text-xs text-slate-500">{fmt(Number(budget) || 0)} DH</span></label>
      <label className="text-sm font-medium">Type de bien<select value={type} onChange={(e) => setType(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 p-3">{types.map((t) => <option key={t}>{t}</option>)}</select></label>
      <label className="text-sm font-medium">Indice de quartier : {quartier}<input type="range" min={1} max={10} value={quartier} onChange={(e) => setQuartier(e.target.value)} className="mt-4 w-full accent-indigo-700" /></label>
      <label className="text-sm font-medium">Âge maximum : {age} ans<input type="range" min={0} max={60} step={5} value={age} onChange={(e) => setAge(e.target.value)} className="mt-4 w-full accent-indigo-700" /></label>
      <button disabled={charge} className="rounded-xl bg-indigo-700 px-5 py-3 font-semibold text-white disabled:opacity-60 sm:col-span-2 lg:col-span-5">{charge ? 'Calcul…' : 'Voir ce qui est accessible'}</button>
    </form>
    {erreur && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-rose-700">{erreur}</p>}
    {data && <>
      {graph.length > 0 && <section className="rounded-2xl border border-slate-200 bg-white p-6"><h2 className="font-serif text-xl font-bold">Surface estimée accessible par ville</h2><div className="mt-4 h-72"><ResponsiveContainer><BarChart data={graph} margin={{ left: 0, right: 10 }}><CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" /><XAxis dataKey="ville" tick={{ fontSize: 11 }} interval={0} angle={-25} textAnchor="end" height={60} /><YAxis unit=" m²" tick={{ fontSize: 12 }} width={64} /><Tooltip formatter={(v) => v + ' m²'} /><Bar dataKey="surface" radius={[6, 6, 0, 0]}>{graph.map((g) => <Cell key={g.ville} fill={g.hors ? '#f59e0b' : '#4338ca'} />)}</Bar></BarChart></ResponsiveContainer></div><p className="text-xs text-slate-500">En orange : surface au-delà de ce que le modèle a souvent vu pour ce type (repère moins fiable).</p></section>}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{data.villes.map((v) => <article key={v.ville} className={'rounded-2xl border p-4 ' + (v.accessible ? 'border-slate-200 bg-white' : 'border-dashed border-slate-300 bg-slate-50')}><h3 className="font-semibold">{v.ville}</h3>{v.accessible ? <><p className="mt-2 text-2xl font-bold text-indigo-800">{v.au_plafond ? '≥' : '≈'} {v.surface_max} m²</p>{v.au_plafond && <p className="text-xs text-indigo-700">Votre budget dépasse les surfaces apprises pour ce type</p>}<p className="text-xs text-slate-500">{v.chambres} ch. · {fmt(v.prix_m2)} DH/m²</p><p className="mt-1 text-xs text-slate-500">Repère : {fmt(v.prix_estime)} DH</p>{v.exemples_comparables < 20 && <p className="mt-2 rounded-lg bg-amber-50 px-2 py-1 text-xs text-amber-800">Peu d’exemples ({v.exemples_comparables})</p>}</> : <p className="mt-2 text-sm text-slate-500">Hors budget pour ce profil (dès ≈ {fmt(v.prix_estime)} DH)</p>}</article>)}</section>
      <p className="rounded-2xl bg-amber-50 p-4 text-sm leading-6 text-amber-900">{data.avertissement} Profil utilisé : indice de quartier {data.profil.score_quartier}, {data.profil.age} ans, {data.profil.chambres}.</p>
    </>}
  </div>
}
