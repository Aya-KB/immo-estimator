import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useSearchParams } from 'react-router-dom'
import { appel } from '../api.js'
import BandeauPage from '../composants/BandeauPage.jsx'
import ChoixQuartier from '../composants/ChoixQuartier.jsx'
import CoutAchat from '../composants/CoutAchat.jsx'

const fmt = (n) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Number.isFinite(n) ? n : 0)
const villes = ['Casablanca', 'Rabat', 'Marrakech', 'Tanger', 'Agadir', 'Fes', 'Meknes', 'Oujda', 'Kenitra', 'El Jadida']
const ONGLETS = [['cout', 'Coût total d’achat', 'Prix + frais de notaire et taxes'], ['credit', 'Financement', 'Crédit et capacité d’emprunt'], ['rendement', 'Rentabilité locative', 'Rendement brut et net'], ['scenario', 'Et si ?', 'Prix d’un bien modifié']]
const champ = 'mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-slate-900 outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100'

function Champ({ label, aide, ...props }) {
  return <label className="block text-sm font-medium text-slate-700">{label}<input type="number" {...props} className={champ} />{aide && <span className="mt-1 block text-xs text-slate-400">{aide}</span>}</label>
}
function Carte({ titre, children, className = '' }) {
  return <section className={'rounded-2xl border border-slate-200 bg-white p-6 shadow-sm ' + className}>{titre && <h2 className="mb-4 font-serif text-xl font-bold text-slate-900">{titre}</h2>}{children}</section>
}
function Ligne({ label, valeur, fort }) {
  return <div className="flex items-baseline justify-between gap-4 border-b border-slate-100 py-2.5 text-sm last:border-0"><span className="text-slate-500">{label}</span><span className={fort ? 'font-bold text-slate-900' : 'font-medium text-slate-700'}>{valeur}</span></div>
}

