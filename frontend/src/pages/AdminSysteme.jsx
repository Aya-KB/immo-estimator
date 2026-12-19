import { useCallback, useEffect, useState } from 'react'
import { appel } from '../api.js'
import Derive from '../composants/Derive.jsx'
import Icone from '../composants/Icone.jsx'
import JournalAudit, { ExportsAdmin } from '../composants/JournalAudit.jsx'
import { Bouton, Carte, EnTete, Ligne, Messages, Pastille, duree, fmt } from '../composants/admin/ui.jsx'

// Pages "systeme" de l'administration : surveillance, journal d'audit, exports

export function Surveillance() {
  const [m, setM] = useState(null)
  const [erreur, setErreur] = useState('')
  const [message, setMessage] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [maj, setMaj] = useState(null)

  const actualiser = useCallback(async () => {
    try { setM(await appel('/admin/monitor')); setErreur(''); setMaj(new Date()) } catch (e) { setErreur(e.message) }
  }, [])
  useEffect(() => {
    actualiser()
    const t = setInterval(actualiser, 15000)
    return () => clearInterval(t)
  }, [actualiser])

  async function rechargerModele() {
    setOccupe(true); setMessage('')
    try { const r = await appel('/admin/model/reload', { methode: 'POST' }); setMessage('Modèle rechargé : ' + r.version_modele); await actualiser() }
    catch (e) { setErreur(e.message) } finally { setOccupe(false) }
  }

  return <>
    <EnTete titre="Surveillance du système" texte={'État de l’API, du modèle de prédiction et de la base de données, actualisé automatiquement toutes les 15 secondes' + (maj ? ` (dernière mise à jour ${maj.toLocaleTimeString('fr-FR')}).` : '.')}
      action={<Bouton icone="regenerer" onClick={actualiser}>Actualiser</Bouton>} />
    <Messages erreur={erreur} message={message} />

    <div className="grid gap-6 xl:grid-cols-3">
      <Carte titre="API" icone="admin">
        {m ? <>
          <Ligne label="Statut"><Pastille ok={m.api.statut === 'ok'} texte={m.api.statut === 'ok' ? 'Opérationnelle' : 'Dégradée'} /></Ligne>
          <Ligne label="Version">{m.api.version}</Ligne>
          <Ligne label="Instance (pod)"><code className="text-xs">{m.api.hote}</code></Ligne>
          <Ligne label="Disponible depuis">{duree(m.api.uptime_s)}</Ligne>
          <Ligne label="Copilote IA"><Pastille ok texte={m.assistant_configure ? 'Modèle externe' : 'Guides locaux'} /></Ligne>
          <Ligne label="Satisfaction du copilote">{m.assistant_avis?.satisfaction_pct != null ? `${m.assistant_avis.satisfaction_pct} % · ${m.assistant_avis.positifs} 👍 / ${m.assistant_avis.negatifs} 👎` : 'Aucun avis'}</Ligne>
        </> : <p className="text-sm text-slate-400">Chargement…</p>}
      </Carte>
      <Carte titre="Modèle de prédiction" icone="estimer" action={<Bouton onClick={rechargerModele} disabled={occupe} icone="regenerer">{occupe ? 'Rechargement…' : 'Recharger'}</Bouton>}>
        {m ? <>
          <Ligne label="Chargé"><Pastille ok={m.modele.charge} texte={m.modele.charge ? 'Oui' : 'Non'} /></Ligne>
          <Ligne label="Version">{m.modele.version}</Ligne>
          <Ligne label="Algorithme">{String(m.modele.algorithme || '').replace(/_/g, ' ')}</Ligne>
          <Ligne label="R² (validation)">{Number(m.modele.r2_dh).toFixed(4)}</Ligne>
          <Ligne label="Dernière évaluation pipeline">{m.pipeline?.derniere_evaluation_locale?.r2_dh ? 'R² ' + Number(m.pipeline.derniere_evaluation_locale.r2_dh).toFixed(4) : '—'}</Ligne>
        </> : <p className="text-sm text-slate-400">Chargement…</p>}
      </Carte>
      <Carte titre="Base de données" icone="document">
        {m ? <>
          <Ligne label="Statut"><Pastille ok={m.base.statut === 'ok'} texte={m.base.statut === 'ok' ? 'Accessible' : 'Erreur'} /></Ligne>
          <Ligne label="Estimations stockées">{fmt(m.base.nb_estimations)}</Ligne>
          <Ligne label="Dernière estimation">{m.base.derniere_estimation ? new Date(m.base.derniere_estimation).toLocaleString('fr-FR') : '—'}</Ligne>
          <Ligne label="Erreurs serveur récentes"><Pastille ok={!m.erreurs_api.length} texte={m.erreurs_api.length ? `${m.erreurs_api.length} erreur(s)` : 'Aucune'} /></Ligne>
        </> : <p className="text-sm text-slate-400">Chargement…</p>}
      </Carte>
    </div>

    <Carte titre="Journal des erreurs serveur" icone="info" sousTitre="Les 20 dernières erreurs 5xx, avec l’identifiant de requête à retrouver dans les journaux de l’API.">
      {m?.erreurs_api?.length ? <ul className="max-h-80 space-y-2 overflow-y-auto">{[...m.erreurs_api].reverse().map((e, i) => (
        <li key={i} className="rounded-xl border border-rose-100 bg-rose-50/50 p-3 text-xs"><div className="flex justify-between"><b className="text-rose-700">{e.statut} · {e.methode} {e.chemin}</b><span className="text-slate-400">{new Date(e.date).toLocaleString('fr-FR')}</span></div><code className="text-slate-500">{e.request_id}</code></li>
      ))}</ul> : <div className="grid h-40 place-items-center text-center"><div><span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-emerald-50 text-emerald-600"><Icone nom="valider" taille={24} /></span><p className="mt-3 text-sm font-medium text-slate-700">Aucune erreur serveur récente</p></div></div>}
    </Carte>

    <Derive />
  </>
}

export function Journal() {
  return <>
    <EnTete titre="Journal d’audit" texte="Connexions, refus, changements de rôle, suspensions, rechargements du modèle et exports : chaque action sensible est tracée, sans jamais enregistrer de mot de passe." />
    <Carte titre="Événements" icone="document"><JournalAudit /></Carte>
  </>
}

export function Exports() {
  const [erreur, setErreur] = useState('')
  const [message, setMessage] = useState('')
  return <>
    <EnTete titre="Exports" texte="Téléchargez les données de la plateforme au format Excel ou CSV. Chaque export est enregistré dans le journal d’audit." />
    <Messages erreur={erreur} message={message} />
    <Carte titre="Jeux de données" icone="telecharger">
      <ExportsAdmin onErreur={setErreur} onFait={() => setMessage('Export téléchargé et tracé dans le journal d’audit.')} />
    </Carte>
    <p className="text-xs text-slate-500">Les fichiers contiennent des données personnelles (noms, e-mails) : conservez-les en lieu sûr et supprimez-les après usage.</p>
  </>
}
