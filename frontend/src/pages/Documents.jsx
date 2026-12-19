import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { API, appel, jeton } from '../api.js'
import BandeauPage from '../composants/BandeauPage.jsx'
import Icone from '../composants/Icone.jsx'
import { fmt } from '../composants/AnalyseProjet.jsx'

const EXEMPLES = ['Titre foncier', 'Compromis de vente', 'Descriptif du logement', 'Devis de travaux', 'Offre de prêt']

function Rapport({ d, fermer }) {
  return <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
    <div className="rounded-2xl bg-gradient-to-br from-[#0b1033] via-indigo-900 to-indigo-700 p-6 text-white shadow-lg">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-xs font-bold uppercase tracking-[.2em] text-amber-300">{d.type_libelle}</p><h2 className="mt-1 font-serif text-2xl font-bold">{d.nom}</h2>
          <p className="mt-1 text-sm text-indigo-200">{d.pages} page(s) · {d.methode} · {fmt(d.nb_caracteres)} caractères lus</p></div>
        {fermer && <button onClick={fermer} className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20">Fermer</button>}
      </div>
      <p className="mt-4 leading-7 text-indigo-50">{d.resume}</p>
    </div>

    <div className="grid gap-5 lg:grid-cols-2">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h3 className="font-serif text-lg font-bold">Montants et dates</h3>
        {d.montants.length ? <ul className="mt-3 divide-y divide-slate-100 text-sm">{d.montants.map((m) => <li key={m.montant + m.contexte} className="flex justify-between gap-3 py-2"><span className="text-slate-600">{m.contexte}</span><b className="whitespace-nowrap">{fmt(m.montant)} DH</b></li>)}</ul> : <p className="mt-3 text-sm text-slate-400">Aucun montant en dirhams repéré.</p>}
        <div className="mt-4 flex flex-wrap gap-1.5">{d.dates.map((x) => <span key={x} className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-800">📅 {x}</span>)}
          {d.surfaces.map((x) => <span key={'s' + x} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">{x} m²</span>)}
          {d.taux.map((x) => <span key={'t' + x} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">{x} %</span>)}
          {d.references_foncieres.map((x) => <span key={'r' + x} className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">TF {x}</span>)}</div>
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h3 className="font-serif text-lg font-bold">Informations attendues</h3>
        <ul className="mt-3 space-y-1.5 text-sm">
          {d.informations_presentes.map((x) => <li key={x} className="flex gap-2 text-slate-700"><span className="text-emerald-600">✓</span>{x}</li>)}
          {d.informations_manquantes.map((x) => <li key={x} className="flex gap-2 font-medium text-rose-700"><span>✕</span>{x} <span className="font-normal text-rose-400">— non trouvée</span></li>)}
          {!d.informations_presentes.length && !d.informations_manquantes.length && <li className="text-slate-400">Type de document non reconnu : pas de liste de contrôle.</li>}
        </ul>
      </section>
    </div>

    {!!d.vigilance.length && <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-6">
      <h3 className="font-serif text-lg font-bold text-amber-900">Points qui méritent votre attention</h3>
      <ul className="mt-3 grid gap-3 md:grid-cols-2">{d.vigilance.map((v) => <li key={v.titre} className="rounded-xl bg-white p-4 text-sm shadow-sm"><b className="text-amber-900">{v.titre}</b><p className="mt-1 text-slate-600">{v.conseil}</p></li>)}</ul>
    </section>}

    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-serif text-lg font-bold">Questions à poser au notaire</h3>
        <button onClick={() => navigator.clipboard?.writeText(d.questions_notaire.map((q, i) => `${i + 1}. ${q}`).join('\n'))} className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100">Copier la liste</button></div>
      <ol className="mt-3 space-y-2 text-sm">{d.questions_notaire.map((q, i) => <li key={q} className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-indigo-700 text-xs font-bold text-white">{i + 1}</span><span className="pt-0.5 text-slate-700">{q}</span></li>)}</ol>
    </section>
    <p className="text-xs text-slate-400">{d.avertissement}</p>
  </motion.section>
}

export default function Documents() {
  const [liste, setListe] = useState([])
  const [actif, setActif] = useState(null)
  const [statut, setStatut] = useState(null)
  const [encours, setEncours] = useState(false)
  const [survol, setSurvol] = useState(false)
  const [erreur, setErreur] = useState('')
  const entree = useRef(null)
  const charger = () => appel('/v1/documents').then(setListe).catch((e) => setErreur(e.message))
  useEffect(() => { charger(); appel('/v1/documents/statut').then(setStatut).catch(() => {}) }, [])

  async function envoyer(fichier) {
    if (!fichier) return
    setErreur(''); setEncours(true); setActif(null)
    const corps = new FormData(); corps.append('fichier', fichier)
    try {
      const r = await fetch(API + '/v1/documents', { method: 'POST', body: corps, headers: { Authorization: 'Bearer ' + jeton() } })
      const data = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Analyse impossible')
      setActif(data); charger()
    } catch (e) { setErreur(e.message) } finally { setEncours(false); if (entree.current) entree.current.value = '' }
  }
  async function supprimer(id) {
    if (!window.confirm('Supprimer cette analyse ?')) return
    await appel(`/v1/documents/${id}`, { methode: 'DELETE' }).catch((e) => setErreur(e.message))
    if (actif?.id === id) setActif(null); charger()
  }

  return <div className="space-y-7">
    <BandeauPage surtitre="Mon dossier" titre="Analyse de documents" texte="Importez un titre foncier, un compromis, un devis ou une offre de prêt : montants, dates, informations manquantes, clauses à vérifier et questions pour le notaire." />

    <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-6">
        <div onDragOver={(e) => { e.preventDefault(); setSurvol(true) }} onDragLeave={() => setSurvol(false)}
          onDrop={(e) => { e.preventDefault(); setSurvol(false); envoyer(e.dataTransfer.files?.[0]) }}
          className={'relative grid place-items-center rounded-2xl border-2 border-dashed p-10 text-center transition ' + (survol ? 'border-indigo-500 bg-indigo-50' : 'border-slate-300 bg-white')}>
          {encours ? <div><motion.span className="mx-auto block h-10 w-10 rounded-full border-4 border-indigo-200 border-t-indigo-600" animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.9, ease: 'linear' }} /><p className="mt-4 font-medium text-slate-700">Lecture et analyse du document…</p></div> : <>
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-indigo-50 text-indigo-600"><Icone nom="document" taille={28} /></span>
            <p className="mt-4 font-semibold text-slate-900">Glissez un document ici</p>
            <p className="mt-1 text-sm text-slate-500">PDF, JPG ou PNG · 10 Mo maximum</p>
            <button onClick={() => entree.current?.click()} className="mt-4 rounded-xl bg-indigo-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800">Choisir un fichier</button>
            <input ref={entree} type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" className="hidden" onChange={(e) => envoyer(e.target.files?.[0])} />
            <div className="mt-5 flex flex-wrap justify-center gap-1.5">{EXEMPLES.map((x) => <span key={x} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-500">{x}</span>)}</div>
          </>}
        </div>
        {statut && !statut.ocr_images && <p className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">Sur ce serveur, l’OCR des images n’est pas installé : les PDF contenant du texte sont analysés, les photos et scans le sont dans la version déployée (Docker / Kubernetes).</p>}
        {erreur && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{erreur}</p>}
        <AnimatePresence mode="wait">{actif && <Rapport key={actif.id} d={actif} fermer={() => setActif(null)} />}</AnimatePresence>
      </div>

      <aside className="space-y-3 lg:sticky lg:top-24">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="font-semibold text-slate-900">Mes documents analysés</h3>
          {liste.length ? <ul className="mt-3 space-y-2">{liste.map((d) => <li key={d.id} className={'flex items-center gap-2 rounded-xl border p-3 transition ' + (actif?.id === d.id ? 'border-indigo-300 bg-indigo-50' : 'border-slate-100 hover:border-indigo-200')}>
            <button onClick={() => setActif(d)} className="min-w-0 flex-1 text-left"><p className="truncate text-sm font-medium text-slate-800">{d.nom}</p><p className="text-xs text-slate-400">{d.type_libelle} · {new Date(d.cree_le).toLocaleDateString('fr-FR')}</p></button>
            <button onClick={() => supprimer(d.id)} aria-label={'Supprimer ' + d.nom} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Icone nom="corbeille" taille={15} /></button>
          </li>)}</ul> : <p className="mt-2 text-sm text-slate-400">Aucun document pour l’instant.</p>}
        </section>
        <section className="rounded-2xl bg-slate-50 p-5 text-xs leading-5 text-slate-500"><b className="text-slate-700">Confidentialité.</b> Le document est lu sur le serveur de l’application, n’est envoyé à aucun service externe et n’est pas conservé : seul le résultat de l’analyse est enregistré dans votre espace.</section>
      </aside>
    </div>
  </div>
}
