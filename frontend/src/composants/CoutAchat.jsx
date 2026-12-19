import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { appel } from '../api.js'

const fmt = (n) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Number.isFinite(n) ? n : 0)
const champ = 'w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-slate-900 outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100'
const COULEURS = ['#4338ca', '#7c3aed', '#0ea5e9', '#f59e0b', '#10b981', '#ec4899', '#64748b']

// Taux usuels au Maroc, donnés comme points de départ : chacun reste modifiable.
const TAUX_DEFAUT = { enregistrement: 4, conservation: 1.5, notaire: 1, agence: 0, hypotheque: 1.5, dossier: 0.5 }

function Taux({ label, aide, valeur, onChange, base }) {
  return <div className="grid grid-cols-[1fr_auto] items-center gap-3 border-b border-slate-100 py-3 last:border-0">
    <div><p className="text-sm font-medium text-slate-800">{label}</p><p className="text-xs text-slate-400">{aide}</p></div>
    <div className="flex items-center gap-2">
      <div className="relative w-24"><input type="number" min={0} max={10} step={0.1} value={valeur} onChange={(e) => onChange(Math.max(0, Math.min(10, Number(e.target.value))))} className={champ + ' py-2 pr-7 text-right text-sm'} /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">%</span></div>
      <span className="w-28 text-right text-sm font-semibold text-slate-700">{fmt(base * valeur / 100)} DH</span>
    </div>
  </div>
}

