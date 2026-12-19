import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { API, appel, jeton } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Embleme } from '../composants/Logo.jsx'
import AnalyseProjet from '../composants/AnalyseProjet.jsx'
import Markdown from '../composants/Markdown.jsx'
import Icone from '../composants/Icone.jsx'

const DEPART = [
  ['Mon projet', 'budget', 'Je dispose de 900 000 DH, je souhaite acheter un appartement à Rabat pour y habiter avec ma famille.'],
  ['Avec un crédit', 'simulateurs', 'J’ai un apport de 200 000 DH et je gagne 18 000 DH par mois : que puis-je acheter à Casablanca ?'],
  ['Démarches', 'suivi', 'Quelles sont les étapes d’un achat immobilier au Maroc ?'],
  ['Vérifications', 'document', 'Comment vérifier un titre foncier ?'],
]
const LIMITE = 2000

function lireSources(value) {
  let sources = value
  if (typeof value === 'string' && value) { try { sources = JSON.parse(value) } catch { return [] } }
  if (!Array.isArray(sources)) return []
  return sources.map((s) => (typeof s === 'string' ? s : s?.document)).filter(Boolean)
}

function groupe(date) {
  const d = new Date(date), j = new Date(); j.setHours(0, 0, 0, 0)
  const ecart = (j - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5
  return ecart <= 0 ? 'Aujourd’hui' : ecart === 1 ? 'Hier' : ecart <= 7 ? '7 derniers jours' : ecart <= 30 ? '30 derniers jours' : 'Plus anciennes'
}

// Affichage progressif d'une reponse recue (effet « ecriture »), interruptible
function Revelation({ texte, actif, onFin }) {
  const [n, setN] = useState(actif ? 0 : texte.length)
  useEffect(() => {
    if (!actif) { setN(texte.length); return }
    setN(0)
    const pas = Math.max(2, Math.ceil(texte.length / 120))
    const t = setInterval(() => setN((x) => {
      if (x + pas >= texte.length) { clearInterval(t); onFin?.(); return texte.length }
      return x + pas
    }), 16)
    return () => clearInterval(t)
  }, [actif, texte, onFin])
  return <Markdown texte={texte.slice(0, n)} />
}

function Action({ icone, libelle, onClick, actif, className = '' }) {
  return <button type="button" onClick={onClick} title={libelle} aria-label={libelle}
    className={'rounded-lg p-1.5 transition ' + (actif ? 'bg-indigo-50 text-indigo-700' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700') + ' ' + className}>
    <Icone nom={icone} taille={15} />
  </button>
}

function CarteDocument({ d }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm">
    <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">{d.type_libelle}</p>
    <p className="mt-1 font-semibold text-slate-900">{d.nom}</p>
    <p className="mt-2 leading-6 text-slate-600">{d.resume}</p>
    {!!d.informations_manquantes.length && <p className="mt-2 text-rose-700"><b>Manquant :</b> {d.informations_manquantes.join(', ')}.</p>}
    {!!d.vigilance.length && <ul className="mt-2 space-y-1">{d.vigilance.slice(0, 4).map((v) => <li key={v.titre} className="rounded-lg bg-amber-50 px-3 py-1.5 text-amber-900"><b>{v.titre}</b> — {v.conseil}</li>)}</ul>}
    {!!d.questions_notaire.length && <><p className="mt-3 font-semibold text-slate-800">À demander au notaire</p><ol className="mt-1 list-inside list-decimal space-y-0.5 text-slate-600">{d.questions_notaire.slice(0, 4).map((q) => <li key={q}>{q}</li>)}</ol></>}
    <Link to="/documents" className="mt-3 inline-block text-xs font-semibold text-indigo-700 hover:underline">Voir l’analyse complète →</Link>
  </div>
}

export default function Assistant() {
  const { user } = useAuth()
  const [status, setStatus] = useState(null)
  const [history, setHistory] = useState([])
  const [conversationId, setConversationId] = useState(null)
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [filtre, setFiltre] = useState('toutes')
  const [menuId, setMenuId] = useState(null)
  const [renommageId, setRenommageId] = useState(null)
  const [nouveauTitre, setNouveauTitre] = useState('')
  const [aPropos, setAPropos] = useState(null)
  const [replie, setReplie] = useState(() => localStorage.getItem('immo_barre_copilote') === '1')
  const [edition, setEdition] = useState(null)          // { index, texte }
  const [copie, setCopie] = useState(null)
  const [enBas, setEnBas] = useState(true)
  const [revelation, setRevelation] = useState(null)    // index du message en cours d'affichage
  const finRevelation = useCallback(() => setRevelation(null), [])
  const [tiroir, setTiroir] = useState(false)           // barre des conversations sur mobile
  const liste = useRef(null)
  const saisie = useRef(null)
  const fichier = useRef(null)
  const rechercheRef = useRef(null)
  const initiale = user?.nom?.slice(0, 1)?.toUpperCase() || '?'

  useEffect(() => {
    Promise.all([appel('/v1/assistant/status'), appel('/v1/assistant/conversations')])
      .then(([s, h]) => { setStatus(s); setHistory(h) }).catch((e) => setError(e.message))
  }, [])
  useEffect(() => { localStorage.setItem('immo_barre_copilote', replie ? '1' : '0') }, [replie])
  const versLeBas = useCallback((doux = true) => {
    const l = liste.current; if (l) l.scrollTo({ top: l.scrollHeight, behavior: doux ? 'smooth' : 'auto' })
  }, [])
  useEffect(() => { if (enBas) versLeBas() }, [messages, enBas, versLeBas])
  useEffect(() => {                                       // zone de saisie qui grandit avec le texte
    const t = saisie.current; if (!t) return
    t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 200) + 'px'
  }, [draft])
  useEffect(() => {
    const raccourcis = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setReplie(false); setTimeout(() => rechercheRef.current?.focus(), 50) }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'o') { e.preventDefault(); nouvelle() }
      if (e.key === 'Escape') setRevelation(null)
    }
    window.addEventListener('keydown', raccourcis)
    return () => window.removeEventListener('keydown', raccourcis)
  })

  const rafraichirHistorique = () => appel('/v1/assistant/conversations').then(setHistory).catch(() => {})

  async function ouvrir(id) {
    setError(''); setEdition(null); setRevelation(null)
    try {
      const rows = await appel(`/v1/assistant/conversations/${id}`)
      setMessages(rows.map((m) => ({ ...m, sources: lireSources(m.sources) })))
      setConversationId(id); setEnBas(true)
    } catch (e) { setError(e.message) }
  }

  function nouvelle() { setConversationId(null); setMessages([]); setDraft(''); setError(''); setEdition(null); setTimeout(() => saisie.current?.focus(), 50) }

  // envoi : question nouvelle, ou modification / regeneration a partir d'un message utilisateur
  async function envoyer(texte, { depuisIndex } = {}) {
    const question = (texte ?? draft).trim()
    if (!question || busy || !status) return
    const remplacer = depuisIndex != null ? messages[depuisIndex]?.id : undefined
    const base = depuisIndex != null ? messages.slice(0, depuisIndex) : messages
    if (texte === undefined) setDraft('')
    setBusy(true); setError(''); setEdition(null); setEnBas(true)
    setMessages([...base, { role: 'user', contenu: question }, { role: 'assistant', attente: true }])
    try {
      const r = await appel('/v1/assistant/chat', { methode: 'POST', corps: { message: question, conversation_id: conversationId, ...(remplacer ? { remplacer_depuis: remplacer } : {}) } })
      setConversationId(r.conversation_id)
      setMessages([...base, { role: 'user', contenu: question, id: r.question_id },
        { role: 'assistant', id: r.message_id, contenu: r.reponse, sources: lireSources(r.sources), analyse: r.analyse, suggestions: r.suggestions, avis: 0 }])
      setRevelation(base.length + 1)
      rafraichirHistorique()
    } catch (e) {
      setMessages(messages); if (texte === undefined) setDraft(question)
      setError(e.message || 'Le message n’a pas pu être envoyé.')
    } finally { setBusy(false) }
  }

  async function joindre(f) {
    if (!f) return
    setBusy(true); setError(''); setEnBas(true)
    setMessages((m) => [...m, { role: 'user', contenu: `📎 ${f.name}`, local: true }, { role: 'assistant', attente: true, local: true }])
    const corps = new FormData(); corps.append('fichier', f)
    try {
      const r = await fetch(API + '/v1/documents', { method: 'POST', body: corps, headers: { Authorization: 'Bearer ' + jeton() } })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(typeof d.detail === 'string' ? d.detail : 'Analyse impossible')
      setMessages((m) => [...m.slice(0, -1), { role: 'assistant', local: true, document: d,
        contenu: `J’ai lu votre document (${d.pages} page(s), ${d.methode}). Voici ce que j’y ai repéré :`,
        suggestions: d.type === 'compromis' ? ['Que contient un compromis de vente ?', 'Quel est le rôle du notaire dans un achat ?']
          : d.type === 'financement' ? ['Comment comparer deux offres de crédit ?', 'Qu\'est-ce que l\'assurance emprunteur ?']
          : ['Comment vérifier un titre foncier ?', 'Quels documents vérifier avant d\'acheter ?'] }])
    } catch (e) {
      setMessages((m) => m.slice(0, -2)); setError(e.message)
    } finally { setBusy(false); if (fichier.current) fichier.current.value = '' }
  }

  async function noter(index, note) {
    const m = messages[index]; if (!m?.id) return
    const nouvelle = m.avis === note ? 0 : note
    setMessages((ms) => ms.map((x, i) => (i === index ? { ...x, avis: nouvelle } : x)))
    appel(`/v1/assistant/messages/${m.id}/avis`, { methode: 'POST', corps: { note: nouvelle } }).catch((e) => setError(e.message))
  }
  function copier(texte, index) {
    navigator.clipboard?.writeText(texte); setCopie(index); setTimeout(() => setCopie(null), 1500)
  }
  function exporter() {
    const titre = history.find((h) => h.id === conversationId)?.titre || 'Conversation'
    const md = [`# ${titre}`, '', ...messages.filter((m) => !m.attente).map((m) => `**${m.role === 'user' ? (user?.nom || 'Moi') : 'Copilote ImmoAI'}**\n\n${m.contenu}${m.sources?.length ? `\n\n_Sources : ${m.sources.join(', ')}_` : ''}\n`)].join('\n')
    const url = URL.createObjectURL(new Blob([md], { type: 'text/markdown;charset=utf-8' }))
    const a = document.createElement('a'); a.href = url; a.download = `copilote-${titre.slice(0, 40).replace(/[^\p{L}\d]+/gu, '-')}.md`; a.click(); URL.revokeObjectURL(url)
  }

  async function modifierDiscussion(id, corps) {
    try {
      const maj = await appel(`/v1/assistant/conversations/${id}`, { methode: 'PATCH', corps })
      setHistory((h) => h.map((x) => (x.id === id ? { ...x, ...maj } : x)))
    } catch (e) { setError(e.message) }
  }
  async function supprimerDiscussion(id) {
    if (!window.confirm('Supprimer cette conversation ?')) return
    try {
      await appel(`/v1/assistant/conversations/${id}`, { methode: 'DELETE' })
      setHistory((h) => h.filter((x) => x.id !== id)); if (id === conversationId) nouvelle()
    } catch (e) { setError(e.message) }
  }

  const filtrees = history.filter((x) => x.titre?.toLowerCase().includes(search.toLowerCase()) && (filtre === 'toutes' || x.favori))
  const sections = [['Épinglées', filtrees.filter((x) => x.epinglee)]]
  for (const x of filtrees.filter((h) => !h.epinglee)) {
    const g = groupe(x.modifie_le); const s = sections.find(([t]) => t === g)
    s ? s[1].push(x) : sections.push([g, [x]])
  }
  const titreCourant = history.find((h) => h.id === conversationId)?.titre
  const dernierAssistant = messages.map((m) => m.role).lastIndexOf('assistant')

  return (
    <div className={'grid h-[calc(100dvh-6.5rem)] min-h-[520px] grid-rows-[minmax(0,1fr)] overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-indigo-950/5 transition-[grid-template-columns] duration-300 ' + (replie ? 'lg:grid-cols-[0px_minmax(0,1fr)]' : 'lg:grid-cols-[290px_minmax(0,1fr)]')}>
      {/* ---------- barre des conversations ---------- */}
      {tiroir && <div className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden" onClick={() => setTiroir(false)} />}
      <aside onClickCapture={(e) => { if (e.target.closest('button[data-ouvre]')) setTiroir(false) }}
        className={'min-h-0 flex-col overflow-hidden border-r border-slate-200 bg-slate-50 lg:static lg:z-auto lg:flex lg:w-auto lg:bg-slate-50/80 ' + (tiroir ? 'fixed inset-y-0 left-0 z-50 flex w-[290px] shadow-2xl ' : 'hidden ') + (replie ? 'lg:invisible' : '')}>
        <div className="space-y-2.5 p-3">
          <button data-ouvre onClick={nouvelle} className="flex w-full items-center gap-2 rounded-xl bg-indigo-700 px-3 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-700/20 transition hover:bg-indigo-800">
            <Icone nom="plus" taille={17} /><span className="flex-1 text-left">Nouvelle conversation</span><kbd className="rounded bg-white/15 px-1.5 text-[10px] font-medium">Ctrl⇧O</kbd>
          </button>
          <label className="relative block">
            <Icone nom="recherche" taille={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input ref={rechercheRef} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher…" aria-label="Rechercher une conversation"
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-12 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
            <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-slate-200 px-1 text-[10px] text-slate-400">Ctrl K</kbd>
          </label>
          <div className="grid grid-cols-2 rounded-xl bg-slate-200/60 p-1 text-xs font-semibold">
            {[['toutes', 'Toutes'], ['favoris', 'Favoris']].map(([v, l]) => <button key={v} onClick={() => setFiltre(v)} className={'flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition ' + (filtre === v ? 'bg-white text-indigo-800 shadow-sm' : 'text-slate-500 hover:text-slate-800')}>{v === 'favoris' && <Icone nom="etoile" taille={13} />}{l}</button>)}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3" onClick={() => setMenuId(null)}>
          {sections.map(([t, elements]) => !!elements.length && <div key={t} className="mb-1.5">
            <p className="flex items-center gap-1.5 px-2.5 pb-1 pt-2.5 text-[11px] font-semibold text-slate-400">{t === 'Épinglées' && <Icone nom="epingle" taille={12} />}{t}</p>
            {elements.map((item) => <div key={item.id} className={'group relative flex items-center rounded-lg transition ' + (item.id === conversationId ? 'bg-white shadow-sm ring-1 ring-indigo-100' : 'hover:bg-white/80')}>
              {renommageId === item.id ? (
                <form className="flex flex-1 items-center gap-1 p-1" onSubmit={(e) => { e.preventDefault(); const v = nouveauTitre.trim(); setRenommageId(null); v && modifierDiscussion(item.id, { titre: v }) }}>
                  <input autoFocus value={nouveauTitre} maxLength={80} onChange={(e) => setNouveauTitre(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setRenommageId(null)}
                    onBlur={(e) => e.currentTarget.form.requestSubmit()} className="min-w-0 flex-1 rounded-md border border-indigo-300 bg-white px-2 py-1 text-sm outline-none ring-2 ring-indigo-100" />
                </form>
              ) : <button data-ouvre onClick={() => ouvrir(item.id)} className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-2 text-left text-sm text-slate-700">
                <span className="truncate">{item.titre}</span>{item.favori && <Icone nom="etoile" taille={12} className="shrink-0 text-amber-500" />}
              </button>}
              {renommageId !== item.id && <button aria-label={`Actions pour ${item.titre}`} onClick={(e) => { e.stopPropagation(); setMenuId(menuId === item.id ? null : item.id) }}
                className={'mr-1 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 ' + (menuId === item.id ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus:opacity-100')}><Icone nom="points" taille={16} /></button>}
              <AnimatePresence>{menuId === item.id && <motion.div initial={{ opacity: 0, scale: .95, y: -4 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: .95 }} onClick={(e) => e.stopPropagation()}
                className="absolute right-1 top-9 z-20 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
                {[['crayon', 'Renommer', () => { setRenommageId(item.id); setNouveauTitre(item.titre) }],
                  ['epingle', item.epinglee ? 'Désépingler' : 'Épingler', () => modifierDiscussion(item.id, { epinglee: !item.epinglee })],
                  ['etoile', item.favori ? 'Retirer des favoris' : 'Ajouter aux favoris', () => modifierDiscussion(item.id, { favori: !item.favori })]]
                  .map(([i, l, f]) => <button key={l} onClick={() => { setMenuId(null); f() }} className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"><Icone nom={i} taille={15} className="text-slate-400" />{l}</button>)}
                <div className="my-1 border-t border-slate-100" />
                <button onClick={() => { setMenuId(null); supprimerDiscussion(item.id) }} className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-rose-600 hover:bg-rose-50"><Icone nom="corbeille" taille={15} />Supprimer</button>
              </motion.div>}</AnimatePresence>
            </div>)}
          </div>)}
          {!filtrees.length && <p className="px-3 py-6 text-center text-sm text-slate-400">{filtre === 'favoris' ? 'Aucune discussion en favori' : 'Aucune conversation'}</p>}
        </div>
        <div className="m-3 flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-500"><Icone nom="document" taille={15} className="text-indigo-500" />{status ? `${status.documents} guides de référence` : 'Chargement…'}</div>
      </aside>

      {/* ---------- conversation ---------- */}
      <section className="relative flex min-h-0 min-w-0 flex-col bg-gradient-to-b from-white to-slate-50/60">
        <header className="flex shrink-0 items-center gap-2 border-b border-slate-100 bg-white/80 px-3 py-2.5 backdrop-blur sm:px-5">
          <button onClick={() => (window.matchMedia('(min-width: 1024px)').matches ? setReplie((r) => !r) : setTiroir(true))} aria-label="Afficher ou masquer les conversations" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Icone nom="panneau" taille={18} /></button>
          {replie && <button onClick={nouvelle} aria-label="Nouvelle conversation" className="hidden rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:block"><Icone nom="plus" taille={18} /></button>}
          <Embleme taille={34} anime={false} />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-sm font-semibold text-slate-900">{titreCourant || 'Copilote ImmoAI'}</h2>
            <p className="flex items-center gap-1.5 text-xs text-slate-500"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Assistant d’achat · {status?.configure ? 'IA connectée aux guides' : 'calculateurs et guides locaux'}</p>
          </div>
          {messages.length > 0 && <button onClick={exporter} title="Exporter en Markdown" className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"><Icone nom="telecharger" taille={15} /><span className="hidden sm:inline">Exporter</span></button>}
          <button onClick={() => appel('/v1/assistant/about').then(setAPropos).catch((e) => setError(e.message))} className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"><Icone nom="info" taille={15} /><span className="hidden sm:inline">À propos</span></button>
        </header>

        <div ref={liste} onScroll={(e) => { const l = e.currentTarget; setEnBas(l.scrollHeight - l.scrollTop - l.clientHeight < 80) }}
          className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8" aria-live="polite">
          {!messages.length ? (
            <div className="mx-auto flex min-h-full max-w-2xl flex-col justify-center">
              <motion.div initial={{ scale: .8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 16 }} className="mx-auto"><Embleme taille={60} /></motion.div>
              <h2 className="mt-5 text-center font-serif text-3xl font-bold text-slate-900">Bonjour {user?.nom}, parlons de votre projet</h2>
              <p className="mx-auto mt-3 max-w-xl text-center text-slate-500">Décrivez votre achat : j’analyse votre budget avec les calculateurs de l’application, je chiffre les frais, je signale les points difficiles et je propose un plan. Vous pouvez aussi joindre un document (📎).</p>
              <div className="mt-8 grid gap-3 sm:grid-cols-2">{DEPART.map(([t, i, q], k) =>
                <motion.button key={q} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .1 + k * .06 }} onClick={() => envoyer(q)}
                  className="group rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md">
                  <span className="flex items-center gap-2 text-xs font-semibold text-indigo-700"><Icone nom={i} taille={15} />{t}</span>
                  <span className="mt-1.5 block text-sm leading-6 text-slate-700">{q}</span>
                </motion.button>)}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-7">
              {messages.map((m, index) => {
                const moi = m.role === 'user'
                const dernier = index === dernierAssistant
                if (moi) return <motion.div key={index} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="group flex flex-col items-end">
                  {edition?.index === index ? (
                    <form onSubmit={(e) => { e.preventDefault(); envoyer(edition.texte, { depuisIndex: index }) }} className="w-full max-w-[85%] rounded-2xl border border-indigo-300 bg-white p-3 shadow-sm ring-4 ring-indigo-50">
                      <textarea autoFocus value={edition.texte} maxLength={LIMITE} onChange={(e) => setEdition({ index, texte: e.target.value })} rows={3}
                        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.form.requestSubmit() } if (e.key === 'Escape') setEdition(null) }}
                        className="w-full resize-none bg-transparent text-sm outline-none" />
                      <div className="mt-2 flex justify-end gap-2"><button type="button" onClick={() => setEdition(null)} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100">Annuler</button><button disabled={!edition.texte.trim() || busy} className="rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Envoyer</button></div>
                    </form>
                  ) : <>
                    <div className="flex max-w-[85%] items-start gap-2.5">
                      <div className="whitespace-pre-wrap rounded-2xl rounded-tr-md bg-indigo-700 px-4 py-2.5 text-sm leading-6 text-white shadow-sm">{m.contenu}</div>
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-amber-300 to-amber-500 text-xs font-bold text-indigo-950">{initiale}</span>
                    </div>
                    {!m.local && <div className="mr-10 mt-1 flex gap-0.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                      <Action icone="copier" libelle={copie === index ? 'Copié' : 'Copier'} onClick={() => copier(m.contenu, index)} actif={copie === index} />
                      {m.id && <Action icone="crayon" libelle="Modifier la question" onClick={() => setEdition({ index, texte: m.contenu })} />}
                    </div>}
                  </>}
                </motion.div>

                return <motion.div key={index} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="group flex gap-3">
                  <div className="shrink-0 pt-0.5"><Embleme taille={30} anime={false} /></div>
                  <div className="min-w-0 flex-1 text-sm text-slate-800">
                    {m.attente ? <span className="flex items-center gap-2 py-1.5 text-slate-500" aria-label="Le copilote rédige sa réponse">
                      {[0, 1, 2].map((d) => <motion.span key={d} className="h-2 w-2 rounded-full bg-indigo-400" animate={{ y: [0, -5, 0], opacity: [.5, 1, .5] }} transition={{ duration: .8, repeat: Infinity, delay: d * .15 }} />)}
                      <span className="text-xs">Analyse en cours…</span>
                    </span> : <>
                      <Revelation texte={m.contenu || ''} actif={revelation === index} onFin={finRevelation} />
                      {revelation !== index && <>
                        {m.analyse && <AnalyseProjet analyse={m.analyse} />}
                        {m.document && <div className="mt-3"><CarteDocument d={m.document} /></div>}
                        {!!m.sources?.length && <div className="mt-3 flex flex-wrap items-center gap-1.5"><span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Sources</span>{m.sources.map((s) => <span key={s} className="inline-flex items-center gap-1 rounded-full border border-indigo-100 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-800"><Icone nom="document" taille={11} />{s}</span>)}</div>}
                        <div className={'mt-2 flex items-center gap-0.5 transition ' + (dernier ? '' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100')}>
                          <Action icone={copie === index ? 'valider' : 'copier'} libelle={copie === index ? 'Copié' : 'Copier la réponse'} onClick={() => copier(m.contenu, index)} actif={copie === index} />
                          {m.id && <>
                            <Action icone="pouce" libelle="Réponse utile" onClick={() => noter(index, 1)} actif={m.avis === 1} />
                            <Action icone="pouce" libelle="Réponse à améliorer" onClick={() => noter(index, -1)} actif={m.avis === -1} className="[&>svg]:rotate-180" />
                          </>}
                          {dernier && m.id && messages[index - 1]?.id && <Action icone="regenerer" libelle="Régénérer la réponse" onClick={() => envoyer(messages[index - 1].contenu, { depuisIndex: index - 1 })} />}
                          {m.avis === -1 && <span className="ml-2 text-xs text-slate-400">Merci, c’est noté.</span>}
                        </div>
                        {dernier && !busy && !!m.suggestions?.length && <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .15 }} className="mt-4 space-y-1.5">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Pour aller plus loin</p>
                          {m.suggestions.map((s) => <button key={s} onClick={() => envoyer(s)} className="group/s flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left text-sm text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-800">
                            <Icone nom="envoyer" taille={14} className="shrink-0 text-slate-300 transition group-hover/s:text-indigo-600" /><span className="flex-1">{s}</span></button>)}
                        </motion.div>}
                      </>}
                    </>}
                  </div>
                </motion.div>
              })}
            </div>
          )}
        </div>

        <AnimatePresence>{!enBas && messages.length > 0 && <motion.button initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} onClick={() => { setEnBas(true); versLeBas() }}
          aria-label="Revenir en bas" className="absolute bottom-32 left-1/2 z-10 grid h-9 w-9 -translate-x-1/2 place-items-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-lg hover:text-indigo-700"><Icone nom="flecheBas" taille={17} /></motion.button>}</AnimatePresence>

        {error && <p role="alert" className="mx-4 mb-2 shrink-0 rounded-xl border border-rose-100 bg-rose-50 p-3 text-sm text-rose-700 sm:mx-8">{error}</p>}

        <form onSubmit={(e) => { e.preventDefault(); envoyer() }} className="shrink-0 px-4 pb-3 pt-1 sm:px-8">
          <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-sm transition focus-within:border-indigo-300 focus-within:shadow-md focus-within:ring-4 focus-within:ring-indigo-50">
            <textarea ref={saisie} id="assistant-message" value={draft} onChange={(e) => setDraft(e.target.value.slice(0, LIMITE))} rows={1} disabled={!status}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); envoyer() } }}
              placeholder="Décrivez votre projet ou posez une question…" aria-label="Votre message"
              className="block max-h-[200px] w-full resize-none bg-transparent px-4 pb-1 pt-3.5 text-sm text-slate-800 outline-none placeholder:text-slate-400" />
            <div className="flex items-center gap-1 px-2 pb-2">
              <button type="button" onClick={() => fichier.current?.click()} disabled={busy} title="Joindre un document (PDF, image)" aria-label="Joindre un document"
                className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-indigo-700 disabled:opacity-40"><Icone nom="trombone" taille={18} /></button>
              <input ref={fichier} type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" className="hidden" onChange={(e) => joindre(e.target.files?.[0])} />
              <span className="hidden text-[11px] text-slate-400 sm:inline">Titre foncier, compromis, devis, offre de prêt…</span>
              <span className="flex-1" />
              {draft.length > LIMITE * .75 && <span className={'mr-1 text-[11px] ' + (draft.length >= LIMITE ? 'text-rose-600' : 'text-slate-400')}>{draft.length} / {LIMITE}</span>}
              {revelation != null
                ? <button type="button" onClick={() => setRevelation(null)} aria-label="Afficher toute la réponse" title="Afficher toute la réponse (Échap)" className="grid h-9 w-9 place-items-center rounded-xl bg-slate-900 text-white transition hover:bg-slate-700"><Icone nom="stop" taille={14} /></button>
                : <button type="submit" disabled={!status || busy || !draft.trim()} aria-label="Envoyer" className="grid h-9 w-9 place-items-center rounded-xl bg-indigo-700 text-white shadow-md shadow-indigo-600/30 transition hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-30"><Icone nom="envoyer" taille={16} /></button>}
            </div>
          </div>
          <p className="mt-1.5 text-center text-[11px] text-slate-400">Entrée pour envoyer · Maj+Entrée pour une nouvelle ligne · Les montants viennent des calculateurs de l’application ; à confirmer avec un professionnel.</p>
        </form>
      </section>

      <AnimatePresence>{aPropos && <motion.div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/50 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAPropos(null)}>
        <motion.div role="dialog" aria-label="À propos du Copilote" onClick={(e) => e.stopPropagation()} initial={{ y: 24, scale: .97 }} animate={{ y: 0, scale: 1 }} exit={{ y: 24, scale: .97 }} className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white shadow-2xl">
          <div className="flex items-center gap-4 bg-gradient-to-r from-[#0b1033] to-indigo-800 p-6 text-white">
            <Embleme taille={56} />
            <div className="flex-1"><p className="text-xs font-bold uppercase tracking-[.25em] text-amber-300">À propos</p><h2 className="font-serif text-2xl font-bold">{aPropos.nom}</h2><p className="text-sm text-indigo-200">Version {aPropos.version}</p></div>
            <button onClick={() => setAPropos(null)} aria-label="Fermer" className="rounded-lg p-2 hover:bg-white/10"><Icone nom="fermer" /></button>
          </div>
          <div className="space-y-6 p-6 text-sm text-slate-700">
            <p className="leading-6">{aPropos.description}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl bg-indigo-50 p-4"><p className="text-xs font-semibold uppercase tracking-wider text-indigo-700">Moteur</p><p className="mt-1">{aPropos.moteur}</p></div>
              <div className="rounded-2xl bg-amber-50 p-4"><p className="text-xs font-semibold uppercase tracking-wider text-amber-800">Vos échanges</p><p className="mt-1"><b>{aPropos.vos_statistiques.discussions}</b> discussions · <b>{aPropos.vos_statistiques.questions_posees}</b> questions</p></div>
            </div>
            <div><h3 className="font-semibold text-slate-900">Ce que je sais faire</h3><ul className="mt-2 space-y-1.5">{aPropos.capacites.map((c) => <li key={c} className="flex gap-2"><Icone nom="valider" taille={16} className="mt-0.5 shrink-0 text-emerald-600" />{c}</li>)}</ul></div>
            <div><h3 className="font-semibold text-slate-900">Raccourcis</h3><ul className="mt-2 grid gap-1.5 sm:grid-cols-2">{[['Ctrl ⇧ O', 'Nouvelle conversation'], ['Ctrl K', 'Rechercher'], ['Entrée', 'Envoyer'], ['Échap', 'Afficher toute la réponse']].map(([k, l]) => <li key={k} className="flex items-center gap-2"><kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px]">{k}</kbd>{l}</li>)}</ul></div>
            <div><h3 className="font-semibold text-slate-900">Mes limites</h3><ul className="mt-2 list-inside list-disc space-y-1 text-slate-600">{aPropos.limites.map((l) => <li key={l}>{l}</li>)}</ul></div>
            <p className="rounded-xl bg-slate-50 p-4 text-xs leading-5 text-slate-500"><b className="text-slate-700">Confidentialité.</b> {aPropos.confidentialite}</p>
          </div>
        </motion.div>
      </motion.div>}</AnimatePresence>
    </div>
  )
}
