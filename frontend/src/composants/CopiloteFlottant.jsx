import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { appel } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Embleme } from './Logo.jsx'
import AnalyseProjet from './AnalyseProjet.jsx'
import Markdown from './Markdown.jsx'
import Icone from './Icone.jsx'

// Copilote accessible depuis toutes les pages : bulle flottante + panneau de discussion.
// La conversation en cours est conservee pendant la session (sessionStorage).
const CLE = 'immo_copilote_conversation'
const SUGGESTIONS = ['J’ai 900 000 DH, je veux un appartement à Rabat pour ma famille', 'Bonjour, que peux-tu faire ?', 'Quels documents vérifier avant un achat ?', 'Comment calculer un rendement locatif prudent ?']

function lireSources(v) {
  let s = v
  if (typeof v === 'string' && v) { try { s = JSON.parse(v) } catch { return [] } }
  return Array.isArray(s) ? s.map((x) => (typeof x === 'string' ? x : x?.document)).filter(Boolean) : []
}

export default function CopiloteFlottant() {
  const { user } = useAuth()
  const [ouvert, setOuvert] = useState(false)
  const [conversationId, setConversationId] = useState(() => Number(sessionStorage.getItem(CLE)) || null)
  const [messages, setMessages] = useState([])
  const [brouillon, setBrouillon] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState('')
  const liste = useRef(null)
  const [aEnvoyer, setAEnvoyer] = useState(null)
  const champ = useRef(null)

  useEffect(() => {
    if (!ouvert) return
    champ.current?.focus()
    if (conversationId && !messages.length) {
      appel(`/v1/assistant/conversations/${conversationId}`)
        .then((rows) => setMessages(rows.map((m) => ({ ...m, sources: lireSources(m.sources) }))))
        .catch(() => { sessionStorage.removeItem(CLE); setConversationId(null) })
    }
  }, [ouvert]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const ouvrir = (e) => { setOuvert(true); if (e.detail?.question) setAEnvoyer(e.detail.question) }
    window.addEventListener('immo:copilote', ouvrir)
    return () => window.removeEventListener('immo:copilote', ouvrir)
  }, [])
  useEffect(() => { if (aEnvoyer && ouvert) { envoyer(aEnvoyer); setAEnvoyer(null) } }, [aEnvoyer, ouvert]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { liste.current?.scrollTo({ top: liste.current.scrollHeight, behavior: 'smooth' }) }, [messages])

  async function envoyer(texte) {
    const question = (texte ?? brouillon).trim()
    if (!question || occupe) return
    setBrouillon(''); setOccupe(true); setErreur('')
    setMessages((m) => [...m, { role: 'user', contenu: question }, { role: 'assistant', attente: true }])
    try {
      const r = await appel('/v1/assistant/chat', { methode: 'POST', corps: { message: question, conversation_id: conversationId } })
      setConversationId(r.conversation_id); sessionStorage.setItem(CLE, String(r.conversation_id))
      setMessages((m) => [...m.slice(0, -1), { role: 'assistant', contenu: r.reponse, sources: lireSources(r.sources), analyse: r.analyse, suggestions: r.suggestions }])
    } catch (e) {
      setMessages((m) => m.slice(0, -2)); setBrouillon(question); setErreur(e.message)
    } finally { setOccupe(false) }
  }

  function nouvelle() { sessionStorage.removeItem(CLE); setConversationId(null); setMessages([]); setErreur('') }
  const initiale = user?.nom?.slice(0, 1)?.toUpperCase() || '?'

  return <>
    <AnimatePresence>
      {ouvert && (
        <div key="panneau" className="pointer-events-none fixed bottom-24 right-4 z-50 flex justify-end sm:right-6">
        <motion.section role="dialog" aria-label="Copilote ImmoAI"
          initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 24, scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 320, damping: 30 }}
          className="pointer-events-auto flex h-[min(620px,calc(100dvh-8rem))] w-[min(460px,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl shadow-indigo-950/25">
          <header className="flex items-center gap-3 bg-gradient-to-r from-[#0b1033] to-indigo-800 px-4 py-3.5 text-white">
            <Embleme taille={38} />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Copilote ImmoAI</p>
              <p className="flex items-center gap-1.5 text-xs text-indigo-200"><span className="h-2 w-2 rounded-full bg-emerald-400" />En ligne · assistant immobilier</p>
            </div>
            <button onClick={nouvelle} title="Nouvelle conversation" className="rounded-lg p-2 text-indigo-100 hover:bg-white/10"><Icone nom="plus" taille={18} /></button>
            <Link to="/assistant" onClick={() => setOuvert(false)} title="Ouvrir en plein écran" className="rounded-lg p-2 text-indigo-100 hover:bg-white/10"><Icone nom="envoyer" taille={18} className="-rotate-45" /></Link>
            <button onClick={() => setOuvert(false)} aria-label="Fermer le copilote" className="rounded-lg p-2 text-indigo-100 hover:bg-white/10"><Icone nom="fermer" taille={18} /></button>
          </header>

          <div ref={liste} className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-slate-50/70 px-4 py-4" aria-live="polite">
            {!messages.length && (
              <div className="pt-4 text-center">
                <p className="font-serif text-xl font-bold text-slate-900">Bonjour {user?.nom} 👋</p>
                <p className="mx-auto mt-1.5 max-w-xs text-sm text-slate-500">Décrivez votre projet d’achat : j’analyse votre budget avec les calculateurs, je signale les points difficiles et je propose un plan.</p>
                <div className="mt-5 space-y-2">
                  {SUGGESTIONS.map((s, i) => (
                    <motion.button key={s} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.06 }}
                      onClick={() => envoyer(s)} className="block w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left text-sm text-slate-700 shadow-sm transition hover:border-indigo-300 hover:text-indigo-800">{s}</motion.button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m, i) => {
              const moi = m.role === 'user'
              return (
                <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={'flex items-end gap-2 ' + (moi ? 'flex-row-reverse' : '')}>
                  {moi ? <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-amber-300 to-amber-500 text-xs font-bold text-indigo-950">{initiale}</span> : <Embleme taille={28} anime={false} />}
                  <div className={'max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm leading-6 ' + (moi ? 'rounded-br-md bg-indigo-700 text-white' : 'rounded-bl-md border border-slate-200 bg-white text-slate-800 shadow-sm')}>
                    {m.attente
                      ? <span className="flex gap-1 py-1.5">{[0, 1, 2].map((d) => <motion.span key={d} className="h-1.5 w-1.5 rounded-full bg-indigo-400" animate={{ y: [0, -4, 0] }} transition={{ duration: 0.8, repeat: Infinity, delay: d * 0.15 }} />)}</span>
                      : <Markdown texte={m.contenu} />}
                    {m.analyse && <AnalyseProjet analyse={m.analyse} compact />}
                    {!!m.sources?.length && <div className="mt-2 flex flex-wrap gap-1">{m.sources.map((s) => <span key={s} className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-800">{s}</span>)}</div>}
                    {i === messages.length - 1 && !occupe && !!m.suggestions?.length && <div className="mt-3 space-y-1 border-t border-slate-100 pt-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Pour aller plus loin</p>
                      {m.suggestions.map((q) => <button key={q} onClick={() => envoyer(q)} className="block w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-left text-xs text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-800">{q}</button>)}
                    </div>}
                  </div>
                </motion.div>
              )
            })}
          </div>

          {erreur && <p role="alert" className="mx-3 mb-1 rounded-lg bg-rose-50 p-2 text-xs text-rose-700">{erreur}</p>}
          <form onSubmit={(e) => { e.preventDefault(); envoyer() }} className="flex items-end gap-2 border-t border-slate-100 bg-white p-3">
            <textarea ref={champ} value={brouillon} rows={1} maxLength={2000} disabled={occupe} placeholder="Écrivez votre message…"
              onChange={(e) => setBrouillon(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); envoyer() } }}
              className="max-h-28 min-h-10 flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100" />
            <button disabled={occupe || !brouillon.trim()} aria-label="Envoyer" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-700 text-white transition hover:bg-indigo-800 disabled:opacity-35"><Icone nom="envoyer" taille={18} /></button>
          </form>
        </motion.section>
        </div>
      )}
    </AnimatePresence>

    <div className="pointer-events-none fixed bottom-5 right-4 z-50 sm:right-6">
    <motion.button onClick={() => setOuvert((o) => !o)} aria-expanded={ouvert} aria-label={ouvert ? 'Fermer le copilote' : 'Ouvrir le copilote'}
      whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}
      className="copilote-fab pointer-events-auto flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0b1033] to-indigo-700 py-1.5 pl-1.5 pr-4 text-sm font-semibold text-white shadow-xl shadow-indigo-900/30 ring-2 ring-white">
      <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-amber-300 to-amber-500 text-indigo-950">
        <Icone nom={ouvert ? 'fermer' : 'assistant'} taille={16} />
      </span>
      {ouvert ? 'Fermer' : 'Copilote IA'}
    </motion.button>
    </div>
  </>
}