export default function CoutAchat({ prixInitial = 1200000, apportInitial = 240000, onFinancer }) {
  const [prix, setPrix] = useState(prixInitial)
  const [credit, setCredit] = useState(true)
  const [emprunt, setEmprunt] = useState(Math.max(0, prixInitial - apportInitial))
  const [t, setT] = useState(TAUX_DEFAUT)
  const [divers, setDivers] = useState(2500)
  const maj = (k) => (v) => setT((x) => ({ ...x, [k]: v }))
  const [note, setNote] = useState('')
  async function enregistrer() {
    try { await appel('/v1/calculs/cout-achat', { methode: 'POST', corps: { prix: Number(prix), emprunt: credit ? Number(emprunt) : 0, taux: t, divers: Number(divers) } }); setNote('Simulation enregistrée dans votre espace.') }
    catch (e) { setNote(e.message) }
  }
  const P = Math.max(0, Number(prix)), E = credit ? Math.min(Math.max(0, Number(emprunt)), P) : 0

  const postes = useMemo(() => {
    const honoraires = P * t.notaire / 100
    return [
      ['Droits d’enregistrement', P * t.enregistrement / 100],
      ['Conservation foncière', P * t.conservation / 100 + 200],
      ['Honoraires du notaire (TVA 10 % incluse)', honoraires * 1.1],
      ['Frais divers d’acte', Number(divers) || 0],
      ['Commission d’agence', P * t.agence / 100],
      ['Garantie hypothécaire', E * t.hypotheque / 100],
      ['Frais de dossier bancaire', E * t.dossier / 100],
    ].filter(([, v]) => v > 0)
  }, [P, E, t, divers])
  const frais = postes.reduce((s, [, v]) => s + v, 0)
  const total = P + frais
  const liquidites = Math.max(0, total - E)
  const pctFrais = P > 0 ? frais / P * 100 : 0

  return <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.05fr]">
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="font-serif text-xl font-bold text-slate-900">Votre acquisition</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium text-slate-700">Prix d’achat (DH)<input type="number" min={0} value={prix} onChange={(e) => setPrix(Math.max(0, Number(e.target.value)))} className={champ + ' mt-1.5'} /></label>
        <div className="text-sm font-medium text-slate-700">Financement
          <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            {[[true, 'Avec crédit'], [false, 'Comptant']].map(([v, l]) => <button key={l} type="button" onClick={() => setCredit(v)} className={'rounded-lg py-2.5 text-sm font-semibold transition ' + (credit === v ? 'bg-white text-indigo-800 shadow-sm' : 'text-slate-500')}>{l}</button>)}
          </div>
        </div>
        {credit && <label className="block text-sm font-medium text-slate-700 sm:col-span-2">Montant emprunté (DH)<input type="number" min={0} max={P} value={emprunt} onChange={(e) => setEmprunt(Math.max(0, Number(e.target.value)))} className={champ + ' mt-1.5'} />
          <span className="mt-1 block text-xs text-slate-400">Soit {P > 0 ? Math.round(E / P * 100) : 0} % du prix · apport {fmt(P - E)} DH</span></label>}
      </div>

      <h3 className="mt-6 text-sm font-semibold uppercase tracking-wider text-slate-500">Frais d’acquisition</h3>
      <Taux label="Droits d’enregistrement" aide="Sur le prix, payés à l’enregistrement de l’acte" valeur={t.enregistrement} onChange={maj('enregistrement')} base={P} />
      <Taux label="Conservation foncière" aide="Inscription au titre foncier (+ 200 DH de certificat)" valeur={t.conservation} onChange={maj('conservation')} base={P} />
      <Taux label="Honoraires du notaire" aide="Hors TVA, souvent entre 0,5 et 1,5 %" valeur={t.notaire} onChange={maj('notaire')} base={P} />
      <Taux label="Commission d’agence" aide="Si une agence intervient (souvent 2,5 %)" valeur={t.agence} onChange={maj('agence')} base={P} />
      {credit && <>
        <Taux label="Garantie hypothécaire" aide="Sur le montant emprunté" valeur={t.hypotheque} onChange={maj('hypotheque')} base={E} />
        <Taux label="Frais de dossier bancaire" aide="Sur le montant emprunté, selon la banque" valeur={t.dossier} onChange={maj('dossier')} base={E} />
      </>}
      <label className="mt-3 flex items-center justify-between gap-3 text-sm font-medium text-slate-800">Frais divers d’acte (timbres, copies…)<span className="relative w-36"><input type="number" min={0} value={divers} onChange={(e) => setDivers(Math.max(0, Number(e.target.value)))} className={champ + ' py-2 pr-10 text-right text-sm'} /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">DH</span></span></label>
      <button type="button" onClick={() => { setT(TAUX_DEFAUT); setDivers(2500) }} className="mt-4 text-xs font-semibold text-indigo-700 hover:underline">Rétablir les taux usuels</button>
    </section>

    <div className="space-y-5 lg:sticky lg:top-24">
      <section className="rounded-2xl bg-gradient-to-br from-[#0b1033] via-indigo-900 to-indigo-700 p-6 text-white shadow-lg shadow-indigo-900/20">
        <p className="text-sm text-indigo-200">Coût total de l’acquisition</p>
        <motion.p key={Math.round(total)} initial={{ opacity: .4, y: 4 }} animate={{ opacity: 1, y: 0 }} className="mt-1 text-4xl font-bold">{fmt(total)} <span className="text-xl">DH</span></motion.p>
        <div className="mt-5 grid grid-cols-3 gap-3 text-sm">
          {[['Prix', P], ['Frais', frais], [credit ? 'Liquidités à prévoir' : 'À payer', liquidites]].map(([l, v]) => <div key={l} className="rounded-xl bg-white/10 p-3"><p className="text-xs text-indigo-200">{l}</p><b className="mt-0.5 block">{fmt(v)} DH</b></div>)}
        </div>
        <p className="mt-4 text-sm text-indigo-100">Les frais représentent <b className="text-amber-300">{pctFrais.toFixed(1)} %</b> du prix.</p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="font-serif text-xl font-bold text-slate-900">Où vont les frais ?</h2>
        <div className="mt-2 grid items-center gap-4 sm:grid-cols-[180px_1fr]">
          <div className="relative h-44">
            <ResponsiveContainer><PieChart>
              <Pie data={postes.map(([name, value]) => ({ name, value: Math.round(value) }))} dataKey="value" innerRadius={52} outerRadius={80} paddingAngle={2} stroke="none">
                {postes.map(([n], i) => <Cell key={n} fill={COULEURS[i % COULEURS.length]} />)}
              </Pie>
              <Tooltip formatter={(v) => fmt(v) + ' DH'} />
            </PieChart></ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-items-center text-center"><div><p className="text-lg font-bold text-slate-900">{pctFrais.toFixed(1)} %</p><p className="text-[10px] uppercase tracking-wider text-slate-400">du prix</p></div></div>
          </div>
          <ul className="space-y-2 text-sm">
            {postes.map(([n, v], i) => <li key={n} className="flex items-center gap-2"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: COULEURS[i % COULEURS.length] }} /><span className="flex-1 text-slate-600">{n}</span><b className="text-slate-800">{fmt(v)}</b></li>)}
          </ul>
        </div>
        {onFinancer && credit && <button type="button" onClick={() => onFinancer(P, P - E)} className="mt-5 w-full rounded-xl border border-indigo-200 bg-indigo-50 py-2.5 text-sm font-semibold text-indigo-800 transition hover:bg-indigo-100">Simuler le crédit de {fmt(E)} DH →</button>}
      </section>
      <div className="flex items-center gap-3"><button type="button" onClick={enregistrer} className="rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800">Enregistrer cette simulation</button>{note && <span className="text-xs text-slate-500">{note}</span>}</div>
      <p className="text-xs leading-5 text-slate-400">Taux usuels donnés comme point de départ et modifiables : ils varient selon le bien (neuf, ancien, logement social) et évoluent avec la loi de finances. Votre notaire vous remettra le décompte exact.</p>
    </div>
  </div>
}