export default function Simulateurs() {
  const [params] = useSearchParams()
  const [onglet, setOnglet] = useState(ONGLETS.some(([id]) => id === params.get('onglet')) ? params.get('onglet') : 'cout')
  // financement
  const [prix, setPrix] = useState(Number(params.get('prix')) || 1200000)
  const [apport, setApport] = useState(params.get('prix') ? Math.round(Number(params.get('prix')) * 0.2) : 240000)
  const [taux, setTaux] = useState(4.5)
  const [annees, setAnnees] = useState(20)
  const [revenu, setRevenu] = useState(20000)
  const [autres, setAutres] = useState(0)
  const n = Math.max(1, Number(annees) * 12)
  const rm = Math.max(0, Number(taux)) / 1200
  const capital = Math.max(0, Number(prix) - Number(apport))
  const mensualite = rm === 0 ? capital / n : capital * rm / (1 - Math.pow(1 + rm, -n))
  const mmax = Math.max(0, Number(revenu) * 0.4 - Number(autres))
  const cmax = rm === 0 ? mmax * n : mmax * (1 - Math.pow(1 + rm, -n)) / rm
  const endettement = Number(revenu) > 0 ? (mensualite + Number(autres)) / Number(revenu) * 100 : 0
  // rentabilite
  const [cout, setCout] = useState(1000000)
  const [loyer, setLoyer] = useState(6500)
  const [charges, setCharges] = useState(9000)
  const brut = Number(cout) > 0 ? Number(loyer) * 12 / Number(cout) * 100 : 0
  const net = Number(cout) > 0 ? (Number(loyer) * 12 - Number(charges)) / Number(cout) * 100 : 0
  // scenario
  const [base, setBase] = useState({ ville: 'Casablanca', type_bien: 'appartement', surface: 80, chambres: 3, score_quartier: 5, etage: 2, age: 10, jardin: 0, parking: 0, piscine: 0 })
  const [scenario, setScenario] = useState(null)
  const [charge, setCharge] = useState(false)
  const [erreur, setErreur] = useState('')
  const change = (k, v) => setBase((b) => ({ ...b, [k]: v }))
  async function calculer(e) {
    e.preventDefault(); setCharge(true); setErreur(''); setScenario(null)
    const d = { ...base, surface: Number(base.surface), chambres: Number(base.chambres), score_quartier: Number(base.score_quartier), etage: Number(base.etage), age: Number(base.age) }
    try { setScenario({ ...(await appel('/v1/estimate/explanation', { methode: 'POST', corps: d })), surface: d.surface }) }
    catch (x) { setErreur(x.message) } finally { setCharge(false) }
  }
  const [noteCredit, setNoteCredit] = useState('')
  async function enregistrerCredit() {
    try { await appel('/v1/calculs/credit', { methode: 'POST', corps: { prix: Number(prix), apport: Number(apport), taux: Number(taux), annees: Number(annees), revenu: Number(revenu) || null, charges: Number(autres) || 0 } }); setNoteCredit('Simulation enregistrée dans votre espace.') }
    catch (e) { setNoteCredit(e.message) }
  }
  const borne = (fn, min, max) => (e) => fn(Math.max(min, Math.min(max ?? Infinity, Number(e.target.value))))

  return <div className="space-y-7">
    <BandeauPage surtitre="Outils de projection" titre="Simulateurs immobiliers" texte="Préparez votre financement, testez une rentabilité ou modifiez un bien : des hypothèses, jamais une offre ni une transaction." />

    <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm" role="tablist">
      {ONGLETS.map(([id, titre, sous]) => (
        <button key={id} role="tab" aria-selected={onglet === id} onClick={() => setOnglet(id)}
          className={'relative flex-1 rounded-xl px-4 py-3 text-left transition ' + (onglet === id ? 'text-white' : 'text-slate-600 hover:bg-slate-50')}>
          {onglet === id && <motion.span layoutId="onglet-sim" className="absolute inset-0 rounded-xl bg-indigo-700 shadow-md shadow-indigo-700/25" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}
          <span className="relative block text-sm font-semibold">{titre}</span>
          <span className={'relative hidden text-xs sm:block ' + (onglet === id ? 'text-indigo-100' : 'text-slate-400')}>{sous}</span>
        </button>
      ))}
    </div>

    <AnimatePresence mode="wait">
      <motion.div key={onglet} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.22 }}
        className="grid items-start gap-6 lg:grid-cols-[1fr_1.05fr]">
        {onglet === 'cout' && <div className="lg:col-span-2"><CoutAchat prixInitial={Number(prix)} apportInitial={Number(apport)} onFinancer={(p, a) => { setPrix(p); setApport(a); setOnglet('credit') }} /></div>}

        {onglet === 'credit' && <>
          <Carte titre="Vos hypothèses">
            <div className="grid gap-4 sm:grid-cols-2">
              <Champ label="Prix du bien (DH)" min={0} value={prix} onChange={borne(setPrix, 0)} />
              <Champ label="Apport personnel (DH)" min={0} value={apport} onChange={borne(setApport, 0)} />
              <Champ label="Taux annuel (%)" min={0} max={30} step={0.1} value={taux} onChange={borne(setTaux, 0, 30)} aide="Taux hypothétique" />
              <Champ label="Durée (années)" min={1} max={40} value={annees} onChange={borne(setAnnees, 1, 40)} />
              <Champ label="Revenus nets du foyer (DH/mois)" min={0} value={revenu} onChange={borne(setRevenu, 0)} />
              <Champ label="Autres crédits (DH/mois)" min={0} value={autres} onChange={borne(setAutres, 0)} />
            </div>
          </Carte>
          <div className="space-y-5 lg:sticky lg:top-24">
            <section className="rounded-2xl bg-gradient-to-br from-[#0b1033] via-indigo-900 to-indigo-700 p-6 text-white shadow-lg shadow-indigo-900/20">
              <p className="text-sm text-indigo-200">Mensualité indicative</p>
              <motion.p key={Math.round(mensualite)} initial={{ opacity: .4, y: 4 }} animate={{ opacity: 1, y: 0 }} className="mt-1 text-4xl font-bold">{fmt(mensualite)} <span className="text-xl">DH</span></motion.p>
              <div className="mt-5 grid grid-cols-3 gap-3 text-sm">
                {[['Capital', capital], ['Total remboursé', mensualite * n], ['Intérêts', Math.max(0, mensualite * n - capital)]].map(([l, v]) => <div key={l} className="rounded-xl bg-white/10 p-3"><p className="text-xs text-indigo-200">{l}</p><b className="mt-0.5 block">{fmt(v)} DH</b></div>)}
              </div>
            </section>
            <Carte titre="Capacité d’emprunt">
              <Ligne label="Mensualité maximale (40 % des revenus)" valeur={fmt(mmax) + ' DH'} />
              <Ligne label="Capital empruntable" valeur={'≈ ' + fmt(cmax) + ' DH'} />
              <Ligne label="Budget d’achat (capital + apport)" valeur={fmt(cmax + Number(apport)) + ' DH'} fort />
              <div className="mt-4">
                <div className="flex justify-between text-xs font-semibold"><span className="text-slate-500">Taux d’endettement du projet</span><span className={endettement <= 40 ? 'text-emerald-700' : 'text-rose-700'}>{endettement.toFixed(1)} %</span></div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100"><motion.div className={'h-full rounded-full ' + (endettement <= 40 ? 'bg-emerald-500' : 'bg-rose-500')} animate={{ width: `${Math.min(100, endettement * 2)}%` }} /></div>
                <p className="mt-2 text-xs text-slate-500">{endettement <= 40 ? 'Dans le repère usuel de 40 %.' : 'Au-delà du repère usuel de 40 % : projet à revoir avec une banque.'}</p>
              </div>
            </Carte>
            <div className="flex items-center gap-3"><button type="button" onClick={enregistrerCredit} className="rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800">Enregistrer cette simulation</button>{noteCredit && <span className="text-xs text-slate-500">{noteCredit}</span>}</div>
            <p className="text-xs leading-5 text-slate-400">Simulation à taux fixe, hors assurance et frais bancaires. Une banque doit confirmer les conditions réelles.</p>
          </div>
        </>}

        {onglet === 'rendement' && <>
          <Carte titre="Vos hypothèses">
            <div className="space-y-4">
              <Champ label="Prix d’acquisition envisagé (DH)" min={0} value={cout} onChange={borne(setCout, 0)} />
              <Champ label="Loyer mensuel envisagé (DH)" min={0} value={loyer} onChange={borne(setLoyer, 0)} aide="Votre propre hypothèse : l’application ne prédit pas les loyers." />
              <Champ label="Charges annuelles estimées (DH)" min={0} value={charges} onChange={borne(setCharges, 0)} aide="Syndic, taxe, entretien, assurance…" />
            </div>
          </Carte>
          <div className="space-y-5 lg:sticky lg:top-24">
            <div className="grid gap-4 sm:grid-cols-2">
              {[['Rendement brut', brut, 'loyers annuels / prix'], ['Rendement net', net, 'après charges saisies']].map(([l, v, s], i) => (
                <section key={l} className={'rounded-2xl p-6 shadow-sm ' + (i ? 'border border-slate-200 bg-white' : 'bg-gradient-to-br from-[#0b1033] to-indigo-700 text-white')}>
                  <p className={'text-sm ' + (i ? 'text-slate-500' : 'text-indigo-200')}>{l}</p>
                  <p className="mt-1 text-4xl font-bold">{v.toFixed(2)} <span className="text-xl">%</span></p>
                  <p className={'mt-1 text-xs ' + (i ? 'text-slate-400' : 'text-indigo-200')}>{s}</p>
                </section>
              ))}
            </div>
            <Carte titre="Détail annuel">
              <Ligne label="Loyers encaissés" valeur={fmt(Number(loyer) * 12) + ' DH'} />
              <Ligne label="Charges" valeur={'− ' + fmt(Number(charges)) + ' DH'} />
              <Ligne label="Revenu net avant impôts" valeur={fmt(Number(loyer) * 12 - Number(charges)) + ' DH'} fort />
            </Carte>
            <p className="text-xs leading-5 text-slate-400">Calcul simplifié avant impôts, vacance locative, travaux, frais d’acquisition et financement. Il ne garantit aucun rendement.</p>
          </div>
        </>}

        {onglet === 'scenario' && <>
          <Carte titre="Caractéristiques du bien">
            <form onSubmit={calculer} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-slate-700">Ville<select value={base.ville} onChange={(e) => change('ville', e.target.value)} className={champ}>{villes.map((v) => <option key={v}>{v}</option>)}</select></label>
                <label className="block text-sm font-medium text-slate-700">Type de bien<select value={base.type_bien} onChange={(e) => change('type_bien', e.target.value)} className={champ}>{['appartement', 'maison', 'studio', 'villa', 'riad'].map((v) => <option key={v}>{v}</option>)}</select></label>
                {[['surface', 'Surface (m²)', 10, 2000], ['chambres', 'Chambres', 1, 15], ['etage', 'Étage', 0, 60], ['age', 'Âge (années)', 0, 150]].map(([k, l, min, max]) => <Champ key={k} label={l} min={min} max={max} required value={base[k]} onChange={(e) => change(k, e.target.value)} />)}
              </div>
              <ChoixQuartier valeur={base.score_quartier} onChange={(v) => change('score_quartier', v)} />
              <div className="flex flex-wrap gap-2">
                {['jardin', 'parking', 'piscine'].map((k) => <label key={k} className={'cursor-pointer rounded-full border px-4 py-2 text-sm transition ' + (base[k] ? 'border-indigo-600 bg-indigo-50 text-indigo-800' : 'border-slate-200 text-slate-600 hover:border-indigo-300')}><input type="checkbox" className="sr-only" checked={Boolean(base[k])} onChange={(e) => change(k, e.target.checked ? 1 : 0)} />{base[k] ? '✓ ' : '+ '}{k[0].toUpperCase() + k.slice(1)}</label>)}
              </div>
              <button disabled={charge} className="w-full rounded-xl bg-indigo-700 py-3 font-semibold text-white transition hover:bg-indigo-800 disabled:opacity-60">{charge ? 'Calcul…' : 'Calculer ce scénario'}</button>
            </form>
          </Carte>
          <div className="space-y-5 lg:sticky lg:top-24">
            {erreur && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{erreur}</p>}
            {scenario ? <>
              <section className="rounded-2xl bg-gradient-to-br from-[#0b1033] via-indigo-900 to-indigo-700 p-6 text-white shadow-lg">
                <p className="text-sm text-indigo-200">Repère du scénario · {base.type_bien} à {base.ville}</p>
                <p className="mt-1 text-4xl font-bold">{fmt(scenario.prix_estime_dh)} <span className="text-xl">DH</span></p>
                <p className="mt-2 text-sm text-indigo-100">{fmt(scenario.prix_estime_dh / scenario.surface)} DH/m² · fiabilité {scenario.fiabilite?.niveau || '—'} · non enregistré</p>
              </section>
              <Carte titre="Ce qui fait ce prix">
                {scenario.facteurs.slice(0, 6).map((f) => <div key={f.facteur} className="mb-3"><div className="flex justify-between text-sm"><span>{f.facteur}</span><b className={f.impact_pct_approx >= 0 ? 'text-emerald-700' : 'text-rose-700'}>{f.impact_pct_approx > 0 ? '+' : ''}{f.impact_pct_approx} %</b></div><div className="mt-1 h-1.5 rounded-full bg-slate-100"><div className={'h-full rounded-full ' + (f.impact_pct_approx >= 0 ? 'bg-emerald-500' : 'bg-rose-400')} style={{ width: `${Math.min(100, Math.abs(f.impact_pct_approx) * 2)}%` }} /></div></div>)}
              </Carte>
            </> : <div className="grid min-h-[260px] place-items-center rounded-2xl border border-dashed border-slate-300 bg-white/60 p-8 text-center text-sm text-slate-500">Modifiez les caractéristiques puis lancez le calcul :<br />le prix et ses facteurs s’afficheront ici.</div>}
          </div>
        </>}
      </motion.div>
    </AnimatePresence>
  </div>
}
