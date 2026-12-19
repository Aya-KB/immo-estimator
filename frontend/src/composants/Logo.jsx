// Logo ImmoAI Maroc : maison dont la porte est un arc outrepasse marocain,
// et un noeud lumineux (l'IA) au sommet du toit. Vectoriel, sans image externe.
export function Embleme({ taille = 40, anime = true, className = '' }) {
  return (
    <svg viewBox="0 0 64 64" width={taille} height={taille} className={className} role="img" aria-label="Logo ImmoAI Maroc">
      <defs>
        <linearGradient id="logo-fond" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1e1b4b" />
          <stop offset="1" stopColor="#4338ca" />
        </linearGradient>
        <linearGradient id="logo-or" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fcd581" />
          <stop offset="1" stopColor="#d89b27" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#logo-fond)" />
      <path d="M13 30 L32 14 L51 30" fill="none" stroke="url(#logo-or)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M18 29 V50 H46 V29" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinejoin="round" />
      {/* porte en arc outrepasse (fer a cheval), motif typique marocain */}
      <path d="M27 50 V41 C27 34.5 37 34.5 37 41 V50" fill="none" stroke="url(#logo-or)" strokeWidth="3" strokeLinecap="round" />
      <circle cx="32" cy="14" r="4.2" fill="#fcd581" className={anime ? 'logo-pulse' : ''} />
      <circle cx="32" cy="14" r="1.8" fill="#fff" />
    </svg>
  )
}

export default function Logo({ clair = false, taille = 40 }) {
  return (
    <span className="flex items-center gap-3">
      <Embleme taille={taille} />
      <span className={'font-serif text-xl font-bold tracking-tight ' + (clair ? 'text-white' : 'text-slate-900')}>
        Immo<span className="bg-gradient-to-r from-amber-400 to-amber-600 bg-clip-text text-transparent">AI</span>
        <span className={'ml-1.5 text-sm font-semibold uppercase tracking-[.25em] ' + (clair ? 'text-indigo-100' : 'text-indigo-600')}>Maroc</span>
      </span>
    </span>
  )
}
