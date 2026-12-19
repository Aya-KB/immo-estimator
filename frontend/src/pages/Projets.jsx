import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useSearchParams } from 'react-router-dom'
import { appel } from '../api.js'
import BandeauPage from '../composants/BandeauPage.jsx'
import Icone from '../composants/Icone.jsx'
import { ListeAlertes, fmt } from '../composants/AnalyseProjet.jsx'

const VILLES = ['Casablanca', 'Rabat', 'Marrakech', 'Tanger', 'Agadir', 'Fes', 'Meknes', 'Oujda', 'Kenitra', 'El Jadida']
const TYPES = ['appartement', 'maison', 'studio', 'villa', 'riad']
const champ = 'mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-sm outline-none focus:border-indigo-400 focus:bg-white'
const jour = (d) => new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })

function NouveauProjet({ onCree, annuler }) {
  const [f, setF] = useState({ nom: '', ville: 'Rabat', type_bien: 'appartement', budget: '', apport: '', revenu: '', charges: '', enfants: '', date_cible: '' })
  const [erreur, setErreur] = useState('')
  const maj = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  async function creer(e) {
    e.preventDefault(); setErreur('')
    const criteres = { ville: f.ville, type_bien: f.type_bien }
    for (const k of ['budget', 'apport', 'revenu', 'charges', 'enfants']) if (f[k] !== '') criteres[k] = Number(f[k])
    if (criteres.enfants) criteres.famille = true
    criteres.usage = 'habiter'
    try { onCree(await appel('/v1/projets', { methode: 'POST', corps: { nom: f.nom || `${f.type_bien} à ${f.ville}`, criteres, date_cible: f.date_cible || null } })) }
    catch (x) { setErreur(x.message) }
  }
  return <form onSubmit={creer} className="space-y-3 rounded-2xl border border-indigo-200 bg-white p-5 shadow-sm">
    <h3 className="font-semibold text-slate-900">Nouveau projet</h3>
    <label className="block text-xs font-medium text-slate-600">Nom<input value={f.nom} onChange={maj('nom')} placeholder="Ex. : appartement familial" maxLength={80} className={champ} /></label>
    <div className="grid grid-cols-2 gap-2">
      <label className="text-xs font-medium text-slate-600">Ville<select value={f.ville} onChange={maj('ville')} className={champ}>{VILLES.map((v) => <option key={v}>{v}</option>)}</select></label>
      <label className="text-xs font-medium text-slate-600">Type<select value={f.type_bien} onChange={maj('type_bien')} className={champ}>{TYPES.map((v) => <option key={v}>{v}</option>)}</select></label>
      <label className="text-xs font-medium text-slate-600">Budget total (DH)<input type="number" min={0} value={f.budget} onChange={maj('budget')} className={champ} /></label>
      <label className="text-xs font-medium text-slate-600">ou apport (DH)<input type="number" min={0} value={f.apport} onChange={maj('apport')} className={champ} /></label>
      <label className="text-xs font-medium text-slate-600">Revenus (DH/mois)<input type="number" min={0} value={f.revenu} onChange={maj('revenu')} className={champ} placeholder="si crédit" /></label>
      <label className="text-xs font-medium text-slate-600">Crédits en cours<input type="number" min={0} value={f.charges} onChange={maj('charges')} className={champ} placeholder="DH/mois" /></label>
      <label className="text-xs font-medium text-slate-600">Enfants<input type="number" min={0} max={8} value={f.enfants} onChange={maj('enfants')} className={champ} /></label>
      <label className="text-xs font-medium text-slate-600">Acte visé le<input type="date" value={f.date_cible} onChange={maj('date_cible')} className={champ} /></label>
    </div>
    {erreur && <p className="rounded-lg bg-rose-50 p-2 text-xs text-rose-700">{erreur}</p>}
    <div className="flex gap-2"><button className="flex-1 rounded-xl bg-indigo-700 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800">Créer et planifier</button><button type="button" onClick={annuler} className="rounded-xl border border-slate-200 px-4 text-sm text-slate-600">Annuler</button></div>
  </form>
}

