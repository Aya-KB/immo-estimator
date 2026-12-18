import { useEffect, useState } from 'react'
import { appel } from '../api.js'

const points = [
  { ville: 'Tanger', x: 56, y: 12 }, { ville: 'Oujda', x: 89, y: 27 }, { ville: 'Kenitra', x: 48, y: 30 },
  { ville: 'Rabat', x: 46, y: 37 }, { ville: 'Casablanca', x: 43, y: 45 }, { ville: 'Fes', x: 68, y: 36 },
  { ville: 'Meknes', x: 61, y: 34 }, { ville: 'Marrakech', x: 50, y: 62 }, { ville: 'El Jadida', x: 37, y: 53 }, { ville: 'Agadir', x: 37, y: 78 },
]
const monnaie = (n) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(n)

export default function Marche() {
  const [data, setData] = useState(null); const [ville, setVille] = useState(''); const [erreur, setErreur] = useState('')
  useEffect(() => { appel('/v1/market/simulated').then(setData).catch((e) => setErreur(e.message)) }, [])
  const selection = data?.villes?.find((v) => v.ville === ville) || null

  return <div className="space-y-6">
    <header><p className="text-sm font-semibold uppercase tracking-widest text-indigo-700">Données de démonstration</p><h1 className="mt-2 font-serif text-3xl font-bold">Repères par ville</h1><p className="mt-2 max-w-3xl text-slate-500">Explorez les dix villes présentes dans le jeu de données pédagogique. Aucun bien comparable ni aucune annonce n’est affiché.</p></header>
    {erreur && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-rose-700">{erreur}</p>}
    <div className="grid gap-6 xl:grid-cols-[1.1fr_.9fr]">
      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"><div className="flex items-start justify-between gap-4"><div><h2 className="font-serif text-xl font-bold">Carte interactive</h2><p className="mt-1 text-xs text-slate-500">Sélectionnez une ville pour afficher son repère synthétique.</p></div><span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-800">10 villes</span></div>
        <div className="relative mt-5 aspect-[1.15] overflow-hidden rounded-2xl bg-gradient-to-br from-sky-50 via-white to-emerald-50" role="group" aria-label="Carte schématique des dix villes marocaines">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true"><path d="M32 4 L69 7 L78 13 L88 15 L94 25 L88 33 L78 38 L72 47 L67 54 L63 68 L57 77 L49 88 L42 97 L33 91 L29 81 L24 70 L19 60 L16 48 L18 36 L24 26 L27 14 Z" fill="#dceee9" stroke="#a9cfc4" strokeWidth=".8"/><path d="M32 4 L28 18 L25 32 L20 45 L20 58 L25 71 L31 82 L38 93" fill="none" stroke="#fff" strokeWidth="1.2"/></svg>
          {points.map((p) => <button key={p.ville} onClick={() => setVille(p.ville === ville ? '' : p.ville)} aria-pressed={ville === p.ville} aria-label={`Afficher ${p.ville}`} style={{ left: `${p.x}%`, top: `${p.y}%` }} className={'absolute -translate-x-1/2 -translate-y-1/2 rounded-full px-2 py-1 text-[10px] font-semibold shadow-md transition sm:px-2.5 sm:text-xs ' + (ville === p.ville ? 'z-10 scale-110 bg-indigo-700 text-white ring-4 ring-indigo-200' : 'bg-white text-slate-700 hover:bg-indigo-50')}>{p.ville}</button>)}
        </div><p className="mt-3 text-xs text-slate-400">Schéma de repérage simplifié, non destiné à la navigation. Les médianes sont issues de données simulées.</p>
      </section>
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"><h2 className="font-serif text-xl font-bold">{selection ? selection.ville : 'Repères synthétiques'}</h2><p className="mt-1 text-xs text-slate-500">Médianes du jeu synthétique, sans offres immobilières.</p>{selection ? <><div className="mt-5 rounded-2xl bg-indigo-50 p-5"><p className="text-sm text-indigo-900">Tous types de biens · médiane</p><b className="mt-1 block text-3xl text-indigo-950">{monnaie(selection.mediane_dh)} DH</b></div><div className="mt-4 divide-y divide-slate-100">{selection.par_type?.map((t) => <div key={t.type_bien} className="flex justify-between gap-3 py-3 text-sm"><span>{t.type_bien}</span><strong>{monnaie(t.mediane_dh)} DH</strong></div>)}</div><button onClick={() => setVille('')} className="mt-4 rounded-lg border border-slate-200 px-3 py-2 text-sm">Effacer la sélection</button></> : <div className="mt-4 grid gap-3 sm:grid-cols-2">{data?.villes?.map((v) => <button onClick={() => setVille(v.ville)} key={v.ville} className="rounded-xl border border-slate-100 p-4 text-left transition hover:border-indigo-200 hover:bg-indigo-50"><span className="font-semibold">{v.ville}</span><span className="mt-1 block text-sm text-slate-500">Médiane simulée · {monnaie(v.mediane_dh)} DH</span></button>)}</div>}</section>
    </div>
    <p className="rounded-2xl bg-amber-50 p-4 text-sm leading-6 text-amber-900">Ces statistiques sont générées à partir de données simulées. Elles ne décrivent pas les prix réels et ne doivent pas servir de comparables pour une transaction.</p>
  </div>
}
