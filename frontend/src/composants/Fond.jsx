import { motion, useReducedMotion } from 'framer-motion'

export default function Fond() {
  const reduire = useReducedMotion()
  return (
    <div className="fixed inset-0 -z-10 overflow-hidden bg-[radial-gradient(ellipse_at_top_left,_#172f3d_0%,_#0b1220_48%,_#101729_100%)]">
      <motion.div
        className="absolute -left-40 -top-40 h-[34rem] w-[34rem] rounded-full bg-emeraude/20 blur-3xl"
        animate={reduire ? {} : { x: [0, 90, 0], y: [0, 60, 0] }}
        transition={{ duration: 20, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="absolute -bottom-48 -right-32 h-[36rem] w-[36rem] rounded-full bg-or/20 blur-3xl"
        animate={reduire ? {} : { x: [0, -80, 0], y: [0, -70, 0] }}
        transition={{ duration: 24, repeat: Infinity, ease: 'easeInOut' }}
      />
      <div
        className="absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'linear-gradient(#f4efe6 1px, transparent 1px), linear-gradient(90deg, #f4efe6 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />
    </div>
  )
}
