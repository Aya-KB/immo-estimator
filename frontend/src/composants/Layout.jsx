import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import Logo from './Logo.jsx'
import Skyline from './Skyline.jsx'
import Icone from './Icone.jsx'
import CopiloteFlottant from './CopiloteFlottant.jsx'
import Cloche from './Cloche.jsx'
import { Aurore, BarreProgression, useInteractionsGlobales } from './Effets.jsx'
import Palette, { BoutonPalette, COMMANDES_UTILISATEUR, usePalette } from './Palette.jsx'

// Navigation regroupee par intention de l'utilisateur
const GROUPES = [
  { titre: null, liens: [['/', 'Tableau de bord', 'accueil']] },
  { titre: 'Mon projet d’achat', liens: [['/capacite', 'Capacité d’achat', 'budget'], ['/projets', 'Projets et planning', 'suivi'], ['/documents', 'Analyse de documents', 'document']] },
  { titre: 'Estimer', liens: [['/estimer', 'Estimer un bien', 'estimer'], ['/budget', 'Que puis-je viser ?', 'marche'], ['/simulateurs', 'Simulateurs', 'simulateurs']] },
  { titre: 'Marché', liens: [['/marche', 'Repères par ville', 'marche']] },
  { titre: 'Mon espace', liens: [['/suivi', 'Suivi des estimations', 'suivi'], ['/bibliotheque', 'Bibliothèque', 'bibliotheque']] },
]
const TITRES = Object.fromEntries([...GROUPES.flatMap((g) => g.liens.map(([to, t]) => [to, t])),
  ['/assistant', 'Copilote IA'], ['/profil', 'Mon profil']])

