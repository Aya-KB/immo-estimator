import { useState } from 'react'
import { appel } from '../api.js'

const fmt = (n) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(n)
const villes = ['Casablanca', 'Rabat', 'Marrakech', 'Tanger', 'Agadir', 'Fes', 'Meknes', 'Oujda', 'Kenitra', 'El Jadida']
const initial = { ville: 'Casablanca', type_bien: 'appartement', surface: 80, chambres: 3, score_quartier: 5, etage: 2, age: 10, jardin: 0, parking: 0, piscine: 0 }

export default function Simulateurs() {
  const [prix, setPrix] = useState(1200000); const [apport, setApport] = useState(240000); const [taux, setTaux] = useState(4.5); const [annees, setAnnees] = useState(20)
  const n = Math.max(1, Number(annees) * 12); const rm = Math.max(0, Number(taux)) / 1200; const capital = Math.max(0, Number(prix) - Number(apport)); const mensualite = rm === 0 ? capital / n : capital * rm / (1 - Math.pow(1 + rm, -n))
  const [base, setBase] = useState(initial); const [scenario, setScenario] = useState(null); const [scenarioCharge, setScenarioCharge] = useState(false); const [scenarioErreur, setScenarioErreur] = useState('')
  const [cout, setCout] = useState(1000000); const [loyer, setLoyer] = useState(6500); const [charges, setCharges] = useState(9000)
  const rendementBrut = Number(cout) > 0 ? Number(loyer) * 12 / Number(cout) * 100 : 0; const rendementNet = Number(cout) > 0 ? (Number(loyer) * 12 - Number(charges)) / Number(cout) * 100 : 0
  const change = (cle, val) => setBase((b) => ({ ...b, [cle]: val }))

  async function comparerScenario() {
    setScenarioCharge(true); setScenarioErreur(''); setScenario(null)
    const data = { ...base, surface: Number(base.surface), chambres: Number(base.chambres), score_quartier: Number(base.score_quartier), etage: Number(base.etage), age: Number(base.age) }
    try { setScenario(await appel('/v1/estimate/explanation', { methode: 'POST', corps: data })) }
    catch (e) { setScenarioErreur(e.message) }
    finally { setScenarioCharge(false) }
  }

  return <div className="mx-auto max-w-6xl space-y-8">
    <header><p className="text-sm font-semibold uppercase tracking-widest text-indigo-700">Outils de projection</p><h1 className="mt-2 font-serif text-3xl font-bold">Simulateurs immobiliers</h1><p className="mt-2 text-slate-500">Explorez des hypothèses financières sans les confondre avec une offre ou une transaction.</p></header>

    <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"><div><p className="text-xs font-bold uppercase tracking-wider text-indigo-700">What-if</p><h2 className="mt-1 font-serif text-2xl font-bold">Et si le bien avait d’autres caractéristiques ?</h2><p className="mt-2 max-w-3xl text-sm text-slate-500">Modifiez les valeurs et recalculez une estimation ponctuelle. Cette prévisualisation n’est pas enregistrée dans votre historique.</p></div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-sm">Ville<select value={base.ville} onChange={(e) => change('ville', e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 p-3">{villes.map((v) => <option key={v}>{v}</option>)}</select></label>
        <label className="text-sm">Type de bien<select value={base.type_bien} onChange={(e) => change('type_bien', e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 p-3">{['appartement', 'maison', 'studio', 'villa', 'riad'].map((v) => <option key={v}>{v}</option>)}</select></label>
        {[
          ['surface', 'Surface (m²)', 10, 2000], ['chambres', 'Chambres', 1, 15], ['score_quartier', 'Indice quartier (1–10)', 1, 10], ['etage', 'Étage', 0, 60], ['age', 'Âge (années)', 0, 150],
        ].map(([key, label, min, max]) => <label key={key} className="text-sm">{label}<input type="number" min={min} max={max} value={base[key]} onChange={(e) => change(key, e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 p-3" /></label>)}
        {['jardin', 'parking', 'piscine'].map((key) => <label key={key} className="flex items-center gap-3 rounded-xl bg-slate-50 p-3 text-sm"><input type="checkbox" checked={Boolean(base[key])} onChange={(e) => change(key, e.target.checked ? 1 : 0)} />{key[0].toUpperCase() + key.slice(1)}</label>)}
      </div>
      <button onClick={comparerScenario} disabled={scenarioCharge} className="mt-5 rounded-xl bg-indigo-700 px-5 py-3 font-semibold text-white disabled:opacity-60">{scenarioCharge ? 'Calcul en cours…' : 'Calculer ce scénario'}</button>
      {scenarioErreur && <p role="alert" className="mt-3 text-sm text-rose-700">{scenarioErreur}</p>}
      {scenario && <div className="mt-5 rounded-2xl bg-indigo-50 p-5"><p className="text-sm text-indigo-900">Repère de prix du scénario · {base.type_bien} à {base.ville}</p><p className="mt-1 text-3xl font-bold text-indigo-950">{fmt(scenario.prix_estime_dh)} DH</p><p className="mt-1 text-sm text-indigo-800">{fmt(scenario.prix_estime_dh / Number(base.surface))} DH/m² · calcul non enregistré</p><p className="mt-3 text-xs leading-5 text-indigo-700">La variation reflète le modèle pédagogique entraîné sur des données simulées. Elle ne prédit pas la valeur d’un bien réel.</p></div>}
    </section>

    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"><p className="text-xs font-bold uppercase tracking-wider text-indigo-700">Projet locatif</p><h2 className="mt-1 font-serif text-2xl font-bold">Calculer un rendement indicatif</h2><p className="mt-2 text-sm text-slate-500">Saisissez vos propres hypothèses de loyer et de charges annuelles.</p><div className="mt-5 space-y-4">{[['Prix d’acquisition envisagé (DH)', cout, setCout], ['Loyer mensuel envisagé (DH)', loyer, setLoyer], ['Charges annuelles estimées (DH)', charges, setCharges]].map(([label, val, fn]) => <label key={label} className="block text-sm">{label}<input type="number" min="0" value={val} onChange={(e) => fn(Math.max(0, Number(e.target.value)))} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 p-3" /></label>)}</div><div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-xl bg-indigo-50 p-4"><p className="text-xs text-slate-600">Rendement brut annualisé</p><b className="mt-1 block text-2xl text-indigo-800">{rendementBrut.toFixed(2)} %</b></div><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-600">Après charges saisies</p><b className="mt-1 block text-2xl text-slate-800">{rendementNet.toFixed(2)} %</b></div></div><p className="mt-4 text-xs leading-5 text-slate-500">Calcul simplifié avant impôts, vacance locative, travaux, frais d’acquisition et financement. Il ne garantit aucun rendement.</p></section>

      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"><p className="text-xs font-bold uppercase tracking-wider text-indigo-700">Financement</p><h2 className="mt-1 font-serif text-2xl font-bold">Simuler un crédit immobilier</h2><p className="mt-2 text-sm text-slate-500">Ajustez le montant, l’apport, le taux et la durée.</p><div className="mt-5 space-y-4">{[['Prix du bien (DH)', prix, setPrix, 0, undefined, 1], ['Apport personnel (DH)', apport, setApport, 0, undefined, 1], ['Taux annuel hypothétique (%)', taux, setTaux, 0, 30, 0.1], ['Durée (années)', annees, setAnnees, 1, 40, 1]].map(([label, val, fn, min, max, step]) => <label key={label} className="block text-sm">{label}<input type="number" min={min} max={max} step={step} value={val} onChange={(e) => fn(Math.max(min, Math.min(max ?? Infinity, Number(e.target.value))))} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 p-3" /></label>)}</div><div className="mt-5 rounded-2xl bg-gradient-to-br from-indigo-950 to-sky-700 p-6 text-white"><p className="text-sm text-indigo-100">Mensualité indicative</p><p className="mt-2 text-3xl font-bold">{fmt(mensualite)} DH</p><p className="mt-3 text-sm text-indigo-100">Capital simulé : {fmt(capital)} DH<br />Coût total des mensualités : {fmt(mensualite * n)} DH<br />Intérêts estimés : {fmt(Math.max(0, mensualite * n - capital))} DH</p></div><p className="mt-4 text-xs leading-5 text-slate-500">Simulation à taux fixe, hors assurance et frais bancaires. Une banque doit confirmer les conditions réelles.</p></section>
    </div>
  </div>
}
