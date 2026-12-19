import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Link } from 'react-router-dom'
import { appel } from '../api.js'
import BandeauPage from '../composants/BandeauPage.jsx'
import Icone from '../composants/Icone.jsx'
import { ListeAlertes, fmt } from '../composants/AnalyseProjet.jsx'

const champ = 'mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-slate-900 outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100'

function Champ({ label, aide, suffixe = 'DH', ...props }) {
  return <label className="block text-sm font-medium text-slate-700">{label}
    <span className="relative block"><input type="number" {...props} className={champ + ' pr-14'} /><span className="pointer-events-none absolute right-3 top-1/2 mt-0.5 -translate-y-1/2 text-xs text-slate-400">{suffixe}</span></span>
    {aide && <span className="mt-1 block text-xs font-normal text-slate-400">{aide}</span>}
  </label>
}

function Jauge({ valeur }) {
  const v = Math.max(0, Math.min(60, valeur || 0))
  const couleur = valeur > 40 ? 'bg-rose-500' : valeur > 33 ? 'bg-amber-500' : 'bg-emerald-500'
  return <div>
    <div className="relative h-3 overflow-hidden rounded-full bg-slate-100">
      <motion.div className={'h-full rounded-full ' + couleur} initial={{ width: 0 }} animate={{ width: `${(v / 60) * 100}%` }} transition={{ duration: 0.6 }} />
      <span className="absolute inset-y-0 w-0.5 bg-slate-900/40" style={{ left: `${(33 / 60) * 100}%` }} />
      <span className="absolute inset-y-0 w-0.5 bg-slate-900/60" style={{ left: `${(40 / 60) * 100}%` }} />
    </div>
    <div className="relative mt-1 h-4 text-[11px] text-slate-400"><span className="absolute left-0">0 %</span><span className="absolute -translate-x-1/2" style={{ left: '55%' }}>33 %</span><span className="absolute -translate-x-1/2 font-semibold text-slate-500" style={{ left: '66.7%' }}>40 %</span><span className="absolute right-0">60 %</span></div>
  </div>
}

