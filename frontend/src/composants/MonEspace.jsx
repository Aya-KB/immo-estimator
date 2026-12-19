import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { appel, telechargerFichier } from '../api.js'
import Icone from './Icone.jsx'
import { fmt } from './AnalyseProjet.jsx'
import { Compteur } from './Effets.jsx'

const TYPE_SIM = { capacite: ['Capacité', '/capacite'], cout: ['Coût d’achat', '/simulateurs?onglet=cout'], credit: ['Crédit', '/simulateurs?onglet=credit'] }
const date = (d) => new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })

function Carte({ titre, icone, lien, vide, children, delai = 0 }) {
  return <motion.article initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: delai }} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
    <div className="mb-3 flex items-center justify-between"><h3 className="flex items-center gap-2 font-semibold text-slate-900"><Icone nom={icone} taille={18} className="text-indigo-600" />{titre}</h3>{lien && <Link to={lien[0]} className="text-xs font-semibold text-indigo-700 hover:underline">{lien[1]} →</Link>}</div>
    {children || <p className="my-auto py-3 text-center text-sm text-slate-400">{vide}</p>}
  </motion.article>
}

// « Mon espace » : tout ce que l'utilisateur a produit, au meme endroit
export default function MonEspace() {
  const [e, setE] = useState(null)
  const [erreur, setErreur] = useState('')
  useEffect(() => { appel('/v1/espace').then(setE).catch((x) => setErreur(x.message)) }, [])
  if (erreur) return <p className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{erreur}</p>
  const c = e?.compteurs || {}
  const kpi = [['Projets', c.projets, 'suivi', '/projets'], ['Estimations', c.estimations, 'estimer', '/suivi'], ['Favoris', c.favoris, 'etoile', '/suivi'],
    ['Simulations', c.simulations, 'simulateurs', '/capacite'], ['Comparaisons', c.comparaisons, 'marche', '/'], ['Documents', c.documents_analyses, 'document', '/documents']]

  return <section className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-2"><div><p className="text-xs font-bold uppercase tracking-[.25em] text-indigo-600">Mon espace</p><h2 className="font-serif text-2xl font-bold text-slate-900">Votre projet en un coup d’œil</h2></div></div>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">{kpi.map(([t, v, i, l], k) =>
      <motion.div key={t} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: k * .05 }}>
        <Link to={l} className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-50 text-indigo-600 transition group-hover:bg-indigo-600 group-hover:text-white"><Icone nom={i} taille={19} /></span>
          <span><b className="block text-xl text-slate-900">{v == null ? <span className="squelette inline-block h-6 w-8 align-middle" /> : <Compteur valeur={v} />}</b><span className="text-xs text-slate-500">{t}</span></span>
        </Link></motion.div>)}
    </div>

    <div className="grid gap-4 lg:grid-cols-3">
      <motion.article initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="bord-anime rounded-2xl bg-gradient-to-br from-[#0b1033] via-indigo-900 to-indigo-700 p-5 text-white shadow-lg">
        <h3 className="flex items-center gap-2 font-semibold"><Icone nom="budget" taille={18} className="text-amber-300" />Budget disponible</h3>
        {e?.budget ? <>
          <p className="mt-3 text-sm text-indigo-200">Prix de bien accessible</p>
          <p className="text-3xl font-bold"><Compteur valeur={e.budget.prix_accessible} duree={1200} /> DH</p>
          <p className="mt-2 text-sm text-indigo-100">Budget total {fmt(e.budget.budget_total)} DH{e.budget.mensualite_max ? ` · mensualité max. ${fmt(e.budget.mensualite_max)} DH` : ''}</p>
          <p className="mt-1 text-xs text-indigo-300">D’après {e.budget.source}, le {date(e.budget.date)}</p>
        </> : <p className="mt-3 text-sm text-indigo-100">Faites votre diagnostic de capacité pour connaître votre budget réaliste.</p>}
        <Link to="/capacite" className="mt-4 inline-block rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-indigo-950 hover:bg-amber-300">{e?.budget ? 'Mettre à jour' : 'Faire mon diagnostic'}</Link>
      </motion.article>

      <Carte titre="Mes projets" icone="suivi" lien={['/projets', 'Tous']} vide="Aucun projet : décrivez-le au Copilote ou créez-le." delai={.05}>
        {!!e?.projets.length && <ul className="space-y-2">{e.projets.map((p) => <li key={p.id}><Link to={`/projets?id=${p.id}`} className="block rounded-xl border border-slate-100 p-3 transition hover:border-indigo-200 hover:bg-indigo-50/40"><b className="text-sm capitalize text-slate-900">{p.nom}</b><p className="text-xs text-slate-500">{[p.criteres.ville, p.criteres.budget && fmt(p.criteres.budget) + ' DH'].filter(Boolean).join(' · ')} · {date(p.modifie_le)}</p></Link></li>)}</ul>}
      </Carte>

      <Carte titre="Mes simulations" icone="simulateurs" lien={['/capacite', 'Nouvelle']} vide="Aucune simulation enregistrée." delai={.1}>
        {!!e?.simulations.length && <ul className="divide-y divide-slate-100 text-sm">{e.simulations.map((s) => <li key={s.id}><Link to={TYPE_SIM[s.type][1]} className="flex items-center gap-2 py-2 hover:text-indigo-700"><span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-500">{TYPE_SIM[s.type][0]}</span><span className="min-w-0 flex-1 truncate">{s.titre}</span><span className="text-xs text-slate-400">{date(s.date)}</span></Link></li>)}</ul>}
      </Carte>

      <Carte titre="Biens favoris" icone="etoile" lien={['/suivi', 'Suivi']} vide="Ajoutez une estimation à vos favoris." delai={.15}>
        {!!e?.favoris.length && <ul className="divide-y divide-slate-100 text-sm">{e.favoris.map((f) => <li key={f.id} className="flex justify-between gap-2 py-2"><span className="capitalize">{f.type_bien} · {f.ville} <span className="text-xs text-slate-400">{f.entrees.surface} m²</span></span><b>{fmt(f.prix)} DH</b></li>)}</ul>}
      </Carte>

      <Carte titre="Mes comparaisons" icone="marche" vide="Comparez 2 à 5 estimations ci-dessous." delai={.2}>
        {!!e?.comparaisons.length && <ul className="divide-y divide-slate-100 text-sm">{e.comparaisons.map((k) => <li key={k.id} className="py-2"><p className="truncate capitalize text-slate-800">{k.titre}</p><p className="text-xs text-slate-400">{k.ids.split(',').length} biens · {date(k.date)}</p></li>)}</ul>}
      </Carte>

      <Carte titre="Rapports téléchargés" icone="document" lien={['/documents', 'Documents']} vide="Vos rapports PDF et exports apparaîtront ici." delai={.25}>
        {!!e?.rapports.length && <ul className="divide-y divide-slate-100 text-sm">{e.rapports.map((r) => <li key={r.id} className="flex items-center gap-2 py-2"><span className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-indigo-700">{r.type}</span><span className="min-w-0 flex-1 truncate">{r.titre}</span>
          {r.lien && <button onClick={() => telechargerFichier(r.lien, `immoai-${r.type === 'pdf' ? 'rapport.pdf' : 'export.' + r.type}`).catch(() => {})} className="text-xs font-semibold text-indigo-700 hover:underline">Retélécharger</button>}</li>)}</ul>}
      </Carte>
    </div>
  </section>
}
