import { motion } from 'framer-motion'
import Skyline from './Skyline.jsx'
import { useParallaxe } from './Effets.jsx'
import { useTransform } from 'framer-motion'

// En-tete illustre commun aux pages internes : meme identite que l'accueil.
export default function BandeauPage({ surtitre, titre, texte }) {
  const px = useParallaxe(20)
  const fx = useTransform(px.x, (v) => -v), fy = useTransform(px.y, (v) => -v)
  return (
    <motion.header {...px.handlers} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
      className="relative overflow-hidden rounded-[26px] bg-[#0b1033] text-white shadow-xl shadow-indigo-950/15">
      <motion.div style={{ x: fx, y: fy, scale: 1.06 }} className="absolute inset-0"><Skyline className="h-full w-full opacity-90" /></motion.div>
      <div className="absolute inset-0 bg-gradient-to-r from-[#0b1033]/95 via-[#0b1033]/70 to-[#0b1033]/10" />
      <div className="relative px-7 py-9 sm:px-10 sm:py-11">
        <motion.p initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.12 }} className="text-xs font-bold uppercase tracking-[.3em] text-amber-300">{surtitre}</motion.p>
        <motion.h1 initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 0.5 }} className="mt-3 font-serif text-3xl font-bold sm:text-4xl">{titre}</motion.h1>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.32 }} className="mt-3 max-w-2xl leading-7 text-indigo-100">{texte}</motion.p>
      </div>
    </motion.header>
  )
}
