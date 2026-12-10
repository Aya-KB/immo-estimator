import { useEffect, useState } from 'react'
import { animate, motion } from 'framer-motion'
import { appel } from '../api.js'
import { useAuth } from '../auth.jsx'

function Compteur({ valeur, decimales = 0, suffixe = '' }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    const c = animate(0, valeur, { duration: 1.4, ease: 'easeOut', onUpdate: setN })
    return () => c.stop()
  }, [valeur])
  return (
    <>
      {n.toLocaleString('fr-FR', { minimumFractionDigits: decimales, maximumFractionDigits: decimales })}
      {suffixe}
    </>
  )
}

const conteneur = { hidden: {}, visible: { transition: { staggerChildren: 0.1 } } }
const element = { hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } }

export default function Accueil() {
  const { user } = useAuth()
  const [info, setInfo] = useState(null)
  const [erreur, setErreur] = useState('')

  useEffect(() => {
    appel('/v1/model-info', { auth: false }).then(setInfo).catch((e) => setErreur(e.message))
  }, [])

  const prochainement = [
    ['Estimer un bien', 'Saisissez les caractéristiques et obtenez un prix en DH avec sa fourchette.'],
    ['Mon historique', 'Retrouvez et comparez vos estimations passées.'],
    ...(user.role === 'admin' ? [['Administration', 'Utilisateurs, statistiques et version du modèle.']] : []),
  ]

  return (
    <motion.div variants={conteneur} initial="hidden" animate="visible">
      <motion.h1 variants={element} className="text-3xl font-bold">
        Bonjour, <span className="text-or">{user.nom}</span>
      </motion.h1>
      <motion.p variants={element} className="mt-2 text-sable/60">
        Bienvenue sur votre espace d'estimation.
      </motion.p>

      <motion.section
        variants={element}
        className="mt-8 rounded-3xl border border-white/10 bg-ardoise/70 p-6 backdrop-blur"
      >
        <h2 className="text-sm font-semibold uppercase tracking-wider text-sable/50">
          Modèle en service
        </h2>
        {erreur && <p className="mt-3 text-sm text-red-300">{erreur}</p>}
        {info && (
          <>
            <p className="mt-1 text-sm text-sable/60">{info.version_modele}</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              {[
                ['Précision (R²)', info.r2_dh_test * 100, 1, ' %'],
                ['Erreur médiane', info.erreur_relative_mediane * 100, 1, ' %'],
                ['Fourchette indicative', info.marge_indicative * 100, 0, ' %'],
              ].map(([titre, v, d, s]) => (
                <div key={titre} className="rounded-2xl bg-white/5 p-4">
                  <p className="text-3xl font-bold text-or">
                    <Compteur valeur={v} decimales={d} suffixe={s} />
                  </p>
                  <p className="mt-1 text-xs text-sable/60">{titre}</p>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-sable/40">
              Mesuré sur des données {info.donnees}. Ces chiffres ne valent pas pour le marché réel.
            </p>
          </>
        )}
      </motion.section>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {prochainement.map(([titre, texte]) => (
          <motion.div
            key={titre}
            variants={element}
            className="rounded-2xl border border-white/10 bg-ardoise/50 p-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">{titre}</h3>
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs text-sable/60">bientôt</span>
            </div>
            <p className="mt-2 text-sm text-sable/60">{texte}</p>
          </motion.div>
        ))}
      </div>
    </motion.div>
  )
}