import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { appel } from '../api.js'
import { useAuth } from '../auth.jsx'
import Logo from './Logo.jsx'
import Icone from './Icone.jsx'
import { Aurore, BarreProgression, useInteractionsGlobales } from './Effets.jsx'
import Palette, { BoutonPalette, COMMANDES_ADMIN, usePalette } from './Palette.jsx'

// Espace d'administration : navigation, en-tete et alertes propres a la gestion de la plateforme.
// Les fonctionnalites de l'utilisateur (estimation, copilote, projets...) n'y figurent pas.
const GROUPES = [
  { titre: 'Pilotage', liens: [['/admin', 'Vue d’ensemble', 'accueil']] },
  { titre: 'Gestion', liens: [['/admin/utilisateurs', 'Utilisateurs', 'profil']] },
  { titre: 'Système', liens: [['/admin/surveillance', 'Surveillance', 'admin'], ['/admin/journal', 'Journal d’audit', 'document'], ['/admin/exports', 'Exports', 'telecharger']] },
]
const TITRES = { '/admin': 'Vue d’ensemble', '/admin/utilisateurs': 'Utilisateurs', '/admin/surveillance': 'Surveillance du système',
  '/admin/journal': 'Journal d’audit', '/admin/exports': 'Exports', '/admin/compte': 'Mon compte' }

