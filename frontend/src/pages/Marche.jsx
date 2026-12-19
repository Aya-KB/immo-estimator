import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { appel } from '../api.js'
import BandeauPage from '../composants/BandeauPage.jsx'
import Icone from '../composants/Icone.jsx'

const fmt = (n) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(n || 0)
// position approximative des villes sur la silhouette du Maroc (repere 0-100)
const POSITIONS = {
  Tanger: [57, 9], Oujda: [87, 23], Kenitra: [51, 20], Rabat: [45, 28], Casablanca: [36, 36],
  Fes: [70, 27], Meknes: [60, 33], 'El Jadida': [27, 46], Marrakech: [42, 58], Agadir: [26, 75],
}
const TYPES = [['tous', 'Tous les biens'], ['appartement', 'Appartements'], ['maison', 'Maisons'], ['villa', 'Villas'], ['studio', 'Studios'], ['riad', 'Riads']]
// echelle de couleur : du moins cher (bleu) au plus cher (or)
const teinte = (t) => {                     // indigo (moins cher) -> or (plus cher)
  const c = [[99, 102, 241], [168, 85, 247], [245, 158, 11]], k = t < 0.5 ? 0 : 1, u = t < 0.5 ? t * 2 : (t - 0.5) * 2
  return `rgb(${c[k].map((x, i) => Math.round(x + (c[k + 1][i] - x) * u)).join(',')})`
}

