import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { appel, telechargerFichier } from '../api.js'
import { useAuth } from '../auth.jsx'
import Skyline from '../composants/Skyline.jsx'
import Icone from '../composants/Icone.jsx'

const fmt = (n) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(n)

export default function Accueil() {
  const { user } = useAuth(); const [items, setItems] = useState([]); const [selection, setSelection] = useState([]); const [comparaison, setComparaison] = useState(null); const [budget, setBudget] = useState(1500000); const [budgetItems, setBudgetItems] = useState(null); const [erreur, setErreur] = useState('')
  const [resume, setResume] = useState(null)
  const charger = useCallback(async () => { try { const [h, r] = await Promise.all([appel('/v1/history?limite=50'), appel('/v1/summary')]); setItems(h); setResume(r) } catch (e) { setErreur(e.message) } }, [])
  useEffect(() => { charger() }, [charger])
  const serie = useMemo(() => [...items].slice(0, 12).reverse().map((x, i) => ({ ...x, rang: i + 1, libelle: new Date(x.date).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) })), [items])

  async function comparer() { try { setErreur(''); setComparaison(await appel('/v1/history/compare?ids=' + encodeURIComponent(selection.join(',')))) } catch (e) { setErreur(e.message) } }
  async function chercherBudget(e) { e.preventDefault(); setErreur(''); try { setBudgetItems(await appel('/v1/history/budget?max_dh=' + encodeURIComponent(budget))) } catch (x) { setErreur(x.message) } }
  async function ajouterFavori(id) { try { await appel('/v1/favoris/' + id, { methode: 'POST' }); setErreur('') } catch (e) { setErreur(e.message) } }

  return <div className="space-y-8">
    <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .6 }} className="relative min-h-[360px] overflow-hidden rounded-[30px] bg-[#0b1033] text-white shadow-2xl shadow-indigo-950/20">
      <Skyline className="absolute inset-0 h-full w-full" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#0b1033]/95 via-[#0b1033]/60 to-transparent" />
      <div className="relative p-8 sm:p-12">
        <motion.p initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: .15 }} className="text-xs font-bold uppercase tracking-[.3em] text-amber-300">Votre espace immobilier</motion.p>
        <motion.h1 initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .25, duration: .6 }} className="mt-4 font-serif text-4xl font-bold leading-tight sm:text-5xl">Bonjour {user.nom},<br /><span className="texte-or">imaginez la suite.</span></motion.h1>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: .4 }} className="mt-4 max-w-xl leading-7 text-indigo-100">Estimez un bien, comprenez son prix, testez votre budget et retrouvez vos résultats dans un espace privé.</motion.p>
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .55 }} className="mt-7 flex flex-wrap gap-3">
          <Link to="/estimer" className="brillance rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-6 py-3 font-semibold text-indigo-950 shadow-lg shadow-amber-500/25 transition hover:scale-[1.03]">Estimer un bien →</Link>
          <Link to="/budget" className="verre rounded-xl px-6 py-3 font-semibold text-white transition hover:bg-white/20">Que puis-je viser ?</Link>
        </motion.div>
      </div>
    </motion.section>
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .2 }} className="mx-auto w-full max-w-3xl text-center">
      <p className="text-xs font-bold uppercase tracking-[.25em] text-indigo-600">Copilote IA</p>
      <h2 className="mt-1 font-serif text-2xl font-bold text-slate-900">Une question sur votre projet ?</h2>
      <form onSubmit={(e) => { e.preventDefault(); const q = e.currentTarget.question.value.trim(); window.dispatchEvent(new CustomEvent('immo:copilote', { detail: { question: q } })); e.currentTarget.reset() }}
        className="mt-4 flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-lg shadow-indigo-900/5 transition focus-within:border-indigo-300 focus-within:ring-4 focus-within:ring-indigo-50">
        <span className="ml-2 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-amber-300 to-amber-500 text-indigo-950"><Icone nom="assistant" taille={18} /></span>
        <input name="question" maxLength={2000} placeholder="Ex. : quels documents vérifier avant d’acheter ?" className="min-w-0 flex-1 bg-transparent px-2 py-2.5 text-sm outline-none placeholder:text-slate-400" />
        <button className="rounded-xl bg-indigo-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-800">Demander</button>
      </form>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        {['Comment comparer deux offres de crédit ?', 'Quelles étapes pour acheter au Maroc ?', 'Comment calculer un rendement locatif ?'].map((q) => (
          <button key={q} onClick={() => window.dispatchEvent(new CustomEvent('immo:copilote', { detail: { question: q } }))} className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs text-slate-600 transition hover:border-indigo-300 hover:text-indigo-700">{q}</button>
        ))}
      </div>
    </motion.section>
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[
      ['Estimations', resume?.estimations, 'repères enregistrés', 'estimer', '/suivi'],
      ['Favoris', resume?.favoris, 'biens mis de côté', 'bibliotheque', '/bibliotheque'],
      ['Dossiers', resume?.dossiers, 'projets organisés', 'document', '/bibliotheque'],
      ['Dernier repère', resume?.derniere_estimation ? fmt(resume.derniere_estimation.prix) + ' DH' : '—', resume?.derniere_estimation ? resume.derniere_estimation.type_bien + ' · ' + resume.derniere_estimation.ville : 'aucune estimation', 'suivi', '/estimer'],
    ].map(([titre, valeur, sous, icone, lien], k) => <motion.div key={titre} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .1 + k * .07 }}><Link to={lien} className="group flex h-full items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:border-indigo-200 hover:shadow-md"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-700 transition group-hover:bg-indigo-700 group-hover:text-white"><Icone nom={icone} taille={21} /></span><span className="min-w-0"><span className="block text-xs font-semibold uppercase tracking-wider text-slate-400">{titre}</span><span className="mt-1 block truncate text-2xl font-bold text-slate-900">{valeur ?? '…'}</span><span className="block truncate text-xs text-slate-500">{sous}</span></span></Link></motion.div>)}</section>

    <section className="grid gap-5 lg:grid-cols-[1.25fr_.75fr]">
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div><h2 className="font-serif text-2xl font-bold">Suivi de vos estimations</h2><p className="mt-1 text-sm text-slate-500">Historique des repères enregistrés, tous biens confondus.</p></div>{serie.length ? <div className="mt-4"><div className="flex justify-between text-xs text-slate-500"><span>{fmt(Math.min(...serie.map((x) => x.prix)))} DH</span><span>{fmt(Math.max(...serie.map((x) => x.prix)))} DH</span></div><svg viewBox="0 0 640 210" role="img" aria-label="Graphique des estimations enregistrées dans le temps" className="mt-2 h-52 w-full"><title>Historique des estimations enregistrées; les biens peuvent être différents</title><path d="M30 10 V180 H625" fill="none" stroke="#e2e8f0" strokeWidth="2" />{serie.length > 1 && <polyline points={serie.map((x, i) => { const min = Math.min(...serie.map((v) => v.prix)); const max = Math.max(...serie.map((v) => v.prix)); const px = 42 + i * (570 / (serie.length - 1)); const py = max === min ? 95 : 165 - ((x.prix - min) / (max - min)) * 130; return `${px},${py}` }).join(' ')} fill="none" stroke="#4f46e5" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />}{serie.map((x, i) => { const min = Math.min(...serie.map((v) => v.prix)); const max = Math.max(...serie.map((v) => v.prix)); const px = serie.length === 1 ? 330 : 42 + i * (570 / (serie.length - 1)); const py = max === min ? 95 : 165 - ((x.prix - min) / (max - min)) * 130; return <g key={x.id}><circle cx={px} cy={py} r="5" fill="#4f46e5"><title>{`${x.type_bien} · ${x.ville} · ${x.libelle} · ${fmt(x.prix)} DH`}</title></circle><text x={px} y="201" textAnchor="middle" fontSize="10" fill="#64748b">{x.libelle}</text></g> })}</svg></div> : <p className="mt-5 rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">Vos estimations apparaîtront ici après votre première simulation.</p>}<p className="mt-2 text-xs text-slate-400">Les points peuvent concerner des biens différents; ce graphique ne représente pas l’évolution d’un même bien.</p></article>
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><h2 className="font-serif text-xl font-bold">Recherche par budget</h2><p className="mt-1 text-sm text-slate-500">Retrouvez vos propres estimations sous un plafond de prix.</p><form onSubmit={chercherBudget} className="mt-4 space-y-3"><label className="block text-sm">Budget maximum (DH)<input type="number" min="0" required value={budget} onChange={(e) => setBudget(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 p-3" /></label><button className="w-full rounded-xl bg-indigo-700 px-4 py-3 font-semibold text-white">Rechercher dans mon historique</button></form>{budgetItems && <div className="mt-4 space-y-2">{budgetItems.length ? budgetItems.slice(0, 5).map((x) => <p key={x.id} className="flex justify-between gap-2 rounded-lg bg-slate-50 p-3 text-sm"><span>{x.type_bien} · {x.ville}</span><b>{fmt(x.prix)} DH</b></p>) : <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500">Aucune estimation enregistrée sous ce budget.</p>}<p className="text-xs text-slate-400">Recherche limitée à vos estimations personnelles, aucune annonce n’est inventée.</p></div>}</article>
    </section>

    <section><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-serif text-2xl font-bold">Estimations récentes</h2><p className="mt-1 text-sm text-slate-500">Sélectionnez deux à cinq biens pour comparer les repères.</p></div>{selection.length > 1 && <button onClick={comparer} className="rounded-xl bg-indigo-700 px-4 py-2 text-white">Comparer {selection.length}</button>}</div>{erreur && <p role="alert" className="mt-3 text-sm text-rose-700">{erreur}</p>}{!items.length ? <p className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">Aucune estimation pour le moment. <Link className="text-indigo-700" to="/estimer">Lancer une estimation →</Link></p> : <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{items.slice(0, 12).map((x) => <article key={x.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex justify-between gap-2"><div><b>{x.type_bien} · {x.ville}</b><p className="mt-1 text-xs text-slate-500">{x.entrees.surface} m² · {new Date(x.date).toLocaleDateString('fr-FR')}</p></div><label className="text-xs"><input type="checkbox" checked={selection.includes(x.id)} onChange={() => setSelection((s) => s.includes(x.id) ? s.filter((i) => i !== x.id) : s.length < 5 ? [...s, x.id] : s)} /> Comparer</label></div><p className="mt-4 text-2xl font-bold text-indigo-800">{fmt(x.prix)} DH</p><p className="mt-1 text-xs text-slate-500">Fourchette {fmt(x.bas)} – {fmt(x.haut)} DH · {fmt(x.prix / x.entrees.surface)} DH/m²</p><button onClick={() => ajouterFavori(x.id)} className="mt-4 text-xs font-semibold text-indigo-700">☆ Ajouter aux favoris</button><button onClick={() => telechargerFichier(`/v1/reports/estimations/${x.id}.pdf`, `immoai-${x.id}.pdf`).catch((e) => setErreur(e.message))} className="ml-4 text-xs text-slate-500">Rapport PDF</button></article>)}</div>}</section>
    {comparaison && <section className="rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm"><h2 className="font-serif text-xl font-bold">Comparaison des repères</h2><div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{comparaison.map((x) => <article key={x.id} className="rounded-xl bg-indigo-50 p-4"><b>{x.type_bien} · {x.ville}</b><p className="mt-2 text-lg font-bold">{fmt(x.prix)} DH</p><p className="text-sm text-slate-600">{fmt(x.prix / x.entrees.surface)} DH/m² · {x.entrees.surface} m²</p><p className="mt-1 text-xs text-slate-600">{x.ecart_vs_premier_pct > 0 ? '+' : ''}{x.ecart_vs_premier_pct} % par rapport au premier bien sélectionné</p></article>)}</div><p className="mt-3 text-xs text-slate-500">Comparaison de sorties du modèle, pas de biens vérifiés sur le marché.</p></section>}
    <p className="text-xs text-slate-400">Estimations indicatives calculées sur des données simulées; elles ne représentent pas les prix réels du marché.</p>
  </div>
}
