import { motion } from 'framer-motion'
import { Component, lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth.jsx'
import Layout from './composants/Layout.jsx'
import LayoutAdmin from './composants/LayoutAdmin.jsx'
const Accueil = lazy(() => import('./pages/Accueil.jsx'))
const Connexion = lazy(() => import('./pages/Connexion.jsx'))
const Estimer = lazy(() => import('./pages/Estimer.jsx'))
const Simulateurs = lazy(() => import('./pages/Simulateurs.jsx'))
const Assistant = lazy(() => import('./pages/Assistant.jsx'))
const Bibliotheque = lazy(() => import('./pages/Bibliotheque.jsx'))
const Marche = lazy(() => import('./pages/Marche.jsx'))
const Admin = lazy(() => import('./pages/Admin.jsx'))
const AdminUtilisateurs = lazy(() => import('./pages/AdminUtilisateurs.jsx'))
const Surveillance = lazy(() => import('./pages/AdminSysteme.jsx').then((m) => ({ default: m.Surveillance })))
const Journal = lazy(() => import('./pages/AdminSysteme.jsx').then((m) => ({ default: m.Journal })))
const Exports = lazy(() => import('./pages/AdminSysteme.jsx').then((m) => ({ default: m.Exports })))
const Profil = lazy(() => import('./pages/Profil.jsx'))
const Budget = lazy(() => import('./pages/Budget.jsx'))
const Suivi = lazy(() => import('./pages/Suivi.jsx'))
const Capacite = lazy(() => import('./pages/Capacite.jsx'))
const Projets = lazy(() => import('./pages/Projets.jsx'))
const Documents = lazy(() => import('./pages/Documents.jsx'))

class ErrorInterface extends Component {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error, info) {
    console.error('Erreur d’affichage de la page', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="grid min-h-[70vh] place-items-center bg-slate-50 p-6">
          <section role="alert" className="max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-lg">
            <p className="text-sm font-semibold uppercase tracking-wider text-indigo-700">Affichage interrompu</p>
            <h1 className="mt-3 font-serif text-2xl font-bold text-slate-900">Cette page n’a pas pu s’afficher.</h1>
            <p className="mt-2 text-slate-600">Rechargez l’application. Si le problème revient, transmettez la console du navigateur au support.</p>
            <button onClick={() => window.location.reload()} className="mt-6 rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700">
              Recharger l’application
            </button>
          </section>
        </main>
      )
    }
    return this.props.children
  }
}

function Chargement() {
  return (
    <div className="grid min-h-screen place-items-center">
      <motion.span
        className="h-8 w-8 rounded-full border-4 border-or/20 border-t-or"
        animate={{ rotate: 360 }}
        transition={{ duration: 0.9, repeat: Infinity, ease: 'linear' }}
      />
    </div>
  )
}

// Deux espaces distincts : l'administrateur gere la plateforme dans sa console,
// l'utilisateur dispose des fonctionnalites d'estimation et d'accompagnement.
function Protege({ admin = false }) {
  const { user, pret } = useAuth()
  if (!pret) return <Chargement />
  if (!user) return <Navigate to="/connexion" replace />
  if (admin && user.role !== 'admin') return <Navigate to="/" replace />
  if (!admin && user.role === 'admin') return <Navigate to="/admin" replace />
  return <Outlet />
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ErrorInterface>
        <Suspense fallback={<Chargement />}><Routes>
          <Route path="/connexion" element={<Connexion />} />
          <Route element={<Protege />}>
            <Route element={<Layout />}>
              <Route path="/" element={<Accueil />} />
              <Route path="/estimer" element={<Estimer />} />
              <Route path="/simulateurs" element={<Simulateurs />} />
              <Route path="/assistant" element={<Assistant />} />
              <Route path="/bibliotheque" element={<Bibliotheque />} />
              <Route path="/profil" element={<Profil />} />
              <Route path="/marche" element={<Marche />} />
              <Route path="/budget" element={<Budget />} />
              <Route path="/suivi" element={<Suivi />} />
              <Route path="/capacite" element={<Capacite />} />
              <Route path="/projets" element={<Projets />} />
              <Route path="/documents" element={<Documents />} />
            </Route>
          </Route>
          <Route element={<Protege admin />}>
            <Route element={<LayoutAdmin />}>
              <Route path="/admin" element={<Admin />} />
              <Route path="/admin/utilisateurs" element={<AdminUtilisateurs />} />
              <Route path="/admin/surveillance" element={<Surveillance />} />
              <Route path="/admin/journal" element={<Journal />} />
              <Route path="/admin/exports" element={<Exports />} />
              <Route path="/admin/compte" element={<Profil />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes></Suspense>
        </ErrorInterface>
      </AuthProvider>
    </BrowserRouter>
  )
}
