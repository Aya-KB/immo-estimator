// Standing du quartier : l'echelle 1-10 du modele, traduite en mots comprehensibles.
export const NIVEAUX = {
  1: ['Populaire', 'services limités, cadre de vie simple'],
  2: ['Populaire', 'services limités, cadre de vie simple'],
  3: ['Modeste', 'quartier calme, commerces de base'],
  4: ['Modeste', 'quartier calme, commerces de base'],
  5: ['Standard', 'résidentiel classique, commerces et écoles proches'],
  6: ['Standard +', 'bien desservi, cadre de vie agréable'],
  7: ['Recherché', 'très demandé, bons services et transports'],
  8: ['Recherché', 'très demandé, bons services et transports'],
  9: ['Haut standing', 'quartier prisé, résidences de qualité'],
  10: ['Prestige', 'adresse d’exception, très haut de gamme'],
}
export const nomQuartier = (v) => (NIVEAUX[Number(v)] || NIVEAUX[5])[0]

const couleur = (v) => (v >= 9 ? 'bg-amber-500' : v >= 7 ? 'bg-indigo-600' : v >= 5 ? 'bg-sky-500' : 'bg-slate-400')

export default function ChoixQuartier({ valeur, onChange, label = 'Standing du quartier' }) {
  const v = Number(valeur) || 5
  const [nom, description] = NIVEAUX[v]
  return (
    <div className="text-sm font-medium text-slate-700">
      <div className="flex items-baseline justify-between gap-2">
        <span>{label}</span>
        <span className="text-xs font-semibold text-indigo-700">{nom}</span>
      </div>
      <div className="mt-2 flex gap-1" role="radiogroup" aria-label={label}>
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <button key={n} type="button" role="radio" aria-checked={n === v} title={`${n} — ${NIVEAUX[n][0]}`}
            onClick={() => onChange(n)}
            className={'h-9 flex-1 rounded-md text-xs font-semibold transition ' + (n <= v ? couleur(v) + ' text-white' : 'bg-slate-100 text-slate-400 hover:bg-slate-200')}>
            {n}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-xs font-normal text-slate-500">{description}</p>
    </div>
  )
}
