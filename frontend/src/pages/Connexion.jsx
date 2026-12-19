import { useState } from 'react'
import { motion } from 'framer-motion'
import { Navigate } from 'react-router-dom'
import { useTransform } from 'framer-motion'
import { Inclinaison, useParallaxe } from '../composants/Effets.jsx'
import { useAuth } from '../auth.jsx'
import Logo from '../composants/Logo.jsx'
import Skyline from '../composants/Skyline.jsx'

const valid = (s) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)
const atouts = [
  ['◎', 'Repère de prix en dirhams', 'avec fourchette et fiabilité'],
  ['✦', 'Explication claire', 'les facteurs qui font le prix'],
  ['◈', 'Simulateurs', 'budget, crédit, rentabilité'],
]
const apparition = { cache: { opacity: 0, y: 18 }, visible: (i) => ({ opacity: 1, y: 0, transition: { delay: 0.15 + i * 0.12, duration: 0.6, ease: [0.2, 0.75, 0.25, 1] } }) }

export default function Connexion() {
  const { user, connecter, inscrire } = useAuth()
  const [mode, setMode] = useState(false)
  const [email, setEmail] = useState('')
  const [nom, setNom] = useState('')
  const [pwd, setPwd] = useState('')
  const [voir, setVoir] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const px = useParallaxe(30)
  const fx = useTransform(px.x, (v) => -v), fy = useTransform(px.y, (v) => -v)
  const force = [pwd.length >= 8, /[A-Z]/.test(pwd) && /[a-z]/.test(pwd), /\d/.test(pwd), /[^A-Za-z0-9]/.test(pwd), pwd.length >= 12].filter(Boolean).length
  if (user) return <Navigate to="/" replace />

  async function submit(e) {
    e.preventDefault(); setErr('')
    if (!valid(email)) return setErr('Adresse e-mail invalide.')
    if (mode && nom.trim().length < 2) return setErr('Indiquez votre nom complet.')
    if (pwd.length < (mode ? 8 : 1)) return setErr(mode ? 'Le mot de passe doit contenir au moins 8 caractères.' : 'Saisissez votre mot de passe.')
    setBusy(true)
    try { if (mode) await inscrire(email.trim(), nom.trim(), pwd); else await connecter(email.trim(), pwd) }
    catch (x) { setErr(x.message); setBusy(false) }
  }

  const champ = 'mt-2 w-full rounded-xl border border-white/15 bg-white/10 p-3.5 text-white placeholder:text-indigo-200/60 outline-none transition focus:border-amber-300/70 focus:bg-white/15'
  return (
    <main {...px.handlers} className="relative min-h-screen overflow-hidden bg-[#0b1033] text-white">
      <motion.div className="absolute -inset-8" style={{ x: fx, y: fy }} initial={{ scale: 1.08 }} animate={{ scale: 1 }} transition={{ duration: 2.4, ease: 'easeOut' }}>
        <Skyline className="h-full w-full" />
      </motion.div>
      <div className="absolute inset-0 bg-gradient-to-r from-[#0b1033]/85 via-[#0b1033]/35 to-[#0b1033]/15" />

      <div className="relative mx-auto grid min-h-screen max-w-7xl items-center gap-10 px-6 py-10 lg:grid-cols-[1.1fr_.9fr] lg:px-10">
        <section>
          <motion.div variants={apparition} initial="cache" animate="visible" custom={0}><Logo clair taille={48} /></motion.div>
          <motion.p variants={apparition} initial="cache" animate="visible" custom={1} className="mt-12 text-xs font-bold uppercase tracking-[.3em] text-amber-300">Estimation immobilière intelligente</motion.p>
          <motion.h1 variants={apparition} initial="cache" animate="visible" custom={2} className="mt-4 max-w-xl font-serif text-4xl font-bold leading-tight sm:text-6xl">
            Votre projet immobilier, <span className="texte-or">mieux éclairé.</span>
          </motion.h1>
          <motion.p variants={apparition} initial="cache" animate="visible" custom={3} className="mt-5 max-w-lg text-lg leading-8 text-indigo-100">
            Estimez un bien dans dix villes du Maroc, comprenez ce qui fait son prix et préparez votre financement.
          </motion.p>
          <div className="mt-9 grid max-w-xl gap-3 sm:grid-cols-3">
            {atouts.map(([icone, titre, texte], i) => (
              <motion.div key={titre} variants={apparition} initial="cache" animate="visible" custom={4 + i} whileHover={{ y: -4 }} className="verre rounded-2xl p-4">
                <span className="text-xl text-amber-300">{icone}</span>
                <p className="mt-2 text-sm font-semibold">{titre}</p>
                <p className="mt-0.5 text-xs text-indigo-200">{texte}</p>
              </motion.div>
            ))}
          </div>
        </section>

        <Inclinaison force={3} className="w-full max-w-lg justify-self-center lg:justify-self-end">
        <motion.section initial={{ opacity: 0, y: 30, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: 0.35, duration: 0.7, ease: [0.2, 0.75, 0.25, 1] }}
          className="verre w-full max-w-lg justify-self-center rounded-[28px] p-7 shadow-2xl shadow-black/40 sm:p-10 lg:justify-self-end">
          <p className="text-xs font-bold uppercase tracking-[.25em] text-amber-300">Bienvenue</p>
          <h2 className="mt-3 font-serif text-3xl font-bold">{mode ? 'Créez votre espace' : 'Content de vous revoir'}</h2>
          <p className="mt-2 text-indigo-100">{mode ? 'Retrouvez facilement vos projets.' : 'Connectez-vous pour retrouver vos estimations.'}</p>
          <div className="relative mt-6 grid grid-cols-2 rounded-xl bg-black/25 p-1">
            <motion.span className="absolute inset-y-1 w-[calc(50%-4px)] rounded-lg bg-white/90 shadow" initial={false} animate={{ left: mode ? '50%' : '4px' }} transition={{ type: 'spring', stiffness: 400, damping: 32 }} />
            {[false, true].map((v) => (
              <button key={String(v)} type="button" onClick={() => { setMode(v); setErr('') }}
                className={'relative z-10 rounded-lg py-2.5 text-sm transition ' + (mode === v ? 'font-semibold text-indigo-950' : 'text-indigo-100 hover:text-white')}>
                {v ? 'Créer un compte' : 'Connexion'}
              </button>
            ))}
          </div>
          <form onSubmit={submit} className="mt-6 space-y-4">
            {mode && <motion.label initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="block text-sm font-medium">Nom complet<input value={nom} onChange={(e) => setNom(e.target.value)} autoComplete="name" className={champ} /></motion.label>}
            <label className="block text-sm font-medium">Adresse e-mail<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="vous@exemple.ma" className={champ} /></label>
            <label className="block text-sm font-medium">Mot de passe
              <span className="mt-2 flex rounded-xl border border-white/15 bg-white/10 transition focus-within:border-amber-300/70">
                <input type={voir ? 'text' : 'password'} value={pwd} onChange={(e) => setPwd(e.target.value)} autoComplete={mode ? 'new-password' : 'current-password'} className="min-w-0 flex-1 bg-transparent p-3.5 text-white outline-none" />
                <button type="button" onClick={() => setVoir(!voir)} className="px-3 text-xs text-amber-200">{voir ? 'Masquer' : 'Voir'}</button>
              </span>
            </label>
            {mode && pwd && <div aria-live="polite">
              <div className="flex gap-1.5">{[0, 1, 2, 3, 4].map((i) => <motion.span key={i} initial={false} animate={{ opacity: i < force ? 1 : 0.25 }}
                className={'h-1.5 flex-1 rounded-full ' + (force <= 2 ? 'bg-rose-400' : force <= 3 ? 'bg-amber-400' : 'bg-emerald-400')} />)}</div>
              <p className="mt-1.5 text-xs text-indigo-200">Sécurité du mot de passe : <b className="text-white">{['très faible', 'très faible', 'faible', 'moyenne', 'bonne', 'excellente'][force]}</b>{force < 4 && ' · ajoutez majuscules, chiffres et symboles'}</p>
            </div>}
            {err && <motion.p initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: [0, -6, 6, -3, 0] }} role="alert" className="rounded-xl bg-rose-500/20 p-3 text-sm text-rose-100">{err}</motion.p>}
            <motion.button whileHover={{ scale: busy ? 1 : 1.015 }} whileTap={{ scale: 0.98 }} disabled={busy}
              className="brillance w-full rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 py-3.5 font-semibold text-indigo-950 shadow-lg shadow-amber-500/25 disabled:opacity-60">
              {busy ? 'Chargement…' : mode ? 'Créer mon compte' : 'Se connecter'}
            </motion.button>
          </form>
          <p className="mt-6 text-center text-xs leading-5 text-indigo-200">Estimations indicatives fondées sur des données simulées, à confirmer auprès d’un professionnel.</p>
        </motion.section>
        </Inclinaison>
      </div>
    </main>
  )
}