function Lien({ to, titre, icone, onClick, badge }) {
  return (
    <NavLink to={to} end onClick={onClick}
      className={({ isActive }) => 'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ' +
        (isActive ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-white')}>
      {({ isActive }) => <>
        {isActive && <motion.span layoutId="indicateur-admin" className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-emerald-400" />}
        <Icone nom={icone} taille={19} className={isActive ? 'text-emerald-300' : 'text-slate-500 group-hover:text-slate-200'} />
        <span className="flex-1">{titre}</span>
        {badge > 0 && <span className="rounded-full bg-rose-500 px-1.5 text-[11px] font-bold text-white">{badge}</span>}
      </>}
    </NavLink>
  )
}

function Barre({ user, deconnecter, fermer, nbAlertes }) {
  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-slate-950 text-white">
      <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl" />
      <div className="relative flex items-center justify-between px-5 pb-3 pt-6">
        <Link to="/admin" onClick={fermer} aria-label="Console d’administration"><Logo clair taille={36} /></Link>
        {fermer && <button onClick={fermer} aria-label="Fermer le menu" className="rounded-lg p-2 text-slate-300 hover:bg-white/10 lg:hidden"><Icone nom="fermer" /></button>}
      </div>
      <div className="relative mx-5 mb-4 flex items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-3 py-2 text-xs font-semibold text-emerald-200">
        <Icone nom="admin" taille={15} />Console d’administration
      </div>
      <nav className="relative flex-1 space-y-5 overflow-y-auto px-3 py-1" aria-label="Navigation de l’administration">
        {GROUPES.map((g) => (
          <div key={g.titre}>
            <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-[.18em] text-slate-500">{g.titre}</p>
            <div className="space-y-0.5">{g.liens.map(([to, t, i]) => <Lien key={to} to={to} titre={t} icone={i} onClick={fermer}
              badge={to === '/admin/surveillance' ? nbAlertes : 0} />)}</div>
          </div>
        ))}
      </nav>
      <div className="relative m-3 rounded-2xl border border-white/10 bg-white/5 p-3">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-emerald-300 to-emerald-500 font-bold text-slate-950">{user.nom?.slice(0, 1)?.toUpperCase()}</span>
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{user.nom}</p><p className="truncate text-xs text-slate-400">Administrateur</p></div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Link to="/admin/compte" onClick={fermer} className="flex items-center justify-center gap-1.5 rounded-lg bg-white/10 py-2 text-xs font-medium text-slate-100 hover:bg-white/15"><Icone nom="profil" taille={15} />Compte</Link>
          <button onClick={deconnecter} className="flex items-center justify-center gap-1.5 rounded-lg bg-white/10 py-2 text-xs font-medium text-slate-100 hover:bg-rose-500/25 hover:text-rose-100"><Icone nom="sortie" taille={15} />Quitter</button>
        </div>
      </div>
    </div>
  )
}

// Alertes systeme : erreurs serveur recentes et tentatives de connexion suspectes
function alertesSysteme(moniteur, audit) {
  const a = []
  if (moniteur) {
    if (moniteur.api?.statut !== 'ok') a.push({ niveau: 'critique', texte: 'L’API est dégradée.', lien: '/admin/surveillance' })
    if (moniteur.base?.statut !== 'ok') a.push({ niveau: 'critique', texte: 'La base de données est inaccessible.', lien: '/admin/surveillance' })
    if (!moniteur.modele?.charge) a.push({ niveau: 'critique', texte: 'Le modèle de prédiction n’est pas chargé.', lien: '/admin/surveillance' })
    if (moniteur.erreurs_api?.length) a.push({ niveau: 'attention', texte: `${moniteur.erreurs_api.length} erreur(s) serveur récente(s).`, lien: '/admin/surveillance' })
  }
  for (const x of audit?.alertes || []) a.push({ niveau: 'attention', texte: `${x.refus} connexions refusées en 24 h depuis l’adresse ${x.ip}`, lien: '/admin/journal' })
  return a
}

function ClocheAdmin({ alertes }) {
  const [ouvert, setOuvert] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    const clic = (e) => { if (ref.current && !ref.current.contains(e.target)) setOuvert(false) }
    document.addEventListener('mousedown', clic)
    return () => document.removeEventListener('mousedown', clic)
  }, [])
  return <div ref={ref} className="relative">
    <button onClick={() => setOuvert((o) => !o)} aria-label="Alertes système" className="relative grid h-9 w-9 place-items-center rounded-full border border-slate-200 bg-white text-slate-600 hover:text-emerald-700">
      <Icone nom="cloche" taille={18} />
      {alertes.length > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[11px] font-bold text-white">{alertes.length}</span>}
    </button>
    <AnimatePresence>{ouvert && (
      <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
        className="absolute right-0 top-11 z-50 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
        <p className="px-1 pb-2 text-sm font-semibold text-slate-900">Alertes système</p>
        {alertes.length ? <ul className="space-y-1.5">{alertes.map((a, i) => (
          <li key={i}><Link to={a.lien} onClick={() => setOuvert(false)} className={'block rounded-xl p-2.5 text-sm ' + (a.niveau === 'critique' ? 'bg-rose-50 text-rose-800 hover:bg-rose-100' : 'bg-amber-50 text-amber-900 hover:bg-amber-100')}>{a.texte}</Link></li>
        ))}</ul> : <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">Aucune alerte : tout fonctionne normalement.</p>}
      </motion.div>
    )}</AnimatePresence>
  </div>
}

export default function LayoutAdmin() {
  const { user, deconnecter } = useAuth()
  const lieu = useLocation()
  const [menu, setMenu] = useState(false)
  const [moniteur, setMoniteur] = useState(null)
  const [audit, setAudit] = useState(null)
  const [injoignable, setInjoignable] = useState(false)
  useEffect(() => setMenu(false), [lieu.pathname])
  useInteractionsGlobales()
  const [palette, setPalette] = usePalette()

  const sonder = useCallback(async () => {
    try {
      const [m, a] = await Promise.all([appel('/admin/monitor'), appel('/admin/audit?limite=1')])
      setMoniteur(m); setAudit(a); setInjoignable(false)
    } catch { setInjoignable(true) }
  }, [])
  useEffect(() => {
    sonder()
    const t = setInterval(sonder, 30000)
    return () => clearInterval(t)
  }, [sonder])

  const alertes = injoignable ? [{ niveau: 'critique', texte: 'L’API ne répond pas.', lien: '/admin/surveillance' }] : alertesSysteme(moniteur, audit)
  const critique = alertes.some((a) => a.niveau === 'critique')

  return (
    <div className="min-h-screen text-slate-800 lg:pl-[264px]">
      <Aurore teintes={['bg-emerald-300/20', 'bg-sky-300/15', 'bg-indigo-300/15']} />
      <BarreProgression couleur="from-emerald-500 via-teal-400 to-sky-400" />
      <Palette ouverte={palette} fermer={() => setPalette(false)} commandes={COMMANDES_ADMIN} accent="emerald" />
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[264px] lg:block"><Barre user={user} deconnecter={deconnecter} nbAlertes={alertes.length} /></aside>
      <AnimatePresence>
        {menu && <>
          <motion.div className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMenu(false)} />
          <motion.aside className="fixed inset-y-0 left-0 z-50 w-[280px] shadow-2xl lg:hidden" initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }} transition={{ type: 'spring', stiffness: 320, damping: 34 }}>
            <Barre user={user} deconnecter={deconnecter} fermer={() => setMenu(false)} nbAlertes={alertes.length} />
          </motion.aside>
        </>}
      </AnimatePresence>

      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/85 backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-[1280px] items-center gap-3 px-4 sm:px-8">
            <button onClick={() => setMenu(true)} aria-label="Ouvrir le menu" className="rounded-xl border border-slate-200 p-2 text-slate-600 lg:hidden"><Icone nom="menu" /></button>
            <div className="min-w-0 flex-1">
              <p className="hidden text-[11px] font-semibold uppercase tracking-[.2em] text-emerald-600 sm:block">Administration</p>
              <h1 className="truncate text-base font-semibold text-slate-900">{TITRES[lieu.pathname] || 'Administration'}</h1>
            </div>
            <BoutonPalette ouvrir={() => setPalette(true)} accent="emerald" />
            <Link to="/admin/surveillance" className={'hidden items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold sm:inline-flex ' +
              (critique ? 'bg-rose-50 text-rose-700' : moniteur ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500')}>
              <span className="relative flex h-2 w-2">
                {!critique && moniteur && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />}
                <span className={'relative inline-flex h-2 w-2 rounded-full ' + (critique ? 'bg-rose-500' : moniteur ? 'bg-emerald-500' : 'bg-slate-400')} />
              </span>
              {critique ? 'Incident en cours' : moniteur ? `Système opérationnel · API ${moniteur.api.version}` : 'Vérification…'}
            </Link>
            <ClocheAdmin alertes={alertes} />
            <Link to="/admin/compte" aria-label="Mon compte" className="grid h-9 w-9 place-items-center rounded-full bg-emerald-50 text-sm font-bold text-emerald-700 ring-2 ring-white hover:bg-emerald-100">{user.nom?.slice(0, 1)?.toUpperCase()}</Link>
          </div>
        </header>
        <motion.main key={lieu.pathname} initial={{ opacity: 0, y: 14, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }} transition={{ duration: 0.4, ease: [0.2, 0.75, 0.25, 1] }}
          className="mx-auto w-full max-w-[1280px] flex-1 space-y-6 px-4 pb-14 pt-7 sm:px-8">
          <Outlet />
        </motion.main>
        <footer className="border-t border-slate-200 bg-white/60">
          <div className="mx-auto flex max-w-[1280px] justify-between px-4 py-4 text-xs text-slate-500 sm:px-8">
            <span>ImmoAI Maroc — console d’administration</span><span>Accès réservé aux administrateurs</span>
          </div>
        </footer>
      </div>
    </div>
  )
}
