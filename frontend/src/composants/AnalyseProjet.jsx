import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { appel } from '../api.js'
import Icone from './Icone.jsx'

export const fmt = (n) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Number(n) || 0)

const STYLE = {
  danger: ['border-rose-200 bg-rose-50 text-rose-800', 'bg-rose-500'],
  attention: ['border-amber-200 bg-amber-50 text-amber-900', 'bg-amber-500'],
  info: ['border-sky-200 bg-sky-50 text-sky-900', 'bg-sky-500'],
  ok: ['border-emerald-200 bg-emerald-50 text-emerald-800', 'bg-emerald-500'],
}

export function ListeAlertes({ alertes, compact = false }) {
  if (!alertes?.length) return null
  return <ul className="space-y-2">{alertes.map((a, i) => {
    const [c, point] = STYLE[a.niveau] || STYLE.info
    return <li key={a.titre + i} className={'flex gap-2.5 rounded-xl border p-3 ' + c + (compact ? ' text-xs' : ' text-sm')}>
      <span className={'mt-1.5 h-2 w-2 shrink-0 rounded-full ' + point} />
      <span><b>{a.titre}.</b> {a.message}</span>
    </li>
  })}</ul>
}

function Bloc({ titre, icone, children }) {
  return <section className="rounded-xl border border-slate-200 bg-white p-3.5">
    <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500"><Icone nom={icone} taille={14} className="text-indigo-600" />{titre}</h4>
    {children}
  </section>
}

export default function AnalyseProjet({ analyse, compact = false }) {
  const [plan, setPlan] = useState(false)
  const [etat, setEtat] = useState('')
  const naviguer = useNavigate()
  if (!analyse) return null
  const { budget: b, ville: v, bien_vise: bien } = analyse

  async function creerProjet() {
    setEtat('…')
    const p = analyse.projet
    const nom = `${(p.type_bien || 'Logement')[0].toUpperCase() + (p.type_bien || 'logement').slice(1)}${p.ville ? ' à ' + p.ville : ''}`
    try {
      const r = await appel('/v1/projets', { methode: 'POST', corps: { nom, criteres: p } })
      naviguer(`/projets?id=${r.id}`)
    } catch (e) { setEtat(e.message) }
  }

  if (!b.prix_max) return analyse.manquants?.length ? null : null

  return <div className={'mt-3 space-y-2.5 ' + (compact ? 'text-xs' : 'text-sm')}>
    <div className={'grid gap-2.5 ' + (compact ? '' : 'sm:grid-cols-2')}>
      <Bloc titre={analyse.mode === 'credit' ? 'Capacité et budget' : 'Votre budget'} icone="budget">
        <p className="text-slate-500">Prix maximal du bien</p>
        <p className="text-2xl font-bold text-indigo-800">{fmt(b.prix_max)} DH</p>
        {b.capacite && <p className="mt-1 text-slate-600">Mensualité max. {fmt(b.capacite.mensualite_max)} DH · emprunt {fmt(b.capacite.capacite_emprunt)} DH</p>}
        {b.frais && <p className="mt-1 text-slate-600">+ {fmt(b.frais.total)} DH de frais ({String(b.frais.pct_prix).replace('.', ',')} %)</p>}
      </Bloc>
      {v && <Bloc titre={`Votre bien à ${v.ville}`} icone="estimer">
        <p className="text-slate-500">{bien.type_bien} · {v.surface_cible} m² · {v.chambres_cible} ch.</p>
        <p className={'text-2xl font-bold ' + (v.ecart < 0 ? 'text-rose-700' : 'text-emerald-700')}>{fmt(v.prix_bien_cible)} DH</p>
        <p className="mt-1 text-slate-600">{fmt(v.prix_m2)} DH/m² · accessible : {v.surface_accessible ? `≈ ${v.surface_accessible} m²` : 'aucune surface'}</p>
        <p className={'mt-1 font-semibold ' + (v.ecart < 0 ? 'text-rose-700' : 'text-emerald-700')}>{v.ecart < 0 ? `Manque ${fmt(-v.ecart)} DH` : `Marge ${fmt(v.ecart)} DH`}</p>
      </Bloc>}
    </div>

    {b.frais && <Bloc titre="Frais à prévoir en plus du prix" icone="document">
      <ul className="space-y-1">{b.frais.postes.map((p) => <li key={p.libelle} className="flex justify-between gap-3"><span className="text-slate-600">{p.libelle}</span><b className="text-slate-800">{fmt(p.montant)} DH</b></li>)}</ul>
    </Bloc>}

    {!!analyse.alertes?.length && <ListeAlertes alertes={analyse.alertes} compact={compact} />}

    {!!analyse.alternatives?.length && v?.ecart < 0 && <Bloc titre="Le même bien entre dans votre budget à" icone="marche">
      <div className="flex flex-wrap gap-1.5">{analyse.alternatives.map((a) => <Link key={a.ville} to={`/estimer?ville=${encodeURIComponent(a.ville)}`} className="rounded-full border border-indigo-100 bg-indigo-50 px-2.5 py-1 font-medium text-indigo-800 hover:bg-indigo-100">{a.ville} · {fmt(a.prix_bien_cible)} DH</Link>)}</div>
    </Bloc>}

    <Bloc titre="Plan d'achat" icone="suivi">
      <ol className="space-y-1.5">{(plan ? analyse.plan : analyse.plan.slice(0, 3)).map((e, i) => <li key={e.titre} className="flex gap-2"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-indigo-700 text-[10px] font-bold text-white">{i + 1}</span><span><b className="text-slate-800">{e.titre}</b> <span className="text-slate-400">· {e.duree}</span><br /><span className="text-slate-600">{e.detail}</span></span></li>)}</ol>
      {analyse.plan.length > 3 && <button onClick={() => setPlan((x) => !x)} className="mt-2 font-semibold text-indigo-700 hover:underline">{plan ? 'Réduire' : `Voir les ${analyse.plan.length} étapes`}</button>}
    </Bloc>

    {!!analyse.hypotheses?.length && <details className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-slate-500"><summary className="cursor-pointer font-medium text-slate-600">Hypothèses de calcul</summary><ul className="mt-1.5 list-inside list-disc space-y-0.5">{analyse.hypotheses.map((h) => <li key={h}>{h}</li>)}</ul><p className="mt-1.5">Prix calculés par le modèle sur données simulées : des repères, pas des annonces.</p></details>}

    <div className="flex flex-wrap gap-2 pt-1">
      <button onClick={creerProjet} className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-3.5 py-2 font-semibold text-white hover:bg-indigo-800"><Icone nom="plus" taille={14} />Enregistrer comme projet</button>
      <Link to="/capacite" className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50">Diagnostic de capacité</Link>
      {etat && <span className="self-center text-rose-700">{etat !== '…' && etat}</span>}
    </div>
  </div>
}