export default function Marche() {
  const [data, setData] = useState(null)
  const [erreur, setErreur] = useState('')
  const [type, setType] = useState('tous')
  const [choix, setChoix] = useState('Casablanca')
  useEffect(() => { appel('/v1/market/simulated').then(setData).catch((e) => setErreur(e.message)) }, [])

  const villes = useMemo(() => (data?.villes || []).map((v) => {
    const t = type === 'tous' ? null : v.par_type.find((x) => x.type_bien === type)
    return { ...v, m2: t ? t.prix_m2_median : v.prix_m2_median, mediane: t ? t.mediane_dh : v.mediane_dh, n: t ? t.echantillon : v.echantillon }
  }), [data, type])
  const valeurs = villes.filter((v) => v.m2).map((v) => v.m2)
  const [min, max] = [Math.min(...valeurs), Math.max(...valeurs)]
  const norm = (m2) => (max > min ? (m2 - min) / (max - min) : 0.5)
  const classement = [...villes].filter((v) => v.m2).sort((a, b) => b.m2 - a.m2)
  const ville = villes.find((v) => v.ville === choix)
  const rang = classement.findIndex((v) => v.ville === choix) + 1

  return <div className="space-y-7">
    <BandeauPage surtitre="Marché" titre="Repères par ville" texte="Comparez les dix villes : prix médian, prix au m² et détail par type de bien. Cliquez sur une ville pour en savoir plus." />
    {erreur && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-rose-700">{erreur}</p>}

    <div className="flex flex-wrap gap-2">
      {TYPES.map(([v, l]) => <button key={v} onClick={() => setType(v)} className={'rounded-full px-4 py-2 text-sm font-semibold transition ' + (type === v ? 'bg-indigo-700 text-white shadow-md shadow-indigo-700/25' : 'border border-slate-200 bg-white text-slate-600 hover:border-indigo-300')}>{l}</button>)}
    </div>

    <div className="grid gap-6 xl:grid-cols-[1.15fr_.85fr]">
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div><h2 className="font-serif text-xl font-bold">Carte des prix au m²</h2><p className="text-xs text-slate-500">Couleur : prix médian au m² · taille : nombre de biens analysés</p></div>
          <div className="hidden items-center gap-2 text-xs text-slate-500 sm:flex"><span>{fmt(min)}</span><span className="h-2 w-28 rounded-full" style={{ background: `linear-gradient(90deg, ${teinte(0)}, ${teinte(0.5)}, ${teinte(1)})` }} /><span>{fmt(max)} DH/m²</span></div>
        </div>
        <div className="relative aspect-[1.05] bg-gradient-to-br from-slate-50 to-indigo-50/60">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
            <path d="M52 3 L66 6 L78 12 L90 15 L95 24 L88 31 L76 36 L70 46 L64 55 L58 66 L50 76 L40 88 L30 96 L20 92 L18 82 L22 72 L28 62 L30 52 L28 44 L34 34 L42 24 L48 14 Z" fill="#e0e7ff" stroke="#a5b4fc" strokeWidth=".5" />
            <path d="M52 3 L48 14 L42 24 L34 34 L28 44 L30 52 L28 62 L22 72 L18 82 L20 92" fill="none" stroke="#93c5fd" strokeWidth="1.4" opacity=".7" />
          </svg>
          <span className="absolute left-[6%] top-[40%] -rotate-90 text-[11px] font-semibold uppercase tracking-[.3em] text-sky-400/80">Océan Atlantique</span>
          {villes.map((v, i) => {
            const [x, y] = POSITIONS[v.ville] || [50, 50]
            const actif = v.ville === choix
            const taille = 24 + Math.min(22, Math.sqrt(v.n || 1) * 1.8)
            return (
              <motion.button key={v.ville} onClick={() => setChoix(v.ville)} aria-pressed={actif} aria-label={`${v.ville} : ${fmt(v.m2)} DH par m²`}
                initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: v.m2 ? 1 : 0.35 }} transition={{ delay: i * 0.05, type: 'spring', stiffness: 260, damping: 18 }}
                whileHover={{ scale: 1.12 }} style={{ left: `${x}%`, top: `${y}%` }} className="group absolute z-10 -translate-x-1/2 -translate-y-1/2">
                <span className={'grid place-items-center rounded-full text-[10px] font-bold text-white shadow-lg transition ' + (actif ? 'ring-4 ring-white ring-offset-2 ring-offset-indigo-400' : '')}
                  style={{ width: taille, height: taille, background: v.m2 ? teinte(norm(v.m2)) : '#cbd5e1' }}>{v.m2 ? Math.round(v.m2 / 1000) + 'k' : '–'}</span>
                <span className={'absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-semibold shadow-sm ' + (actif ? 'bg-indigo-700 text-white' : 'bg-white/90 text-slate-700')}>{v.ville}</span>
              </motion.button>
            )
          })}
        </div>
      </section>

      <AnimatePresence mode="wait">
        {ville && (
          <motion.section key={ville.ville + type} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} transition={{ duration: 0.25 }}
            className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="bg-gradient-to-br from-[#0b1033] to-indigo-800 p-6 text-white">
              <p className="text-xs font-bold uppercase tracking-[.25em] text-amber-300">{rang ? `${rang}ᵉ ville la plus chère au m²` : 'Ville'}</p>
              <h2 className="mt-1 font-serif text-3xl font-bold">{ville.ville}</h2>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-white/10 p-3"><p className="text-xs text-indigo-200">Prix médian au m²</p><b className="text-xl">{ville.m2 ? fmt(ville.m2) + ' DH' : '—'}</b></div>
                <div className="rounded-xl bg-white/10 p-3"><p className="text-xs text-indigo-200">Prix médian d’un bien</p><b className="text-xl">{ville.mediane ? fmt(ville.mediane) + ' DH' : '—'}</b></div>
              </div>
            </div>
            <div className="flex-1 p-6">
              <p className="text-sm font-semibold text-slate-900">Par type de bien</p>
              <div className="mt-3 space-y-3">
                {ville.par_type.map((t) => {
                  const ref = Math.max(...ville.par_type.map((x) => x.mediane_dh))
                  return <div key={t.type_bien}>
                    <div className="flex justify-between text-sm"><span className="capitalize text-slate-600">{t.type_bien} <span className="text-xs text-slate-400">({t.echantillon} biens)</span></span><b>{fmt(t.mediane_dh)} DH</b></div>
                    <div className="mt-1 h-2 rounded-full bg-slate-100"><motion.div className="h-full rounded-full bg-indigo-600" initial={{ width: 0 }} animate={{ width: `${(t.mediane_dh / ref) * 100}%` }} transition={{ duration: 0.6 }} /></div>
                    {t.prix_m2_median && <p className="mt-0.5 text-xs text-slate-400">{fmt(t.prix_m2_median)} DH/m²</p>}
                  </div>
                })}
              </div>
              <div className="mt-6 grid gap-2 sm:grid-cols-2">
                <Link to={`/estimer?ville=${encodeURIComponent(ville.ville)}`} className="flex items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-800"><Icone nom="estimer" taille={17} />Estimer un bien ici</Link>
                <Link to="/budget" className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-indigo-300 hover:text-indigo-700"><Icone nom="budget" taille={17} />Que puis-je viser ?</Link>
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </div>

    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="font-serif text-xl font-bold">Classement des villes par prix au m²</h2>
      <p className="text-xs text-slate-500">{TYPES.find(([v]) => v === type)[1]} · cliquez sur une barre pour afficher la ville</p>
      <div className="mt-4 h-80">
        <ResponsiveContainer>
          <BarChart data={classement} layout="vertical" margin={{ left: 10, right: 70 }}>
            <XAxis type="number" hide />
            <YAxis type="category" dataKey="ville" width={90} tick={{ fontSize: 13 }} axisLine={false} tickLine={false} />
            <Tooltip formatter={(v) => fmt(v) + ' DH/m²'} cursor={{ fill: '#eef2ff' }} />
            <Bar dataKey="m2" radius={[0, 8, 8, 0]} onClick={(d) => setChoix(d.ville)} className="cursor-pointer">
              {classement.map((v) => <Cell key={v.ville} fill={v.ville === choix ? '#f59e0b' : teinte(norm(v.m2))} />)}
              <LabelList dataKey="m2" position="right" formatter={(v) => fmt(v) + ' DH/m²'} style={{ fontSize: 12, fill: '#475569' }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  </div>
}
