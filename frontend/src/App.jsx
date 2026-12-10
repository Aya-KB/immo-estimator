import { motion } from 'framer-motion'
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth.jsx'
import Layout from './composants/Layout.jsx'
import Accueil from './pages/Accueil.jsx'
import Connexion from './pages/Connexion.jsx'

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

function Protege({ admin = false }) {
  const { user, pret } = useAuth()
  if (!pret) return <Chargement />
  if (!user) return <Navigate to="/connexion" replace />
  if (admin && user.role !== 'admin') return <Navigate to="/" replace />
  return <Outlet />
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/connexion" element={<Connexion />} />
          <Route element={<Protege />}>
            <Route element={<Layout />}>
              <Route path="/" element={<Accueil />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}