import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { appel } from '../api.js'

const suggestions = [
  'Quels documents vérifier avant un achat ?',
  'Comment comparer deux offres de crédit ?',
  'Comment calculer un rendement locatif prudent ?',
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

  return (
    <div className="grid h-[calc(100dvh-8.5rem)] min-h-[500px] grid-rows-[auto_minmax(0,1fr)] overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl lg:grid-cols-[285px_minmax(0,1fr)] lg:grid-rows-1">
      <aside className="min-h-0 max-h-[210px] overflow-y-auto border-b border-slate-200 bg-slate-50 p-4 lg:max-h-none lg:border-b-0 lg:border-r">
        <div className="flex items-center gap-3 px-2 py-2">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-600 text-xl text-white">✦</span>
          <div>
            <b className="font-serif text-lg text-slate-900">ImmoAI Maroc</b>
            <p className="text-xs text-slate-500">Copilote immobilier</p>
          </div>
        </div>

        <button
          type="button"
          onClick={startNewConversation}
          className="mt-4 w-full rounded-xl bg-indigo-600 p-3 text-left font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus-visible:outline-indigo-600"
        >
          + Nouvelle conversation
        </button>
        <label className="sr-only" htmlFor="assistant-search">Rechercher une conversation</label>
        <input
          id="assistant-search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Rechercher une conversation"
          className="mt-3 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
        />
        <p className="mb-2 mt-5 text-xs font-bold uppercase tracking-wider text-slate-500">Conversations récentes</p>
        <div className="max-h-[30vh] space-y-1 overflow-y-auto lg:max-h-[calc(100%-270px)]">
          {filteredHistory.map((item) => (
            <div key={item.id} className={`flex items-center rounded-xl ${item.id === conversationId ? 'bg-indigo-50' : 'hover:bg-white'}`}>
              <button
                type="button"
                onClick={() => loadConversation(item.id)}
                className="min-w-0 flex-1 truncate p-3 text-left text-sm text-slate-700"
              >
                {item.titre}
              </button>
              <button
                type="button"
                onClick={() => deleteConversation(item.id)}
                aria-label={`Supprimer ${item.titre}`}
                className="px-3 py-2 text-slate-400 hover:text-rose-700"
              >
                ×
              </button>
            </div>
          ))}
          {!filteredHistory.length && <p className="px-3 py-2 text-sm text-slate-400">Aucune conversation enregistrée</p>}
        </div>
        <p className="mt-4 rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-500">
          {status ? `${status.documents} ressources documentaires` : 'Chargement des ressources…'}
        </p>
      </aside>

      <section className="flex min-h-0 min-w-0 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-7">
          <div>
            <h1 className="font-semibold text-slate-900">Assistant immobilier</h1>
            <p className="mt-1 text-xs text-slate-500">
              Réponses documentées · {status?.configure ? 'IA connectée' : 'Guides locaux'}
            </p>
          </div>
          <span className="hidden rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 sm:inline-flex">
            Maroc · Immobilier
          </span>
        </header>

        <div ref={messageListRef} className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-7" aria-live="polite">
          {!messages.length ? (
            <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-center py-6 text-center">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-indigo-600 text-2xl text-white shadow-lg shadow-indigo-200">✦</span>
              <h2 className="mt-5 font-serif text-3xl font-bold text-slate-900 sm:text-4xl">Comment préparer votre projet ?</h2>
              <p className="mt-3 text-slate-500">Posez une question sur l’achat, la vente ou le financement immobilier au Maroc.</p>
              <div className="mt-7 grid gap-3 sm:grid-cols-3">
                {suggestions.map((suggestion, index) => (
                  <motion.button
                    key={suggestion}
                    type="button"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.06 }}
                    onClick={() => setDraft(suggestion)}
                    className="rounded-2xl border border-slate-200 bg-white p-4 text-left text-sm leading-6 text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
                  >
                    <span className="mb-2 block text-lg text-indigo-600">{['⌂', '↗', '◇'][index]}</span>
                    {suggestion}
                    <span className="mt-3 block text-xs font-semibold text-indigo-700">Utiliser cette question →</span>
                  </motion.button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-5 py-2">
              {messages.map((message, index) => (
                <motion.div
                  key={`${conversationId || 'new'}-${index}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-6 sm:max-w-[82%] ${message.role === 'user' ? 'rounded-br-md bg-indigo-600 text-white' : 'rounded-bl-md border border-slate-200 bg-slate-50 text-slate-800'}`}>
                    {message.attente ? (
                      <span className="inline-flex items-center gap-2 text-slate-500">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-indigo-500" /> Recherche dans les guides…
                      </span>
                    ) : (
                      <p className="whitespace-pre-wrap">{message.contenu}</p>
                    )}
                    {!!message.sources?.length && (
                      <div className="mt-3 border-t border-slate-200 pt-2 text-xs text-indigo-800">
                        Sources : {message.sources.join(' · ')}
                      </div>
                    )}
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>

        {error && <p role="alert" className="mx-4 mb-2 shrink-0 rounded-xl border border-rose-100 bg-rose-50 p-3 text-sm text-rose-700 sm:mx-7">{error}</p>}

        <form onSubmit={sendMessage} className="shrink-0 border-t border-slate-100 bg-white p-4 sm:px-7 sm:py-5">
          <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-2 transition focus-within:border-indigo-300 focus-within:ring-2 focus-within:ring-indigo-100">
            <label className="sr-only" htmlFor="assistant-message">Votre message</label>
            <textarea
              id="assistant-message"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  sendMessage()
                }
              }}
              rows={2}
              maxLength={2000}
              disabled={!status || busy}
              placeholder="Écrivez votre question…"
              className="max-h-36 min-h-12 flex-1 resize-y bg-transparent p-3 text-sm text-slate-800 outline-none placeholder:text-slate-400"
            />
            <button
              type="submit"
              disabled={!status || busy || !draft.trim()}
              aria-label={busy ? 'Réponse en cours' : 'Envoyer le message'}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-indigo-600 text-xl text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy ? '…' : '↑'}
            </button>
          </div>
          <p className="mt-2 text-center text-[11px] text-slate-400">Entrée pour envoyer · Maj+Entrée pour passer à la ligne</p>
        </form>
      </section>
    </div>
  )
}
