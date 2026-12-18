const couleurs = { 'élevée': ['bg-emerald-500', 'text-emerald-800', 'bg-emerald-50'], moyenne: ['bg-amber-500', 'text-amber-800', 'bg-amber-50'], faible: ['bg-rose-500', 'text-rose-800', 'bg-rose-50'] }

export default function Fiabilite({ f }) {
  const [barre, texte, fond] = couleurs[f.niveau] || couleurs.moyenne
  return <section className={'rounded-2xl border border-slate-200 p-6 ' + fond}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="font-serif text-xl font-bold">Fiabilité du repère : <span className={'capitalize ' + texte}>{f.niveau}</span></h2><p className="mt-1 text-xs text-slate-500">{f.note}</p></div>
      <b className={'text-3xl ' + texte}>{f.score}<span className="text-base">/100</span></b>
    </div>
    <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-white"><div className={'h-full rounded-full ' + barre} style={{ width: `${f.score}%` }} /></div>
    <ul className="mt-4 list-inside list-disc space-y-1 text-sm text-slate-700">{f.raisons.map((r) => <li key={r}>{r}</li>)}</ul>
  </section>
}
