import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { appel, telechargerFichier } from '../api.js'
import { useAuth } from '../auth.jsx'
import Icone from '../composants/Icone.jsx'
import { Bouton, Carte, EnTete, Indicateur, Messages, Pastille, fmt, ilYa } from '../composants/admin/ui.jsx'

// Administration des comptes : recherche, filtres, activite, role et acces (avec confirmation)
const ACTIVITE = [['estimations', 'Estimations', 'estimer'], ['conversations', 'Conversations', 'assistant'], ['projets', 'Projets', 'suivi'], ['documents', 'Documents', 'document']]
const TRIS = { recents: ['Inscription récente', (a, b) => String(b.cree_le).localeCompare(String(a.cree_le))],
  actifs: ['Plus actifs', (a, b) => total(b) - total(a)], connexion: ['Dernière connexion', (a, b) => String(b.derniere_connexion || '').localeCompare(String(a.derniere_connexion || ''))],
  nom: ['Nom (A → Z)', (a, b) => a.nom.localeCompare(b.nom, 'fr')] }
function total(c) { return Object.values(c.activite || {}).reduce((s, n) => s + n, 0) }

function Confirmation({ action, annuler, confirmer, occupe }) {
  return <AnimatePresence>{action && (
    <motion.div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={annuler}>
      <motion.div role="dialog" aria-modal="true" initial={{ scale: 0.95, y: 10 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95 }} onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <span className={'grid h-11 w-11 place-items-center rounded-xl ' + (action.danger ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600')}><Icone nom={action.danger ? 'info' : 'valider'} /></span>
        <h3 className="mt-4 text-lg font-bold text-slate-900">{action.titre}</h3>
        <p className="mt-1 text-sm text-slate-600">{action.texte}</p>
        <div className="mt-6 flex justify-end gap-2">
          <button onClick={annuler} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Annuler</button>
          <button onClick={confirmer} disabled={occupe} autoFocus className={'rounded-xl px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ' + (action.danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700')}>{occupe ? '…' : action.bouton}</button>
        </div>
      </motion.div>
    </motion.div>)}</AnimatePresence>
}

function Fiche({ compte, fermer, demander, moi }) {
  return <AnimatePresence>{compte && <>
    <motion.div className="fixed inset-0 z-40 bg-slate-950/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={fermer} />
    <motion.aside initial={{ x: 420 }} animate={{ x: 0 }} exit={{ x: 420 }} transition={{ type: 'spring', stiffness: 320, damping: 34 }}
      className="fixed inset-y-0 right-0 z-50 w-full max-w-sm overflow-y-auto bg-white p-6 shadow-2xl" aria-label="Fiche utilisateur">
      <div className="flex items-start justify-between">
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-emerald-300 to-emerald-500 text-xl font-bold text-slate-950">{compte.nom.slice(0, 1).toUpperCase()}</span>
        <button onClick={fermer} aria-label="Fermer" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Icone nom="fermer" /></button>
      </div>
      <h2 className="mt-4 text-xl font-bold text-slate-900">{compte.nom}</h2>
      <p className="text-sm text-slate-500">{compte.email}</p>
      <div className="mt-3 flex gap-2"><Pastille ok={compte.actif} texte={compte.actif ? 'Actif' : 'Suspendu'} /><Pastille neutre texte={compte.role === 'admin' ? 'Administrateur' : 'Utilisateur'} /></div>
      <dl className="mt-6 space-y-2 text-sm">
        <div className="flex justify-between"><dt className="text-slate-500">Inscrit le</dt><dd className="font-medium">{compte.cree_le ? new Date(compte.cree_le).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '—'}</dd></div>
        <div className="flex justify-between"><dt className="text-slate-500">Dernière connexion</dt><dd className="font-medium">{ilYa(compte.derniere_connexion)}</dd></div>
      </dl>
      <p className="mt-6 text-xs font-bold uppercase tracking-wider text-slate-400">Activité</p>
      <div className="mt-2 grid grid-cols-2 gap-2">{ACTIVITE.map(([k, l, i]) => (
        <div key={k} className="rounded-xl border border-slate-100 bg-slate-50 p-3"><Icone nom={i} taille={16} className="text-emerald-600" /><p className="mt-1 text-xl font-bold text-slate-900">{fmt(compte.activite?.[k])}</p><p className="text-xs text-slate-500">{l}</p></div>))}</div>
      <p className="mt-4 text-xs text-slate-400">Par respect de la vie privée, le contenu des estimations, conversations et documents de l’utilisateur n’est pas affiché ici.</p>
      {!moi && <div className="mt-6 grid gap-2">
        <button onClick={() => demander(compte, 'role')} className="rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-700 hover:border-emerald-300">{compte.role === 'admin' ? 'Retirer les droits administrateur' : 'Promouvoir administrateur'}</button>
        <button onClick={() => demander(compte, 'acces')} className={'rounded-xl py-2.5 text-sm font-semibold ' + (compte.actif ? 'bg-rose-50 text-rose-700 hover:bg-rose-100' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100')}>{compte.actif ? 'Suspendre l’accès' : 'Réactiver l’accès'}</button>
      </div>}
    </motion.aside>
  </>}</AnimatePresence>
}

export default function AdminUtilisateurs() {
  const { user } = useAuth()
  const [comptes, setComptes] = useState([])
  const [recherche, setRecherche] = useState('')
  const [role, setRole] = useState('tous')
  const [statut, setStatut] = useState('tous')
  const [tri, setTri] = useState('recents')
  const [fiche, setFiche] = useState(null)
  const [action, setAction] = useState(null)
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState('')
  const [message, setMessage] = useState('')

  const actualiser = useCallback(async () => {
    try { setComptes(await appel('/admin/users')); setErreur('') } catch (e) { setErreur(e.message) }
  }, [])
  useEffect(() => { actualiser() }, [actualiser])

  const liste = useMemo(() => comptes
    .filter((c) => (c.nom + ' ' + c.email).toLowerCase().includes(recherche.trim().toLowerCase()))
    .filter((c) => role === 'tous' || c.role === role)
    .filter((c) => statut === 'tous' || (statut === 'actif') === c.actif)
    .sort(TRIS[tri][1]), [comptes, recherche, role, statut, tri])

  function demander(c, type) {
    if (type === 'role') setAction({ c, corps: { role: c.role === 'admin' ? 'user' : 'admin' }, danger: c.role !== 'admin',
      titre: c.role === 'admin' ? `Retirer les droits de ${c.nom} ?` : `Promouvoir ${c.nom} administrateur ?`,
      texte: c.role === 'admin' ? 'Ce compte retrouvera l’espace utilisateur et perdra l’accès à la console.' : 'Ce compte aura accès à la console : gestion des comptes, journal d’audit et exports de toutes les données.',
      bouton: c.role === 'admin' ? 'Retirer les droits' : 'Promouvoir', fait: c.role === 'admin' ? `${c.nom} n’est plus administrateur.` : `${c.nom} est maintenant administrateur.` })
    else setAction({ c, corps: { actif: !c.actif }, danger: c.actif,
      titre: c.actif ? `Suspendre l’accès de ${c.nom} ?` : `Réactiver l’accès de ${c.nom} ?`,
      texte: c.actif ? 'L’utilisateur ne pourra plus se connecter. Ses données sont conservées et l’accès peut être réactivé à tout moment.' : 'L’utilisateur pourra de nouveau se connecter et retrouver ses données.',
      bouton: c.actif ? 'Suspendre' : 'Réactiver', fait: c.actif ? `Accès de ${c.nom} suspendu.` : `Accès de ${c.nom} réactivé.` })
  }
  async function confirmer() {
    setOccupe(true); setMessage(''); setErreur('')
    try {
      const maj = await appel('/admin/users/' + action.c.id, { methode: 'PATCH', corps: action.corps })
      setMessage(action.fait); setAction(null)
      await actualiser()
      setFiche((f) => (f && f.id === maj.id ? { ...f, ...maj } : f))
    } catch (e) { setErreur(e.message); setAction(null) } finally { setOccupe(false) }
  }

  const selecteur = (val, set, options) => <select value={val} onChange={(e) => set(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-400">
    {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>

  return <>
    <EnTete titre="Utilisateurs" texte="Recherchez un compte, consultez son activité, changez son rôle ou suspendez son accès. Chaque action est tracée dans le journal d’audit."
      action={<div className="flex gap-2"><Bouton icone="telecharger" onClick={() => telechargerFichier('/admin/export/utilisateurs?format=xlsx', 'immoai-utilisateurs.xlsx').catch((e) => setErreur(e.message))}>Exporter</Bouton>
        <Bouton icone="regenerer" onClick={actualiser}>Actualiser</Bouton></div>} />
    <Messages erreur={erreur} message={message} />

    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Indicateur i={0} titre="Comptes" icone="profil" valeur={fmt(comptes.length)} />
      <Indicateur i={1} ton="sky" titre="Actifs" icone="valider" valeur={fmt(comptes.filter((c) => c.actif).length)} />
      <Indicateur i={2} ton="rose" titre="Suspendus" icone="info" valeur={fmt(comptes.filter((c) => !c.actif).length)} />
      <Indicateur i={3} ton="amber" titre="Administrateurs" icone="admin" valeur={fmt(comptes.filter((c) => c.role === 'admin').length)} />
    </div>

    <Carte titre="Comptes" icone="profil" sousTitre={`${liste.length} compte(s) affiché(s)`}>
      <div className="mb-4 flex flex-wrap gap-2">
        <label className="relative min-w-[220px] flex-1"><Icone nom="recherche" taille={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Rechercher un nom ou un e-mail…" className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-emerald-400 focus:bg-white" /></label>
        {selecteur(role, setRole, [['tous', 'Tous les rôles'], ['user', 'Utilisateurs'], ['admin', 'Administrateurs']])}
        {selecteur(statut, setStatut, [['tous', 'Tous les statuts'], ['actif', 'Actifs'], ['suspendu', 'Suspendus']])}
        {selecteur(tri, setTri, Object.entries(TRIS).map(([k, [l]]) => [k, l]))}
      </div>
      <div className="overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Utilisateur</th><th className="px-4 py-3">Rôle</th><th className="px-4 py-3">Accès</th><th className="px-4 py-3">Activité</th><th className="px-4 py-3">Dernière connexion</th><th className="px-4 py-3 text-right">Actions</th></tr></thead>
        <tbody className="divide-y divide-slate-100">{liste.map((c) => {
          const moi = c.id === user.id
          return <tr key={c.id} className="cursor-pointer hover:bg-emerald-50/30" onClick={() => setFiche(c)}>
            <td className="px-4 py-3"><div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-full bg-emerald-50 font-semibold text-emerald-700">{c.nom.slice(0, 1).toUpperCase()}</span><div><b className="text-slate-900">{c.nom}{moi && <span className="ml-1.5 text-xs font-normal text-slate-400">(vous)</span>}</b><p className="text-xs text-slate-500">{c.email}</p></div></div></td>
            <td className="px-4 py-3"><span className={'rounded-full px-2.5 py-1 text-xs font-semibold ' + (c.role === 'admin' ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-600')}>{c.role === 'admin' ? 'Administrateur' : 'Utilisateur'}</span></td>
            <td className="px-4 py-3"><Pastille ok={c.actif} texte={c.actif ? 'Actif' : 'Suspendu'} /></td>
            <td className="px-4 py-3 text-xs text-slate-600">{c.role === 'admin' ? '—' : `${c.activite.estimations} estim. · ${c.activite.conversations} conv. · ${c.activite.projets} proj.`}</td>
            <td className="px-4 py-3 text-slate-500">{ilYa(c.derniere_connexion)}</td>
            <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}><div className="flex justify-end gap-2">
              <button disabled={moi} onClick={() => demander(c, 'role')} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium hover:border-emerald-300 disabled:opacity-40">{c.role === 'admin' ? 'Retirer admin' : 'Promouvoir'}</button>
              <button disabled={moi} onClick={() => demander(c, 'acces')} className={'rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-40 ' + (c.actif ? 'bg-rose-50 text-rose-700 hover:bg-rose-100' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100')}>{c.actif ? 'Suspendre' : 'Réactiver'}</button>
            </div></td>
          </tr>
        })}</tbody>
      </table>{!liste.length && <p className="p-8 text-center text-sm text-slate-500">Aucun compte ne correspond.</p>}</div>
    </Carte>

    <Fiche compte={fiche} moi={fiche?.id === user.id} fermer={() => setFiche(null)} demander={demander} />
    <Confirmation action={action} occupe={occupe} annuler={() => setAction(null)} confirmer={confirmer} />
  </>
}
