import { useState } from 'react'
import { AnimatePresence, motion, useAnimationControls } from 'framer-motion'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import Fond from '../composants/Fond.jsx'
import Champ from '../composants/Champ.jsx'

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const COULEURS = ['', '#ef4444', '#f59e0b', '#84cc16', '#22c55e']
const LIBELLES = ['', 'Faible', 'Moyen', 'Bon', 'Excellent']

function force(mdp) {
  let s = 0
  if (mdp.length >= 8) s++
  if (mdp.length >= 12) s++
  if (/[A-Z]/.test(mdp) && /[a-z]/.test(mdp)) s++
  if (/\d/.test(mdp) && /[^A-Za-z0-9]/.test(mdp)) s++
  return s
}

export default function Connexion() {
  const { user, connecter, inscrire } = useAuth()
  const carte = useAnimationControls()
  const [mode, setMode] = useState('connexion')
  const [email, setEmail] = useState('')
  const [nom, setNom] = useState('')
  const [mdp, setMdp] = useState('')
  const [voir, setVoir] = useState(false)
  const [erreur, setErreur] = useState('')
  const [charge, setCharge] = useState(false)

  if (user) return <Navigate to="/" replace />

  const insc = mode === 'inscription'
  const f = force(mdp)

  function echec(message) {
    setErreur(message)
    carte.start({ x: [0, -10, 10, -6, 6, 0], transition: { duration: 0.4 } })
  }

  async function envoyer(e) {
    e.preventDefault()
    setErreur('')
    if (!EMAIL.test(email.trim())) return echec('Adresse e-mail invalide.')
    if (insc && nom.trim().length < 2) return echec('Indiquez votre nom (2 caractères minimum).')
    if (insc && mdp.length < 8) return echec('Le mot de passe doit faire 8 caractères minimum.')
    if (!mdp) return echec('Saisissez votre mot de passe.')
    setCharge(true)
    try {
      if (insc) await inscrire(email.trim(), nom.trim(), mdp)
      else await connecter(email.trim(), mdp)
    } catch (err) {
      echec(err.message)
      setCharge(false)
    }
  }

  return (
    <>
      <Fond />
      <div className="grid min-h-screen place-items-center px-4 py-10">
        <motion.div
          initial={{ opacity: 0, y: 30, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          className="w-full max-w-md"
        >
          <div className="mb-8 text-center">
            <motion.div
              initial={{ rotate: -12, scale: 0.6 }}
              animate={{ rotate: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 200, damping: 12, delay: 0.2 }}
              className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-or text-3xl font-black text-nuit shadow-lg shadow-or/20"
            >
              I
            </motion.div>
            <h1 className="text-3xl font-bold">
              Immo<span className="text-or">Estimator</span>
            </h1>
            <p className="mt-2 text-sm text-sable/60">
              L'estimation immobilière au Maroc, en quelques secondes
            </p>
          </div>

          <motion.div
            animate={carte}
            className="rounded-3xl border border-white/10 bg-ardoise/80 p-7 shadow-2xl backdrop-blur-xl"
          >
            <div className="relative mb-6 grid grid-cols-2 rounded-xl bg-white/5 p-1 text-sm">
              {['connexion', 'inscription'].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMode(m)
                    setErreur('')
                  }}
                  className="relative py-2 font-medium transition-colors"
                  style={{ color: mode === m ? '#0b1220' : 'rgba(244,239,230,.7)' }}
                >
                  {mode === m && (
                    <motion.span
                      layoutId="onglet"
                      className="absolute inset-0 rounded-lg bg-or"
                      style={{ zIndex: 0 }}
                      transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                    />
                  )}
                  <span className="relative" style={{ zIndex: 1 }}>
                    {m === 'connexion' ? 'Connexion' : 'Créer un compte'}
                  </span>
                </button>
              ))}
            </div>

            <form onSubmit={envoyer} className="space-y-4" noValidate>
              <AnimatePresence initial={false}>
                {insc && (
                  <motion.div
                    key="nom"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="-mx-1 overflow-hidden px-1 pb-1"
                  >
                    <Champ
                      label="Nom complet"
                      value={nom}
                      onChange={(e) => setNom(e.target.value)}
                      placeholder="Aya Benali"
                      autoComplete="name"
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              <Champ
                label="Adresse e-mail"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="vous@exemple.ma"
                autoComplete="email"
              />

              <div>
                <Champ
                  label="Mot de passe"
                  type={voir ? 'text' : 'password'}
                  value={mdp}
                  onChange={(e) => setMdp(e.target.value)}
                  placeholder="••••••••"
                  autoComplete={insc ? 'new-password' : 'current-password'}
                  droite={
                    <button
                      type="button"
                      onClick={() => setVoir(!voir)}
                      className="text-xs text-sable/50 hover:text-or"
                    >
                      {voir ? 'Masquer' : 'Voir'}
                    </button>
                  }
                />
                {insc && mdp && (
                  <div className="mt-2">
                    <div className="flex gap-1.5">
                      {[1, 2, 3, 4].map((i) => (
                        <motion.span
                          key={i}
                          className="h-1 flex-1 rounded-full"
                          animate={{
                            backgroundColor: f >= i ? COULEURS[f] : 'rgba(255,255,255,.12)',
                          }}
                        />
                      ))}
                    </div>
                    <p className="mt-1 text-xs text-sable/50">Robustesse : {LIBELLES[f] || 'Très faible'}</p>
                  </div>
                )}
              </div>

              <AnimatePresence>
                {erreur && (
                  <motion.p
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300"
                  >
                    {erreur}
                  </motion.p>
                )}
              </AnimatePresence>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                disabled={charge}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-or py-3 text-sm font-bold text-nuit shadow-lg shadow-or/20 disabled:opacity-60"
              >
                {charge && (
                  <motion.span
                    className="h-4 w-4 rounded-full border-2 border-nuit/30 border-t-nuit"
                    animate={{ rotate: 360 }}
                    transition={{ duration: 0.8, repeat: Infinity, ease: 'linear' }}
                  />
                )}
                {insc ? 'Créer mon compte' : 'Se connecter'}
              </motion.button>
            </form>
          </motion.div>

          <p className="mt-6 text-center text-xs text-sable/40">
            Estimations indicatives, calculées à partir de données simulées.
          </p>
        </motion.div>
      </div>
    </>
  )
}