import { motion } from 'framer-motion'
import { Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import Fond from './Fond.jsx'

export default function Layout() {
  const { user, deconnecter } = useAuth()
  const lieu = useLocation()
  return (
    <>
      <Fond />
      <header className="sticky top-0 z-10 border-b border-white/10 bg-nuit/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-or text-lg font-black text-nuit">
              I
            </span>
            <span className="text-lg font-semibold">
              Immo<span className="text-or">Estimator</span>
            </span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-sable/70 sm:inline">{user.nom}</span>
            {user.role === 'admin' && (
              <span className="rounded-full bg-or/15 px-2.5 py-0.5 text-xs font-semibold text-or">
                admin
              </span>
            )}
            <button
              onClick={deconnecter}
              className="rounded-lg border border-white/15 px-3 py-1.5 transition hover:border-or/60 hover:text-or"
            >
              Déconnexion
            </button>
          </div>
        </div>
      </header>
      <motion.main
        key={lieu.pathname}
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="mx-auto max-w-6xl px-5 py-8"
      >
        <Outlet />
      </motion.main>
    </>
  )
}