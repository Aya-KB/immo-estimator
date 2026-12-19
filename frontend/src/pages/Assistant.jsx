import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { appel } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Embleme } from '../composants/Logo.jsx'
import AnalyseProjet from '../composants/AnalyseProjet.jsx'
import Icone from '../composants/Icone.jsx'

const suggestions = [
  'Je dispose de 900 000 DH, je souhaite acheter un appartement à Rabat pour y habiter avec ma famille.',
  'J’ai un apport de 200 000 DH et je gagne 18 000 DH par mois : que puis-je acheter à Casablanca ?',
  'Quels documents vérifier avant un achat ?',
  'Comment comparer deux offres de crédit ?',
  'Comment calculer un rendement locatif prudent ?',
  'Quelles étapes pour acheter un bien au Maroc ?',
]

function lireSources(value) {
  let sources = value
  if (typeof value === 'string' && value) {
    try { sources = JSON.parse(value) } catch { return [] }
  }
  if (!Array.isArray(sources)) return []
  return sources
    .map((source) => typeof source === 'string' ? source : source?.document)
    .filter(Boolean)
}

export default function Assistant() {
  const [status, setStatus] = useState(null)
  const [history, setHistory] = useState([])
  const [conversationId, setConversationId] = useState(null)
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const messageListRef = useRef(null)
  const { user } = useAuth()
  const [filtre, setFiltre] = useState('toutes')
  const [menuId, setMenuId] = useState(null)
  const [renommageId, setRenommageId] = useState(null)
  const [nouveauTitre, setNouveauTitre] = useState('')
  const [aPropos, setAPropos] = useState(null)

  async function modifierDiscussion(id, corps) {
    setError('')
    try {
      const maj = await appel(`/v1/assistant/conversations/${id}`, { methode: 'PATCH', corps })
      setHistory((h) => h.map((x) => (x.id === id ? { ...x, ...maj } : x))
        .sort((a, b) => (b.epinglee - a.epinglee) || String(b.modifie_le).localeCompare(String(a.modifie_le))))
    } catch (e) { setError(e.message) }
  }
  async function validerRenommage(id) {
    const t = nouveauTitre.trim()
    setRenommageId(null)
    if (t) await modifierDiscussion(id, { titre: t })
  }
  async function ouvrirAPropos() {
    try { setAPropos(await appel('/v1/assistant/about')) } catch (e) { setError(e.message) }
  }

  useEffect(() => {
    let active = true
    Promise.all([appel('/v1/assistant/status'), appel('/v1/assistant/conversations')])
      .then(([nextStatus, nextHistory]) => {
        if (!active) return
        setStatus(nextStatus)
        setHistory(nextHistory)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const list = messageListRef.current
    if (list) list.scrollTo({ top: list.scrollHeight, behavior: 'smooth' })
  }, [messages])

  async function loadConversation(id) {
    setError('')
    try {
      const rows = await appel(`/v1/assistant/conversations/${id}`)
      setMessages(rows.map((message) => ({
        ...message,
        sources: lireSources(message.sources),
      })))
      setConversationId(id)
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function sendMessage(event) {
    event?.preventDefault()
    const question = draft.trim()
    if (!question || busy || !status) return

    setDraft('')
    setBusy(true)
    setError('')
    setMessages((current) => [
      ...current,
      { role: 'user', contenu: question },
      { role: 'assistant', attente: true },
    ])

    try {
      const result = await appel('/v1/assistant/chat', {
        methode: 'POST',
        corps: { message: question, conversation_id: conversationId },
      })
      if (typeof result?.reponse !== 'string') {
        throw new Error('La réponse reçue est incomplète. Réessayez dans un instant.')
      }
      setConversationId(result.conversation_id)
      setMessages((current) => [
        ...current.slice(0, -1),
        { role: 'assistant', contenu: result.reponse, sources: lireSources(result.sources), analyse: result.analyse },
      ])
      setHistory(await appel('/v1/assistant/conversations'))
    } catch (requestError) {
      setMessages((current) => current.slice(0, -2))
      setDraft(question)
      setError(requestError.message || 'Le message n’a pas pu être envoyé.')
    } finally {
      setBusy(false)
    }
  }

  async function deleteConversation(id) {
    if (!window.confirm('Supprimer cette conversation ?')) return
    setError('')
    try {
      await appel(`/v1/assistant/conversations/${id}`, { methode: 'DELETE' })
      setHistory((current) => current.filter((item) => item.id !== id))
      if (id === conversationId) {
        setConversationId(null)
        setMessages([])
      }
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  function startNewConversation() {
    setConversationId(null)
    setMessages([])
    setDraft('')
    setError('')
  }

  const filteredHistory = history.filter((item) =>
    item.titre?.toLocaleLowerCase().includes(search.toLocaleLowerCase()) && (filtre === 'toutes' || item.favori),
  )
  const epinglees = filteredHistory.filter((x) => x.epinglee)
  const autres = filteredHistory.filter((x) => !x.epinglee)

  const initiale = user?.nom?.slice(0, 1)?.toUpperCase() || '?'
  return (
    <div className="grid h-[calc(100dvh-6.5rem)] min-h-[520px] grid-rows-[auto_minmax(0,1fr)] overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-indigo-950/5 lg:grid-cols-[300px_minmax(0,1fr)] lg:grid-rows-1">
      <aside className="flex min-h-0 max-h-[230px] flex-col border-b border-slate-200 bg-slate-50/80 lg:max-h-none lg:border-b-0 lg:border-r">
        <div className="p-4">
          <button type="button" onClick={startNewConversation}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-700 p-3 text-sm font-semibold text-white shadow-md shadow-indigo-700/20 transition hover:bg-indigo-800">
            <Icone nom="plus" taille={17} />Nouvelle conversation
          </button>
          <label className="relative mt-3 block">
            <span className="sr-only">Rechercher une conversation</span>
            <Icone nom="recherche" taille={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Rechercher…"
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
          </label>
        </div>
        <div className="mx-4 mb-2 grid grid-cols-2 rounded-xl bg-slate-200/60 p-1 text-xs font-semibold">
          {[['toutes', 'Toutes'], ['favoris', 'Favoris']].map(([v, l]) => (
            <button key={v} onClick={() => setFiltre(v)} className={'flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition ' + (filtre === v ? 'bg-white text-indigo-800 shadow-sm' : 'text-slate-500 hover:text-slate-800')}>
              {v === 'favoris' && <Icone nom="etoile" taille={13} />}{l}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3" onClick={() => setMenuId(null)}>
          {[['Épinglées', epinglees], ['Récentes', autres]].map(([titreSection, elements]) => !!elements.length && (
            <div key={titreSection} className="mb-2">
              <p className="flex items-center gap-1.5 px-2 pb-1 pt-2 text-[11px] font-bold uppercase tracking-[.16em] text-slate-400">
                {titreSection === 'Épinglées' && <Icone nom="epingle" taille={12} />}{titreSection}
              </p>
              {elements.map((item) => (
                <div key={item.id} className={'group relative flex items-center rounded-xl transition ' + (item.id === conversationId ? 'bg-white shadow-sm ring-1 ring-indigo-100' : 'hover:bg-white')}>
                  {renommageId === item.id ? (
                    <form className="flex flex-1 items-center gap-1 p-1.5" onSubmit={(e) => { e.preventDefault(); validerRenommage(item.id) }}>
                      <input autoFocus value={nouveauTitre} maxLength={80} onChange={(e) => setNouveauTitre(e.target.value)}
                        onKeyDown={(e) => e.key === 'Escape' && setRenommageId(null)} onBlur={() => validerRenommage(item.id)}
                        className="min-w-0 flex-1 rounded-lg border border-indigo-300 bg-white px-2 py-1.5 text-sm outline-none ring-2 ring-indigo-100" />
                      <button className="rounded-lg p-1.5 text-indigo-700 hover:bg-indigo-50" aria-label="Valider le nouveau nom"><Icone nom="valider" taille={16} /></button>
                    </form>
                  ) : (
                    <button type="button" onClick={() => loadConversation(item.id)} className="flex min-w-0 flex-1 items-center gap-2.5 p-2.5 text-left text-sm text-slate-700">
                      <span className={'h-2 w-2 shrink-0 rounded-full ' + (item.id === conversationId ? 'bg-indigo-600' : 'bg-slate-300')} />
                      <span className="truncate">{item.titre}</span>
                      {item.favori && <Icone nom="etoile" taille={13} className="shrink-0 fill-amber-400 text-amber-500" />}
                    </button>
                  )}
                  {renommageId !== item.id && (
                    <button type="button" aria-label={`Actions pour ${item.titre}`} onClick={(e) => { e.stopPropagation(); setMenuId(menuId === item.id ? null : item.id) }}
                      className={'mr-1 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 ' + (menuId === item.id ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus:opacity-100')}>
                      <Icone nom="points" taille={18} />
                    </button>
                  )}
                  <AnimatePresence>
                    {menuId === item.id && (
                      <motion.div initial={{ opacity: 0, scale: 0.95, y: -4 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }}
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-1 top-10 z-20 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
                        {[
                          ['crayon', 'Renommer', () => { setRenommageId(item.id); setNouveauTitre(item.titre); setMenuId(null) }],
                          ['epingle', item.epinglee ? 'Désépingler' : 'Épingler', () => { modifierDiscussion(item.id, { epinglee: !item.epinglee }); setMenuId(null) }],
                          ['etoile', item.favori ? 'Retirer des favoris' : 'Ajouter aux favoris', () => { modifierDiscussion(item.id, { favori: !item.favori }); setMenuId(null) }],
                        ].map(([icone, libelle, action]) => (
                          <button key={libelle} onClick={action} className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"><Icone nom={icone} taille={16} className="text-slate-400" />{libelle}</button>
                        ))}
                        <div className="my-1 border-t border-slate-100" />
                        <button onClick={() => { setMenuId(null); deleteConversation(item.id) }} className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-rose-600 hover:bg-rose-50"><Icone nom="corbeille" taille={16} />Supprimer</button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ))}
            </div>
          ))}
          {!filteredHistory.length && <p className="px-3 py-6 text-center text-sm text-slate-400">{filtre === 'favoris' ? 'Aucune discussion en favori' : 'Aucune conversation pour l’instant'}</p>}
        </div>
        <div className="m-3 flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-500">
          <Icone nom="document" taille={16} className="text-indigo-500" />
          {status ? `${status.documents} guides de référence` : 'Chargement des guides…'}
        </div>
      </aside>

      <section className="flex min-h-0 min-w-0 flex-col bg-gradient-to-b from-white to-slate-50/60">
        <header className="flex shrink-0 items-center gap-3 border-b border-slate-100 bg-white/80 px-5 py-3.5 backdrop-blur sm:px-7">
          <Embleme taille={40} />
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold text-slate-900">Copilote ImmoAI</h2>
            <p className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" /></span>
              En ligne · {status?.configure ? 'IA connectée aux guides' : 'Réponses tirées des guides locaux'}
            </p>
          </div>
          <button onClick={ouvrirAPropos} className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-indigo-300 hover:text-indigo-700"><Icone nom="info" taille={15} />À propos</button>
        </header>

        <div ref={messageListRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8" aria-live="polite">
          {!messages.length ? (
            <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-center text-center">
              <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 16 }} className="mx-auto">
                <Embleme taille={68} />
              </motion.div>
              <h2 className="mt-5 font-serif text-3xl font-bold text-slate-900 sm:text-4xl">Bonjour {user?.nom}, comment puis-je aider ?</h2>
              <p className="mx-auto mt-3 max-w-xl text-slate-500">Décrivez votre projet d’achat : j’analyse votre budget avec les calculateurs de l’application, je chiffre les frais, je signale les points difficiles et je propose un plan. Je réponds aussi à vos questions sur les démarches et les documents.</p>
              <div className="mt-8 grid gap-3 text-left sm:grid-cols-2">
                {suggestions.map((suggestion, index) => (
                  <motion.button key={suggestion} type="button" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + index * 0.07 }}
                    onClick={() => setDraft(suggestion)}
                    className="group flex items-center gap-3 text-left rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-700 transition group-hover:bg-indigo-700 group-hover:text-white"><Icone nom={['document', 'budget', 'suivi', 'accueil'][index] || 'assistant'} taille={18} /></span>
                    <span className="text-sm leading-6 text-slate-700">{suggestion}</span>
                  </motion.button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6">
              {messages.map((message, index) => {
                const moi = message.role === 'user'
                return (
                  <motion.div key={`${conversationId || 'new'}-${index}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                    className={'flex items-end gap-3 ' + (moi ? 'flex-row-reverse' : '')}>
                    {moi
                      ? <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-amber-300 to-amber-500 text-sm font-bold text-indigo-950">{initiale}</span>
                      : <Embleme taille={36} anime={false} />}
                    <div className={'max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-7 shadow-sm ' + (moi ? 'rounded-br-md bg-gradient-to-br from-indigo-700 to-indigo-600 text-white' : 'rounded-bl-md border border-slate-200 bg-white text-slate-800')}>
                      {message.attente ? (
                        <span className="flex items-center gap-1.5 py-1" aria-label="Le copilote rédige sa réponse">
                          {[0, 1, 2].map((d) => <motion.span key={d} className="h-2 w-2 rounded-full bg-indigo-400" animate={{ y: [0, -5, 0] }} transition={{ duration: 0.8, repeat: Infinity, delay: d * 0.15 }} />)}
                        </span>
                      ) : <p className="whitespace-pre-wrap">{message.contenu}</p>}
                      {message.analyse && <AnalyseProjet analyse={message.analyse} />}
                      {!!message.sources?.length && (
                        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
                          {message.sources.map((src) => <span key={src} className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-800"><Icone nom="document" taille={12} />{src}</span>)}
                        </div>
                      )}
                    </div>
                  </motion.div>
                )
              })}
            </div>
          )}
        </div>

        {error && <p role="alert" className="mx-4 mb-2 shrink-0 rounded-xl border border-rose-100 bg-rose-50 p-3 text-sm text-rose-700 sm:mx-8">{error}</p>}

        <form onSubmit={sendMessage} className="shrink-0 border-t border-slate-100 bg-white px-4 py-4 sm:px-8">
          <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm transition focus-within:border-indigo-300 focus-within:shadow-md focus-within:ring-4 focus-within:ring-indigo-50">
            <label className="sr-only" htmlFor="assistant-message">Votre message</label>
            <textarea id="assistant-message" value={draft} onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); sendMessage() }
              }}
              rows={1} maxLength={2000} disabled={!status || busy} placeholder="Posez votre question immobilière…"
              className="max-h-36 min-h-11 flex-1 resize-none bg-transparent px-3 py-2.5 text-sm text-slate-800 outline-none placeholder:text-slate-400" />
            <button type="submit" disabled={!status || busy || !draft.trim()} aria-label={busy ? 'Réponse en cours' : 'Envoyer le message'}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-700 to-indigo-500 text-white shadow-md shadow-indigo-600/30 transition hover:scale-105 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:scale-100">
              <Icone nom="envoyer" taille={19} />
            </button>
          </div>
          <p className="mt-2 text-center text-[11px] text-slate-400">Entrée pour envoyer · Maj+Entrée pour aller à la ligne · Informations générales, à confirmer auprès d’un professionnel</p>
        </form>
      </section>
      <AnimatePresence>
        {aPropos && (
          <motion.div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/50 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAPropos(null)}>
            <motion.div role="dialog" aria-label="À propos du Copilote" onClick={(e) => e.stopPropagation()}
              initial={{ y: 24, scale: 0.97 }} animate={{ y: 0, scale: 1 }} exit={{ y: 24, scale: 0.97 }}
              className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white shadow-2xl">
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
                <div><h3 className="font-semibold text-slate-900">Mes limites</h3><ul className="mt-2 list-inside list-disc space-y-1 text-slate-600">{aPropos.limites.map((l) => <li key={l}>{l}</li>)}</ul></div>
                <p className="rounded-xl bg-slate-50 p-4 text-xs leading-5 text-slate-500"><b className="text-slate-700">Confidentialité.</b> {aPropos.confidentialite}</p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