export default function Capacite() {
  const [f, setF] = useState({ revenu: 15000, charges: 0, apport: 150000, annees: 20, taux: 4.5, prix_vise: '' })
  const [res, setRes] = useState(null)
  const [hist, setHist] = useState([])
  const [erreur, setErreur] = useState('')
  const [charge, setCharge] = useState(false)
  const maj = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const historique = () => appel('/v1/simulations?type=capacite').then(setHist).catch(() => {})
  useEffect(() => { historique() }, [])

  async function calculer(e) {
    e?.preventDefault(); setCharge(true); setErreur('')
    const corps = { revenu: Number(f.revenu), charges: Number(f.charges) || 0, apport: Number(f.apport) || 0,
      annees: Number(f.annees), taux: Number(f.taux), prix_vise: f.prix_vise ? Number(f.prix_vise) : null }
    try { setRes(await appel('/v1/capacite', { methode: 'POST', corps })); historique() }
    catch (x) { setErreur(x.message) } finally { setCharge(false) }
  }
  async function supprimer(id) {
    await appel(`/v1/simulations/${id}`, { methode: 'DELETE' }).catch((e) => setErreur(e.message)); historique()
  }
  const sc = res?.scenario

  return <div className="space-y-7">
    <BandeauPage surtitre="Avant de chercher" titre="Diagnostic de capacité d’achat" texte="Vos revenus, vos charges et votre apport suffisent pour connaître votre budget réaliste, votre mensualité maximale et les points à renforcer." />

    <div className="grid items-start gap-6 lg:grid-cols-[400px_1fr]">
      <form onSubmit={calculer} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:sticky lg:top-24">
        <h2 className="font-serif text-xl font-bold text-slate-900">Votre situation</h2>
        <Champ label="Revenus nets du foyer" suffixe="DH/mois" min={0} required value={f.revenu} onChange={maj('revenu')} />
        <Champ label="Charges de crédit en cours" suffixe="DH/mois" min={0} value={f.charges} onChange={maj('charges')} aide="Crédits auto, consommation, autre immobilier…" />
        <Champ label="Apport personnel" min={0} value={f.apport} onChange={maj('apport')} />
        <div className="grid grid-cols-2 gap-3">
          <Champ label="Durée" suffixe="ans" min={5} max={30} value={f.annees} onChange={maj('annees')} />
          <Champ label="Taux" suffixe="%" min={0} max={15} step={0.1} value={f.taux} onChange={maj('taux')} aide="Hypothétique" />
        </div>
        <Champ label="Prix du bien visé (facultatif)" min={0} value={f.prix_vise} onChange={maj('prix_vise')} aide="Pour tester un bien précis : endettement, apport, frais." />
        <button disabled={charge} className="w-full rounded-xl bg-indigo-700 py-3 font-semibold text-white transition hover:bg-indigo-800 disabled:opacity-60">{charge ? 'Calcul…' : 'Calculer ma capacité'}</button>
        {erreur && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{erreur}</p>}
      </form>

      <div className="space-y-5">
        {!res ? <div className="grid min-h-[320px] place-items-center rounded-2xl border border-dashed border-slate-300 bg-white/60 p-8 text-center text-slate-500">
          <div><Icone nom="budget" taille={36} className="mx-auto text-indigo-300" /><p className="mt-3">Renseignez votre situation puis lancez le calcul :<br />capacité d’emprunt, budget accessible et alertes s’afficheront ici.</p></div>
        </div> : <>
          <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl bg-gradient-to-br from-[#0b1033] via-indigo-900 to-indigo-700 p-6 text-white shadow-lg">
            <p className="text-sm text-indigo-200">Budget immobilier accessible (prix du bien)</p>
            <p className="mt-1 text-4xl font-bold">{fmt(res.prix_accessible)} <span className="text-xl">DH</span></p>
            <p className="mt-1 text-sm text-indigo-100">en gardant {fmt(res.frais_au_prix_accessible)} DH pour les frais d’acquisition</p>
            <div className="mt-5 grid gap-3 sm:grid-cols-4">
              {[['Mensualité max.', fmt(res.mensualite_max) + ' DH'], ['Capacité d’emprunt', fmt(res.capacite_emprunt) + ' DH'], ['Budget total', fmt(res.budget_total) + ' DH'], ['Apport conseillé', fmt(res.apport_conseille) + ' DH']].map(([l, v]) =>
                <div key={l} className="rounded-xl bg-white/10 p-3"><p className="text-xs text-indigo-200">{l}</p><b className="mt-0.5 block">{v}</b></div>)}
            </div>
          </motion.section>

          <ListeAlertes alertes={res.alertes} />

          <div className="grid gap-5 xl:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="font-serif text-lg font-bold">{sc ? 'Votre scénario' : 'Taux d’endettement actuel'}</h3>
              <p className="mt-3 text-3xl font-bold text-slate-900">{String(sc ? sc.endettement_pct : (res.endettement_actuel_pct ?? 0)).replace('.', ',')} %</p>
              <div className="mt-3"><Jauge valeur={sc ? sc.endettement_pct : res.endettement_actuel_pct} /></div>
              {sc && <ul className="mt-4 space-y-1.5 text-sm">
                {[['Prix visé', sc.prix], ['Frais d’acquisition', sc.frais.total], ['Emprunt nécessaire', sc.emprunt], ['Mensualité', sc.mensualite], ['Coût total', sc.cout_total]].map(([l, v]) => <li key={l} className="flex justify-between border-b border-slate-100 pb-1.5"><span className="text-slate-500">{l}</span><b>{fmt(v)} DH</b></li>)}
                <li className={'flex justify-between font-semibold ' + (sc.ecart_budget < 0 ? 'text-rose-700' : 'text-emerald-700')}><span>{sc.ecart_budget < 0 ? 'Dépassement' : 'Marge'}</span><span>{fmt(Math.abs(sc.ecart_budget))} DH</span></li>
              </ul>}
              {!sc && <p className="mt-3 text-sm text-slate-500">Repères : moins de 33 % confortable, 40 % maximum usuel des banques.</p>}
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="font-serif text-lg font-bold">Et avec une autre durée ?</h3>
              <div className="mt-3 h-44"><ResponsiveContainer><BarChart data={res.durees.map((d) => ({ ...d, nom: d.annees + ' ans' }))}>
                <XAxis dataKey="nom" tickLine={false} axisLine={false} fontSize={12} /><YAxis hide />
                <Tooltip formatter={(v) => fmt(v) + ' DH'} labelStyle={{ fontWeight: 600 }} />
                <Bar dataKey="prix_accessible" name="Budget accessible" radius={[8, 8, 0, 0]} maxBarSize={56}>{res.durees.map((d) => <Cell key={d.annees} fill={d.annees === Number(f.annees) ? '#4338ca' : '#c7d2fe'} />)}</Bar>
              </BarChart></ResponsiveContainer></div>
              <ul className="mt-2 space-y-1 text-xs text-slate-500">{res.durees.map((d) => <li key={d.annees} className="flex justify-between"><span>{d.annees} ans : {fmt(d.prix_accessible)} DH</span><span>intérêts ≈ {fmt(d.cout_interets)} DH</span></li>)}</ul>
            </section>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to={`/simulateurs?prix=${sc ? sc.prix : res.prix_accessible}&onglet=cout`} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Détail des frais →</Link>
            <Link to={`/budget`} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Que puis-je viser par ville ? →</Link>
          </div>
          <p className="text-xs leading-5 text-slate-400">Repères calculés avec le seuil usuel de 40 % d’endettement, à taux fixe, hors assurance emprunteur. Seule une banque peut confirmer une capacité de financement.</p>
        </>}

        {!!hist.length && <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="font-serif text-lg font-bold">Mes diagnostics enregistrés</h3>
          <ul className="mt-3 divide-y divide-slate-100">{hist.slice(0, 8).map((h) => <li key={h.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
            <button onClick={() => { setF({ ...h.entrees, prix_vise: h.entrees.prix_vise || '' }); setRes(h.resultat) }} className="text-left hover:text-indigo-700"><b>{h.titre}</b><br /><span className="text-xs text-slate-400">{new Date(h.date).toLocaleString('fr-FR')} · revenus {fmt(h.entrees.revenu)} DH/mois</span></button>
            <button onClick={() => supprimer(h.id)} aria-label="Supprimer ce diagnostic" className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Icone nom="corbeille" taille={16} /></button>
          </li>)}</ul>
        </section>}
      </div>
    </div>
  </div>
}
