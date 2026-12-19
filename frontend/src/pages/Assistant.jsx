import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { appel } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Embleme } from '../composants/Logo.jsx'
import Icone from '../composants/Icone.jsx'

const suggestions = [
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
        { role: 'assistant', contenu: result.reponse, sources: lireSources(result.sources) },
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
    item.titre?.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
  )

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
        <p className="px-5 pb-2 text-[11px] font-bold uppercase tracking-[.16em] text-slate-400">Historique</p>
        <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-3 pb-3">
          {filteredHistory.map((item) => (
            <div key={item.id} className={'group flex items-center rounded-xl transition ' + (item.id === conversationId ? 'bg-white shadow-sm ring-1 ring-indigo-100' : 'hover:bg-white')}>
              <button type="button" onClick={() => loadConversation(item.id)} className="flex min-w-0 flex-1 items-center gap-2.5 p-2.5 text-left text-sm text-slate-700">
                <span className={'h-2 w-2 shrink-0 rounded-full ' + (item.id === conversationId ? 'bg-indigo-600' : 'bg-slate-300')} />
                <span className="truncate">{item.titre}</span>
              </button>
              <button type="button" onClick={() => deleteConversation(item.id)} aria-label={`Supprimer ${item.titre}`}
                className="mr-1 rounded-lg p-1.5 text-slate-300 opacity-0 transition hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100 focus:opacity-100">
                <Icone nom="corbeille" taille={15} />
              </button>
            </div>
          ))}
          {!filteredHistory.length && <p className="px-3 py-6 text-center text-sm text-slate-400">Aucune conversation pour l’instant</p>}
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
          <span className="hidden rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 sm:inline-flex">Immobilier · Maroc</span>
        </header>

        <div ref={messageListRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8" aria-live="polite">
          {!messages.length ? (
            <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-center text-center">
              <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 16 }} className="mx-auto">
                <Embleme taille={68} />
              </motion.div>
              <h2 className="mt-5 font-serif text-3xl font-bold text-slate-900 sm:text-4xl">Bonjour {user?.nom}, comment puis-je aider ?</h2>
              <p className="mx-auto mt-3 max-w-xl text-slate-500">Achat, crédit, location, documents : posez votre question, je réponds à partir de guides immobiliers vérifiés et je cite mes sources.</p>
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
    </div>
  )
}
