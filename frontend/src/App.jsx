import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'

export const API = import.meta.env.VITE_API_URL || 'http://localhost:8000'

export default function App() {
  const [etat, setEtat] = useState({ statut: 'verification...' })

  useEffect(() => {
    fetch(API + '/health')
      .then((r) => r.json())
      .then((d) => setEtat({ statut: 'connecte', ...d }))
      .catch(() => setEtat({ statut: 'API injoignable' }))
  }, [])

  return (
    <div className="min-h-screen flex items-center justify-center">
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7 }}
        className="rounded-2xl bg-ardoise p-10 shadow-2xl text-center"
      >
        <h1 className="text-4xl font-bold text-or">ImmoEstimator</h1>
        <p className="mt-3 text-sable/70">Estimation immobiliere au Maroc</p>
        <p className="mt-6 text-sm">
          API : <b>{etat.statut}</b>
          {etat.version_modele && <span> - {etat.version_modele}</span>}
        </p>
      </motion.div>
    </div>
  )
}