function Lien({ to, titre, icone, onClick }) {
  return (
    <NavLink to={to} end={to === '/'} onClick={onClick}
      className={({ isActive }) => 'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ' +
        (isActive ? 'bg-white/10 text-white' : 'text-indigo-200/80 hover:bg-white/5 hover:text-white')}>
      {({ isActive }) => <>
        {isActive && <motion.span layoutId="indicateur-nav" className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-amber-400" />}
        <Icone nom={icone} taille={19} className={isActive ? 'text-amber-300' : 'text-indigo-300/70 group-hover:text-indigo-100'} />
        {titre}
      </>}
    </NavLink>
  )
}

function Barre({ user, deconnecter, fermer }) {
  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-[#0b1033] text-white">
      <Skyline className="pointer-events-none absolute bottom-0 left-0 h-56 w-full opacity-35" etoiles={false} />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#0b1033] via-[#0b1033]/40 to-[#0b1033]" />
      <div className="relative flex items-center justify-between px-5 pb-4 pt-6">
        <Link to="/" onClick={fermer} aria-label="ImmoAI Maroc, accueil"><Logo clair taille={38} /></Link>
        {fermer && <button onClick={fermer} aria-label="Fermer le menu" className="rounded-lg p-2 text-indigo-200 hover:bg-white/10 lg:hidden"><Icone nom="fermer" /></button>}
      </div>
      <nav className="relative flex-1 space-y-4 overflow-y-auto px-3 py-2" aria-label="Navigation principale">
        <NavLink to="/assistant" onClick={fermer}
          className={({ isActive }) => 'brillance flex items-center gap-3 rounded-xl border px-3 py-3 text-sm font-semibold transition ' +
            (isActive ? 'border-amber-300/60 bg-amber-400/15 text-amber-200' : 'border-white/10 bg-gradient-to-r from-indigo-500/25 to-amber-400/10 text-white hover:border-amber-300/40')}>
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-amber-300 to-amber-500 text-indigo-950"><Icone nom="assistant" taille={17} /></span>
          <span>Copilote IA<span className="block text-[11px] font-normal text-indigo-200">Questions immobilières</span></span>
        </NavLink>
        {GROUPES.map((g) => (
          <div key={g.titre || 'racine'}>
            {g.titre && <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-[.18em] text-indigo-300/60">{g.titre}</p>}
            <div className="space-y-0.5">{g.liens.map(([to, t, i]) => <Lien key={to} to={to} titre={t} icone={i} onClick={fermer} />)}</div>
          </div>
        ))}

      </nav>
      <div className="relative m-3 rounded-2xl border border-white/10 bg-white/5 p-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-amber-300 to-amber-500 font-bold text-indigo-950">{user.nom?.slice(0, 1)?.toUpperCase()}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{user.nom}</p>
            <p className="truncate text-xs text-indigo-300">{user.role === 'admin' ? 'Administrateur' : 'Compte personnel'}</p>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Link to="/profil" onClick={fermer} className="flex items-center justify-center gap-1.5 rounded-lg bg-white/10 py-2 text-xs font-medium text-indigo-100 hover:bg-white/15"><Icone nom="profil" taille={15} />Profil</Link>
          <button onClick={deconnecter} className="flex items-center justify-center gap-1.5 rounded-lg bg-white/10 py-2 text-xs font-medium text-indigo-100 hover:bg-rose-500/25 hover:text-rose-100"><Icone nom="sortie" taille={15} />Quitter</button>
        </div>
      </div>
    </div>
  )
}

export default function Layout() {
  const { user, deconnecter } = useAuth()
  const lieu = useLocation()
  const [menu, setMenu] = useState(false)
  useEffect(() => setMenu(false), [lieu.pathname])
  useInteractionsGlobales()
  const [palette, setPalette] = usePalette()
  const assistant = lieu.pathname === '/assistant'
  const titre = TITRES[lieu.pathname] || 'ImmoAI Maroc'

  return (
    <div className="min-h-screen text-slate-800 lg:pl-[272px]">
      <Aurore />
      <BarreProgression />
      <Palette ouverte={palette} fermer={() => setPalette(false)} commandes={COMMANDES_UTILISATEUR} />
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[272px] lg:block"><Barre user={user} deconnecter={deconnecter} /></aside>
      <AnimatePresence>
        {menu && <>
          <motion.div className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMenu(false)} />
          <motion.aside className="fixed inset-y-0 left-0 z-50 w-[285px] shadow-2xl lg:hidden" initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }} transition={{ type: 'spring', stiffness: 320, damping: 34 }}>
            <Barre user={user} deconnecter={deconnecter} fermer={() => setMenu(false)} />
          </motion.aside>
        </>}
      </AnimatePresence>

      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-[1240px] items-center gap-3 px-4 sm:px-8">
            <button onClick={() => setMenu(true)} aria-label="Ouvrir le menu" className="rounded-xl border border-slate-200 p-2 text-slate-600 lg:hidden"><Icone nom="menu" /></button>
            <div className="min-w-0 flex-1">
              <p className="hidden text-[11px] font-semibold uppercase tracking-[.2em] text-slate-400 sm:block">ImmoAI Maroc</p>
              <h1 className="truncate text-base font-semibold text-slate-900">{titre}</h1>
            </div>
            <BoutonPalette ouvrir={() => setPalette(true)} />
            {lieu.pathname !== '/estimer' && (
              <Link to="/estimer" className="hidden items-center gap-2 rounded-xl bg-indigo-700 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-indigo-700/30 transition hover:bg-indigo-800 sm:inline-flex">
                <Icone nom="plus" taille={16} />Nouvelle estimation
              </Link>
            )}
            <Cloche />
            <Link to="/profil" aria-label="Mon profil" className="grid h-9 w-9 place-items-center rounded-full bg-indigo-50 text-sm font-bold text-indigo-700 ring-2 ring-white hover:bg-indigo-100">{user.nom?.slice(0, 1)?.toUpperCase()}</Link>
          </div>
        </header>

        <motion.main key={lieu.pathname} initial={{ opacity: 0, y: 14, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }} transition={{ duration: 0.4, ease: [0.2, 0.75, 0.25, 1] }}
          className={'mx-auto w-full flex-1 ' + (assistant ? 'max-w-[1400px] px-3 py-4 sm:px-6' : 'max-w-[1240px] px-4 pt-7 pb-14 sm:px-8 sm:pt-8')}>
          <Outlet />
        </motion.main>

        {!assistant && (
          <footer className="border-t border-slate-200/70 bg-white/60">
            <div className="mx-auto flex max-w-[1240px] flex-col gap-1 px-4 pt-5 pb-12 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-8">
              <span>© 2026 ImmoAI Maroc — projet MLOps</span>
              <span>Estimation immobilière intelligente</span>
            </div>
          </footer>
        )}
      </div>
      {!assistant && <CopiloteFlottant />}
    </div>
  )
}
