import { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { appel } from '../api.js'
import { useAuth } from '../auth.jsx'
import BandeauPage from '../composants/BandeauPage.jsx'
import Derive from '../composants/Derive.jsx'
import Icone from '../composants/Icone.jsx'
import JournalAudit, { ExportsAdmin } from '../composants/JournalAudit.jsx'

const fmt = (n) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(n || 0)
const duree = (s) => (s >= 86400 ? `${Math.floor(s / 86400)} j ${Math.floor((s % 86400) / 3600)} h` : s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min` : `${Math.floor(s / 60)} min`)

function Pastille({ ok, texte }) {
  return <span className={'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ' + (ok ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700')}><span className={'h-1.5 w-1.5 rounded-full ' + (ok ? 'bg-emerald-500' : 'bg-rose-500')} />{texte}</span>
}
function Carte({ titre, icone, action, children, className = '' }) {
  return <section className={'rounded-2xl border border-slate-200 bg-white p-6 shadow-sm ' + className}>
    <div className="mb-4 flex items-center justify-between gap-3"><h2 className="flex items-center gap-2 font-serif text-xl font-bold text-slate-900">{icone && <Icone nom={icone} taille={20} className="text-indigo-600" />}{titre}</h2>{action}</div>
    {children}
  </section>
}
function Ligne({ label, children }) {
  return <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-2.5 text-sm last:border-0"><span className="text-slate-500">{label}</span><span className="text-right font-medium text-slate-800">{children}</span></div>
}

export default function Admin() {
  const { user } = useAuth()
  const [stats, setStats] = useState(null)
  const [moniteur, setMoniteur] = useState(null)
  const [comptes, setComptes] = useState([])
  const [recherche, setRecherche] = useState('')
  const [erreur, setErreur] = useState('')
  const [message, setMessage] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [tour, setTour] = useState(0)

  const actualiser = useCallback(async () => {
    setErreur('')
    try {
      const [s, m, u] = await Promise.all([appel('/admin/stats'), appel('/admin/monitor'), appel('/admin/users')])
      setStats(s); setMoniteur(m); setComptes(u); setTour((t) => t + 1)
    } catch (e) { setErreur(e.message) }
  }, [])
  useEffect(() => { actualiser() }, [actualiser])

  async function modifier(id, corps, texte) {
    setOccupe(true); setMessage('')
    try { await appel('/admin/users/' + id, { methode: 'PATCH', corps }); setMessage(texte); await actualiser() }
    catch (e) { setErreur(e.message) } finally { setOccupe(false) }
  }
  async function rechargerModele() {
    setOccupe(true); setMessage('')
    try { const r = await appel('/admin/model/reload', { methode: 'POST' }); setMessage('Modèle rechargé : ' + r.version_modele); await actualiser() }
    catch (e) { setErreur(e.message) } finally { setOccupe(false) }
  }

  const filtres = comptes.filter((c) => (c.nom + ' ' + c.email).toLowerCase().includes(recherche.toLowerCase()))
  const actifs = comptes.filter((c) => c.actif).length
  const indicateurs = [
    ['Utilisateurs', stats ? fmt(stats.utilisateurs) : '…', `${actifs} actifs · ${comptes.filter((c) => c.role === 'admin').length} admin`, 'profil'],
    ['Estimations', stats ? fmt(stats.estimations) : '…', 'toutes villes confondues', 'estimer'],
    ['Prix moyen estimé', stats ? fmt(stats.prix_moyen) + ' DH' : '…', 'sur l’ensemble des estimations', 'budget'],
    ['Modèle en service', moniteur?.modele?.version ? String(moniteur.modele.version).split(' (')[0] : '…', moniteur ? `${String(moniteur.modele.algorithme || '').replace(/_/g, ' ')} · R² ${Number(moniteur.modele.r2_dh).toFixed(3)}` : '', 'suivi'],
  ]

  return <div className="space-y-7">
    <BandeauPage surtitre="Administration" titre="Console de la plateforme" texte="Supervisez l’API et le modèle, suivez l’activité et gérez les comptes utilisateurs." />
    {erreur && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{erreur}</p>}
    {message && <p className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">{message}</p>}

    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {indicateurs.map(([t, v, s, i], k) => (
        <motion.div key={t} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: k * 0.06 }} className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-700"><Icone nom={i} taille={21} /></span>
          <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{t}</p><p className="mt-1 truncate text-2xl font-bold text-slate-900">{v}</p><p className="truncate text-xs text-slate-500">{s}</p></div>
        </motion.div>
      ))}
    </div>

    <div className="grid gap-6 xl:grid-cols-3">
      <Carte titre="État de l’API" icone="admin">
        {moniteur ? <>
          <Ligne label="Statut"><Pastille ok={moniteur.api.statut === 'ok'} texte={moniteur.api.statut === 'ok' ? 'Opérationnelle' : 'Dégradée'} /></Ligne>
          <Ligne label="Version">{moniteur.api.version}</Ligne>
          <Ligne label="Instance (pod)"><code className="text-xs">{moniteur.api.hote}</code></Ligne>
          <Ligne label="Disponible depuis">{duree(moniteur.api.uptime_s)}</Ligne>
          <Ligne label="Copilote IA"><Pastille ok texte={moniteur.assistant_configure ? 'Modèle externe' : 'Guides locaux'} /></Ligne>
          <Ligne label="Satisfaction du copilote">{moniteur.assistant_avis?.satisfaction_pct != null ? `${moniteur.assistant_avis.satisfaction_pct} % · ${moniteur.assistant_avis.positifs} 👍 / ${moniteur.assistant_avis.negatifs} 👎` : 'Aucun avis'}</Ligne>
        </> : <p className="text-sm text-slate-400">Chargement…</p>}
      </Carte>
      <Carte titre="Modèle de prédiction" icone="estimer" action={<button onClick={rechargerModele} disabled={occupe} className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50">Recharger</button>}>
        {moniteur ? <>
          <Ligne label="Chargé"><Pastille ok={moniteur.modele.charge} texte={moniteur.modele.charge ? 'Oui' : 'Non'} /></Ligne>
          <Ligne label="Version">{moniteur.modele.version}</Ligne>
          <Ligne label="Algorithme">{moniteur.modele.algorithme}</Ligne>
          <Ligne label="R² (validation)">{Number(moniteur.modele.r2_dh).toFixed(4)}</Ligne>
          <Ligne label="Dernière évaluation pipeline">{moniteur.pipeline?.derniere_evaluation_locale?.r2_dh ? 'R² ' + Number(moniteur.pipeline.derniere_evaluation_locale.r2_dh).toFixed(4) : '—'}</Ligne>
        </> : <p className="text-sm text-slate-400">Chargement…</p>}
      </Carte>
      <Carte titre="Base de données" icone="document">
        {moniteur ? <>
          <Ligne label="Statut"><Pastille ok={moniteur.base.statut === 'ok'} texte={moniteur.base.statut === 'ok' ? 'Accessible' : 'Erreur'} /></Ligne>
          <Ligne label="Estimations stockées">{fmt(moniteur.base.nb_estimations)}</Ligne>
          <Ligne label="Dernière estimation">{moniteur.base.derniere_estimation ? new Date(moniteur.base.derniere_estimation).toLocaleString('fr-FR') : '—'}</Ligne>
          <Ligne label="Erreurs serveur récentes"><Pastille ok={!moniteur.erreurs_api.length} texte={moniteur.erreurs_api.length ? `${moniteur.erreurs_api.length} erreur(s)` : 'Aucune'} /></Ligne>
        </> : <p className="text-sm text-slate-400">Chargement…</p>}
      </Carte>
    </div>

    <div className="grid gap-6 xl:grid-cols-[1.1fr_.9fr]">
      <Carte titre="Activité par ville" icone="marche">
        {stats?.par_ville?.length ? <div className="h-72"><ResponsiveContainer><BarChart data={stats.par_ville} margin={{ left: -10 }}>
          <XAxis dataKey="ville" tick={{ fontSize: 11 }} interval={0} angle={-25} textAnchor="end" height={55} /><YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
          <Tooltip formatter={(v, n) => (n === 'n' ? [v, 'estimations'] : v)} cursor={{ fill: '#eef2ff' }} />
          <Bar dataKey="n" fill="#4338ca" radius={[6, 6, 0, 0]} maxBarSize={56} />
        </BarChart></ResponsiveContainer></div> : <p className="py-10 text-center text-sm text-slate-400">Aucune estimation pour le moment.</p>}
      </Carte>
      <Carte titre="Journal des erreurs" icone="info">
        {moniteur?.erreurs_api?.length ? <ul className="max-h-72 space-y-2 overflow-y-auto">{[...moniteur.erreurs_api].reverse().map((e, i) => (
          <li key={i} className="rounded-xl border border-rose-100 bg-rose-50/50 p-3 text-xs"><div className="flex justify-between"><b className="text-rose-700">{e.statut} · {e.methode} {e.chemin}</b><span className="text-slate-400">{new Date(e.date).toLocaleTimeString('fr-FR')}</span></div><code className="text-slate-500">{e.request_id}</code></li>
        ))}</ul> : <div className="grid h-60 place-items-center text-center"><div><span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-emerald-50 text-emerald-600"><Icone nom="valider" taille={24} /></span><p className="mt-3 text-sm font-medium text-slate-700">Aucune erreur serveur récente</p><p className="text-xs text-slate-400">Les erreurs 5xx s’affichent ici avec leur identifiant de requête.</p></div></div>}
      </Carte>
    </div>

    <Carte titre="Comptes utilisateurs" icone="profil" action={<button onClick={actualiser} className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100">Actualiser</button>}>
      <label className="relative mb-4 block max-w-sm"><Icone nom="recherche" taille={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Rechercher un nom ou un e-mail…" className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-indigo-400 focus:bg-white" /></label>
      <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Utilisateur</th><th className="px-4 py-3">Rôle</th><th className="px-4 py-3">Accès</th><th className="px-4 py-3">Inscrit le</th><th className="px-4 py-3 text-right">Actions</th></tr></thead>
        <tbody className="divide-y divide-slate-100">{filtres.map((c) => {
          const moi = c.id === user.id
          return <tr key={c.id} className="hover:bg-slate-50/60">
            <td className="px-4 py-3"><div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-full bg-indigo-50 font-semibold text-indigo-700">{c.nom.slice(0, 1).toUpperCase()}</span><div><b className="text-slate-900">{c.nom}{moi && <span className="ml-1.5 text-xs font-normal text-slate-400">(vous)</span>}</b><p className="text-xs text-slate-500">{c.email}</p></div></div></td>
            <td className="px-4 py-3"><span className={'rounded-full px-2.5 py-1 text-xs font-semibold ' + (c.role === 'admin' ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-600')}>{c.role === 'admin' ? 'Administrateur' : 'Utilisateur'}</span></td>
            <td className="px-4 py-3"><Pastille ok={c.actif} texte={c.actif ? 'Actif' : 'Suspendu'} /></td>
            <td className="px-4 py-3 text-slate-500">{c.cree_le ? new Date(c.cree_le).toLocaleDateString('fr-FR') : '—'}</td>
            <td className="px-4 py-3"><div className="flex justify-end gap-2">
              <button disabled={occupe || moi} onClick={() => modifier(c.id, { role: c.role === 'admin' ? 'user' : 'admin' }, c.role === 'admin' ? `${c.nom} n’est plus administrateur.` : `${c.nom} est maintenant administrateur.`)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium hover:border-indigo-300 disabled:opacity-40">{c.role === 'admin' ? 'Retirer admin' : 'Promouvoir'}</button>
              <button disabled={occupe || moi} onClick={() => modifier(c.id, { actif: !c.actif }, c.actif ? `Accès de ${c.nom} suspendu.` : `Accès de ${c.nom} réactivé.`)} className={'rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-40 ' + (c.actif ? 'bg-rose-50 text-rose-700 hover:bg-rose-100' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100')}>{c.actif ? 'Suspendre' : 'Réactiver'}</button>
            </div></td>
          </tr>
        })}</tbody>
      </table>{!filtres.length && <p className="p-8 text-center text-sm text-slate-500">Aucun compte ne correspond.</p>}</div>
    </Carte>

    <Carte titre="Journal d’audit" icone="admin">
      <p className="-mt-2 mb-4 text-sm text-slate-500">Connexions, refus, changements de rôle, suspensions, rechargements du modèle et exports : chaque action sensible est tracée, sans jamais enregistrer de mot de passe.</p>
      <JournalAudit rafraichir={tour} />
    </Carte>

    <Carte titre="Exports" icone="document">
      <ExportsAdmin onErreur={setErreur} onFait={() => setTour((t) => t + 1)} />
    </Carte>

    <Derive />
  </div>
}
