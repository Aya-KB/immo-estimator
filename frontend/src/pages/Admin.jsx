import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { appel } from '../api.js'
import Icone from '../composants/Icone.jsx'
import { Bouton, Carte, EnTete, Indicateur, Messages, Pastille, fmt, ilYa } from '../composants/admin/ui.jsx'

// Vue d'ensemble de l'administration : activite de la plateforme, etat des services, derniers evenements
const USAGE = [['estimations', 'Estimations'], ['conversations', 'Conversations copilote'], ['projets', 'Projets d’achat'],
  ['simulations', 'Simulations'], ['comparaisons', 'Comparaisons'], ['documents', 'Documents analysés'], ['rapports', 'Rapports']]
const jourCourt = (d) => new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })

export default function Admin() {
  const [stats, setStats] = useState(null)
  const [moniteur, setMoniteur] = useState(null)
  const [activite, setActivite] = useState(null)
  const [comptes, setComptes] = useState([])
  const [audit, setAudit] = useState(null)
  const [jours, setJours] = useState(30)
  const [erreur, setErreur] = useState('')

  const actualiser = useCallback(async () => {
    setErreur('')
    try {
      const [s, m, a, u, j] = await Promise.all([appel('/admin/stats'), appel('/admin/monitor'), appel('/admin/activite?jours=' + jours),
        appel('/admin/users'), appel('/admin/audit?limite=6')])
      setStats(s); setMoniteur(m); setActivite(a); setComptes(u); setAudit(j)
    } catch (e) { setErreur(e.message) }
  }, [jours])
  useEffect(() => { actualiser() }, [actualiser])

  const total = (cle) => activite?.jours.reduce((s, j) => s + j[cle], 0) ?? 0
  const recents = [...comptes].sort((a, b) => String(b.cree_le).localeCompare(String(a.cree_le))).slice(0, 5)
  const usage = activite ? USAGE.map(([k, l]) => ({ nom: l, n: activite.usage[k] || 0 })) : []
  const avis = moniteur?.assistant_avis

  return <>
    <EnTete titre="Vue d’ensemble" texte="L’activité de la plateforme, l’état des services et les derniers événements, en un coup d’œil."
      action={<Bouton icone="regenerer" onClick={actualiser}>Actualiser</Bouton>} />
    <Messages erreur={erreur} />

    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Indicateur i={0} titre="Utilisateurs" icone="profil" valeur={stats ? fmt(stats.utilisateurs) : '…'}
        detail={`${comptes.filter((c) => c.actif).length} actifs · ${comptes.filter((c) => !c.actif).length} suspendus`} />
      <Indicateur i={1} ton="sky" titre="Actifs sur 7 jours" icone="calendrier" valeur={activite ? fmt(activite.actifs_7j) : '…'} detail="comptes s’étant connectés" />
      <Indicateur i={2} ton="indigo" titre="Estimations" icone="estimer" valeur={stats ? fmt(stats.estimations) : '…'} detail={activite ? `${fmt(total('estimations'))} sur ${jours} jours` : ''} />
      <Indicateur i={3} ton="amber" titre="Satisfaction copilote" icone="pouce" valeur={avis?.satisfaction_pct != null ? avis.satisfaction_pct + ' %' : '—'}
        detail={avis ? `${avis.positifs} 👍 · ${avis.negatifs} 👎` : 'aucun avis'} />
    </div>

    <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
      <Carte titre="Activité de la plateforme" icone="suivi" sousTitre="Inscriptions, estimations et questions posées au copilote, par jour."
        action={<div className="flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">{[7, 30, 90].map((n) => (
          <button key={n} onClick={() => setJours(n)} className={'rounded-lg px-2.5 py-1 ' + (jours === n ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-500')}>{n} j</button>))}</div>}>
        <div className="h-72">{activite ? <ResponsiveContainer><AreaChart data={activite.jours} margin={{ left: -18, right: 6 }}>
          <defs>{[['e', '#4f46e5'], ['q', '#059669'], ['i', '#f59e0b']].map(([id, c]) => (
            <linearGradient key={id} id={'g' + id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={c} stopOpacity={0.3} /><stop offset="100%" stopColor={c} stopOpacity={0} /></linearGradient>))}</defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
          <XAxis dataKey="date" tickFormatter={jourCourt} tick={{ fontSize: 11 }} minTickGap={24} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
          <Tooltip labelFormatter={(d) => new Date(d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
          <Area type="monotone" dataKey="estimations" name="Estimations" stroke="#4f46e5" fill="url(#ge)" strokeWidth={2} />
          <Area type="monotone" dataKey="questions" name="Questions copilote" stroke="#059669" fill="url(#gq)" strokeWidth={2} />
          <Area type="monotone" dataKey="inscriptions" name="Inscriptions" stroke="#f59e0b" fill="url(#gi)" strokeWidth={2} />
        </AreaChart></ResponsiveContainer> : <p className="pt-24 text-center text-sm text-slate-400">Chargement…</p>}</div>
      </Carte>

      <Carte titre="État des services" icone="admin" action={<Link to="/admin/surveillance" className="text-xs font-semibold text-emerald-700 hover:underline">Détails →</Link>}>
        {moniteur ? <div className="space-y-3">
          {[['API', moniteur.api.statut === 'ok', `version ${moniteur.api.version}`],
            ['Modèle de prédiction', moniteur.modele.charge, String(moniteur.modele.version || '').split(' (')[0]],
            ['Base de données', moniteur.base.statut === 'ok', `${fmt(moniteur.base.nb_estimations)} estimations`],
            ['Copilote IA', true, moniteur.assistant_configure ? 'modèle externe' : 'guides locaux']].map(([n, ok, d]) => (
            <div key={n} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 px-4 py-3">
              <div><p className="text-sm font-semibold text-slate-800">{n}</p><p className="text-xs text-slate-500">{d}</p></div>
              <Pastille ok={ok} texte={ok ? 'En service' : 'Panne'} />
            </div>))}
          <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 px-4 py-3">
            <div><p className="text-sm font-semibold text-slate-800">Erreurs serveur récentes</p><p className="text-xs text-slate-500">20 dernières requêtes en erreur</p></div>
            <Pastille ok={!moniteur.erreurs_api.length} texte={moniteur.erreurs_api.length ? String(moniteur.erreurs_api.length) : 'Aucune'} />
          </div>
        </div> : <p className="text-sm text-slate-400">Chargement…</p>}
      </Carte>
    </div>

    <div className="grid gap-6 xl:grid-cols-2">
      <Carte titre="Utilisation des fonctionnalités" icone="simulateurs" sousTitre="Nombre total d’éléments créés par les utilisateurs.">
        <div className="h-72">{usage.length ? <ResponsiveContainer><BarChart data={usage} layout="vertical" margin={{ left: 40 }}>
          <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
          <YAxis type="category" dataKey="nom" width={130} tick={{ fontSize: 12 }} />
          <Tooltip formatter={(v) => [fmt(v), 'éléments']} cursor={{ fill: '#ecfdf5' }} />
          <Bar dataKey="n" fill="#059669" radius={[0, 6, 6, 0]} maxBarSize={22} />
        </BarChart></ResponsiveContainer> : <p className="pt-24 text-center text-sm text-slate-400">Chargement…</p>}</div>
      </Carte>
      <Carte titre="Estimations par ville" icone="marche">
        {stats?.par_ville?.length ? <div className="h-72"><ResponsiveContainer><BarChart data={stats.par_ville} margin={{ left: -10 }}>
          <XAxis dataKey="ville" tick={{ fontSize: 11 }} interval={0} angle={-25} textAnchor="end" height={55} /><YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
          <Tooltip formatter={(v, n) => (n === 'n' ? [v, 'estimations'] : v)} cursor={{ fill: '#eef2ff' }} />
          <Bar dataKey="n" fill="#4338ca" radius={[6, 6, 0, 0]} maxBarSize={56} />
        </BarChart></ResponsiveContainer></div> : <p className="py-10 text-center text-sm text-slate-400">Aucune estimation pour le moment.</p>}
      </Carte>
    </div>

    <div className="grid gap-6 xl:grid-cols-2">
      <Carte titre="Dernières inscriptions" icone="profil" action={<Link to="/admin/utilisateurs" className="text-xs font-semibold text-emerald-700 hover:underline">Gérer les comptes →</Link>}>
        <ul className="divide-y divide-slate-100">{recents.map((c) => (
          <li key={c.id} className="flex items-center gap-3 py-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-emerald-50 font-semibold text-emerald-700">{c.nom.slice(0, 1).toUpperCase()}</span>
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-800">{c.nom}</p><p className="truncate text-xs text-slate-500">{c.email}</p></div>
            <span className="text-xs text-slate-400">{ilYa(c.cree_le)}</span>
          </li>))}</ul>
      </Carte>
      <Carte titre="Derniers événements" icone="document" action={<Link to="/admin/journal" className="text-xs font-semibold text-emerald-700 hover:underline">Journal complet →</Link>}>
        <ul className="divide-y divide-slate-100">{(audit?.evenements || []).map((e) => (
          <li key={e.id} className="flex items-start gap-3 py-2.5 text-sm">
            <Icone nom={e.succes ? 'valider' : 'info'} taille={17} className={'mt-0.5 shrink-0 ' + (e.succes ? 'text-emerald-600' : 'text-rose-600')} />
            <div className="min-w-0 flex-1"><p className="font-medium text-slate-800">{e.action}</p><p className="truncate text-xs text-slate-500">{e.acteur}{e.cible && e.cible !== e.acteur ? ' → ' + e.cible : ''}</p></div>
            <span className="shrink-0 text-xs text-slate-400">{ilYa(e.date.replace(' ', 'T') + 'Z')}</span>
          </li>))}</ul>
        {audit && !audit.evenements.length && <p className="py-6 text-center text-sm text-slate-400">Aucun événement.</p>}
      </Carte>
    </div>
  </>
}