function Planning({ p, basculer }) {
  const pl = p.planning
  if (!pl) return <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">Ajoutez un budget ou des revenus au projet pour générer le calendrier.</p>
  const donnees = [{ nom: 'Départ', apport: 0 }, ...pl.etapes.map((e) => ({ nom: e.titre.split(' ').slice(0, 2).join(' '), apport: e.apport_cumule }))]
  return <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h3 className="font-serif text-xl font-bold">Planificateur d’achat</h3><p className="text-sm text-slate-500">Du {jour(pl.debut)} à l’acte prévu vers le <b>{jour(pl.date_acte)}</b></p></div>
      <div className="w-48"><div className="flex justify-between text-xs font-semibold"><span className="text-slate-500">Avancement</span><span className="text-indigo-700">{pl.avancement} %</span></div><div className="mt-1 h-2 rounded-full bg-slate-100"><motion.div className="h-full rounded-full bg-indigo-600" animate={{ width: `${pl.avancement}%` }} /></div></div>
    </div>
    <div className="mt-5 h-40"><ResponsiveContainer><AreaChart data={donnees}>
      <defs><linearGradient id="gApport" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#4338ca" stopOpacity={0.35} /><stop offset="100%" stopColor="#4338ca" stopOpacity={0} /></linearGradient></defs>
      <XAxis dataKey="nom" fontSize={10} tickLine={false} axisLine={false} interval={0} /><YAxis hide />
      <Tooltip formatter={(v) => fmt(v) + ' DH'} labelStyle={{ fontWeight: 600 }} />
      <Area type="stepAfter" dataKey="apport" name="Sorti de votre apport" stroke="#4338ca" strokeWidth={2} fill="url(#gApport)" />
    </AreaChart></ResponsiveContainer></div>
    <p className="text-center text-xs text-slate-400">Argent sorti de votre apport au fil des étapes : {fmt(pl.apport_necessaire)} DH au total{pl.emprunt ? `, le prêt de ${fmt(pl.emprunt)} DH finance le reste` : ''}.</p>

    <ol className="relative mt-6 space-y-4 border-l-2 border-indigo-100 pl-6">
      {pl.etapes.map((e) => <li key={e.cle} className="relative">
        <button onClick={() => basculer(e.cle)} aria-label={(e.fait ? 'Marquer à faire : ' : 'Marquer comme fait : ') + e.titre}
          className={'absolute -left-[35px] top-0.5 grid h-6 w-6 place-items-center rounded-full border-2 transition ' + (e.fait ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-indigo-300 bg-white text-transparent hover:border-indigo-600')}>
          <Icone nom="valider" taille={14} />
        </button>
        <div className={'rounded-xl border p-4 transition ' + (e.fait ? 'border-emerald-100 bg-emerald-50/50' : 'border-slate-200 bg-white')}>
          <div className="flex flex-wrap items-baseline justify-between gap-2"><h4 className={'font-semibold ' + (e.fait ? 'text-emerald-800 line-through decoration-emerald-400' : 'text-slate-900')}>{e.titre}</h4><span className="text-xs font-medium text-slate-500">{jour(e.debut)}{e.fin !== e.debut && ` → ${jour(e.fin)}`}</span></div>
          <div className="mt-2 grid gap-3 text-sm md:grid-cols-3">
            <div><p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Démarches</p><ul className="mt-1 space-y-0.5 text-slate-600">{e.demarches.map((d) => <li key={d}>• {d}</li>)}</ul></div>
            <div><p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Documents</p><ul className="mt-1 space-y-0.5 text-slate-600">{e.documents.map((d) => <li key={d}>• {d}</li>)}</ul></div>
            <div><p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Dépenses</p>{e.depenses.length ? <ul className="mt-1 space-y-0.5">{e.depenses.map((d) => <li key={d.libelle} className="flex justify-between gap-2 text-slate-600"><span>{d.libelle}</span><b className="whitespace-nowrap text-slate-800">{fmt(d.montant)}</b></li>)}{e.finance_par_pret > 0 && <li className="flex justify-between gap-2 text-emerald-700"><span>dont financé par le prêt</span><b>− {fmt(e.finance_par_pret)}</b></li>}</ul> : <p className="mt-1 text-slate-400">Aucune</p>}</div>
          </div>
        </div>
      </li>)}
    </ol>
  </section>
}

export default function Projets() {
  const [params, setParams] = useSearchParams()
  const [liste, setListe] = useState([])
  const [p, setP] = useState(null)
  const [creation, setCreation] = useState(false)
  const [erreur, setErreur] = useState('')
  const id = Number(params.get('id')) || null

  const charger = useCallback(async () => {
    try {
      const l = await appel('/v1/projets'); setListe(l)
      const cible = id || l[0]?.id
      setP(cible ? await appel(`/v1/projets/${cible}`) : null)
    } catch (e) { setErreur(e.message) }
  }, [id])
  useEffect(() => { charger() }, [charger])

  async function modifier(corps) {
    try { setP(await appel(`/v1/projets/${p.id}`, { methode: 'PATCH', corps })); setListe(await appel('/v1/projets')) }
    catch (e) { setErreur(e.message) }
  }
  const basculer = (cle) => modifier({ etapes_faites: p.etapes_faites.includes(cle) ? p.etapes_faites.filter((x) => x !== cle) : [...p.etapes_faites, cle] })
  async function supprimer() {
    if (!window.confirm(`Supprimer le projet « ${p.nom} » ?`)) return
    await appel(`/v1/projets/${p.id}`, { methode: 'DELETE' }).catch((e) => setErreur(e.message))
    setParams({}); setP(null); charger()
  }
  const a = p?.analyse
  const alertes = p ? [...(a?.alertes || []), ...(p.planning?.alertes || [])] : []

  return <div className="space-y-7">
    <BandeauPage surtitre="Mon projet" titre="Mes projets immobiliers" texte="Chaque projet garde vos critères, son analyse par les calculateurs et un calendrier des démarches, documents et dépenses." />
    {erreur && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{erreur}</p>}
    <div className="grid items-start gap-6 lg:grid-cols-[300px_1fr]">
      <aside className="space-y-3 lg:sticky lg:top-24">
        <button onClick={() => setCreation((c) => !c)} className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-700 py-3 text-sm font-semibold text-white shadow-md shadow-indigo-700/20 hover:bg-indigo-800"><Icone nom="plus" taille={16} />Nouveau projet</button>
        <AnimatePresence>{creation && <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden"><NouveauProjet annuler={() => setCreation(false)} onCree={(np) => { setCreation(false); setParams({ id: np.id }) }} /></motion.div>}</AnimatePresence>
        {liste.map((x) => <button key={x.id} onClick={() => setParams({ id: x.id })} className={'w-full rounded-xl border p-4 text-left transition ' + (p?.id === x.id ? 'border-indigo-300 bg-indigo-50 shadow-sm' : 'border-slate-200 bg-white hover:border-indigo-200')}>
          <p className="font-semibold capitalize text-slate-900">{x.nom}</p>
          <p className="mt-0.5 text-xs text-slate-500">{[x.criteres.ville, x.criteres.budget && fmt(x.criteres.budget) + ' DH', x.criteres.revenu && fmt(x.criteres.revenu) + ' DH/mois'].filter(Boolean).join(' · ')}</p>
          <p className="mt-1 text-[11px] text-indigo-700">{x.nb_etapes_faites} étape(s) faite(s)</p>
        </button>)}
        {!liste.length && !creation && <p className="rounded-xl border border-dashed border-slate-300 bg-white p-5 text-center text-sm text-slate-500">Aucun projet. Créez-en un ici, ou décrivez votre projet au Copilote puis « Enregistrer comme projet ».</p>}
      </aside>

      {p && a && <div className="space-y-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="font-serif text-2xl font-bold capitalize text-slate-900">{p.nom}</h2>
              <div className="mt-2 flex flex-wrap gap-1.5">{[a.bien_vise.type_bien, a.projet.ville, `${a.bien_vise.chambres} ch. · ${a.bien_vise.surface} m²`, a.mode === 'credit' ? 'avec crédit' : 'comptant', a.projet.usage === 'habiter' && 'résidence principale'].filter(Boolean).map((t) => <span key={t} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium capitalize text-slate-600">{t}</span>)}</div></div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-500">Acte visé <input type="date" value={p.date_cible || ''} onChange={(e) => e.target.value && modifier({ date_cible: e.target.value })} className="ml-1 rounded-lg border border-slate-200 px-2 py-1.5 text-xs" /></label>
              <button onClick={supprimer} aria-label="Supprimer le projet" className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Icone nom="corbeille" taille={18} /></button>
            </div>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-4">
            {[['Prix maximal', a.budget.prix_max, 'text-indigo-800'], ['Bien visé (modèle)', a.ville?.prix_bien_cible, 'text-slate-900'], [a.ville?.ecart < 0 ? 'Manque' : 'Marge', a.ville ? Math.abs(a.ville.ecart) : null, a.ville?.ecart < 0 ? 'text-rose-700' : 'text-emerald-700'], ['Frais d’acquisition', a.budget.frais?.total, 'text-slate-900']].map(([l, v, c]) =>
              <div key={l} className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">{l}</p><p className={'mt-1 text-xl font-bold ' + c}>{v != null ? fmt(v) + ' DH' : '—'}</p></div>)}
          </div>
          {a.ville?.surface_accessible && <p className="mt-3 text-sm text-slate-600">Surface théoriquement accessible à {a.ville.ville} : <b>≈ {a.ville.surface_accessible} m²</b> pour {a.bien_vise.surface} m² souhaités.</p>}
        </section>
        {!!alertes.length && <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"><h3 className="mb-3 font-serif text-lg font-bold">Alertes du projet</h3><ListeAlertes alertes={alertes} /></section>}
        <Planning p={p} basculer={basculer} />
      </div>}
    </div>
  </div>
}
