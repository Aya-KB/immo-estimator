import { useMemo } from 'react'

// Illustration originale (SVG) : ville marocaine au crepuscule.
// Plans : ciel + etoiles, Atlas au loin, tours modernes, riads a arcs et creneaux, palmiers.
// Animations CSS legeres (index.css) : etoiles, nuages, fenetres qui s'allument.
// Desactivees automatiquement si l'utilisateur prefere reduire les animations.

function alea(graine) {
  let s = graine
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646 }
}

const TOURS = [ // plan moyen : residences et tours modernes
  { x: 40, w: 90, h: 250 }, { x: 150, w: 70, h: 320 }, { x: 240, w: 110, h: 210 },
  { x: 610, w: 80, h: 360 }, { x: 705, w: 120, h: 270 }, { x: 845, w: 70, h: 300 },
  { x: 1180, w: 100, h: 330 }, { x: 1300, w: 120, h: 240 },
]

function Fenetres({ x, w, h, sol, r }) {
  const res = []
  const cols = Math.max(2, Math.floor((w - 16) / 18))
  const rangs = Math.floor((h - 30) / 24)
  for (let i = 0; i < rangs; i++) for (let j = 0; j < cols; j++) {
    const v = r()
    if (v < 0.42) continue
    const anime = v > 0.82
    res.push(<rect key={`${i}-${j}`} x={x + 10 + j * 18} y={sol - h + 18 + i * 24} width="9" height="12" rx="1.5"
      fill={v > 0.9 ? '#fff4d6' : '#fcd581'} opacity={0.35 + v * 0.5}
      className={anime ? 'fenetre' : ''} style={anime ? { animationDelay: `${(v * 9).toFixed(2)}s` } : undefined} />)
  }
  return res
}

function Palmier({ x, sol, echelle = 1 }) {
  return (
    <g transform={`translate(${x} ${sol}) scale(${echelle})`} fill="#120f2c">
      <path d="M-4 0 C-2 -60 6 -120 2 -170 L8 -170 C12 -120 4 -60 4 0 Z" />
      {[-70, -35, 0, 35, 70, 110, -110].map((a) => (
        <path key={a} d="M5 -168 C30 -190 70 -185 95 -160 C65 -172 35 -170 5 -162 Z" transform={`rotate(${a} 5 -168)`} />
      ))}
    </g>
  )
}

export default function Skyline({ className = '', etoiles = true }) {
  const sol = 640
  const r = useMemo(() => alea(7), [])
  const etoilesPos = useMemo(() => { const a = alea(3); return Array.from({ length: 55 }, () => [a() * 1440, a() * 280, a()]) }, [])
  const fenetres = useMemo(() => TOURS.map((t) => <Fenetres key={t.x} {...t} sol={sol} r={r} />), [r])
  return (
    <svg viewBox="0 0 1440 700" preserveAspectRatio="xMidYMax slice" className={className} role="img"
      aria-label="Illustration : ville marocaine au crépuscule, résidences modernes, riads et palmiers">
      <defs>
        <linearGradient id="ciel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b1033" /><stop offset=".45" stopColor="#2b2370" />
          <stop offset=".75" stopColor="#7a3e7a" /><stop offset="1" stopColor="#f0965a" />
        </linearGradient>
        <radialGradient id="soleil"><stop offset="0" stopColor="#ffe6a8" /><stop offset=".6" stopColor="#f7b955" /><stop offset="1" stopColor="#f7b955" stopOpacity="0" /></radialGradient>
        <linearGradient id="riad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2a1d4f" /><stop offset="1" stopColor="#170f33" /></linearGradient>
      </defs>
      <rect width="1440" height="700" fill="url(#ciel)" />
      {etoiles && etoilesPos.map(([x, y, v], i) => (
        <circle key={i} cx={x} cy={y} r={v > 0.85 ? 1.6 : 0.9} fill="#fff" opacity={0.3 + v * 0.6}
          className="etoile" style={{ animationDelay: `${(v * 6).toFixed(2)}s` }} />
      ))}
      <circle cx="560" cy="540" r="260" fill="url(#soleil)" opacity=".6" className="halo" />
      <circle cx="560" cy="545" r="74" fill="#ffd98a" />
      <g className="nuage" opacity=".35" fill="#f9d2c4">
        <ellipse cx="260" cy="200" rx="120" ry="14" /><ellipse cx="330" cy="188" rx="80" ry="12" />
      </g>
      <g className="nuage nuage-lent" opacity=".25" fill="#f9d2c4">
        <ellipse cx="980" cy="150" rx="150" ry="13" /><ellipse cx="1060" cy="140" rx="90" ry="10" />
      </g>
      {/* Atlas au loin */}
      <path d="M0 470 L120 420 L210 455 L330 395 L450 450 L560 410 L700 460 L820 405 L950 455 L1080 415 L1210 460 L1330 420 L1440 450 L1440 700 L0 700 Z" fill="#3b2f6b" opacity=".55" />
      {/* plan moyen : tours modernes */}
      <g fill="#231b4d">
        {TOURS.map((t) => <rect key={t.x} x={t.x} y={sol - t.h} width={t.w} height={t.h} rx="3" />)}
        <rect x="612" y={sol - 380} width="76" height="20" />{/* couronnement */}
      </g>
      {fenetres}
      {/* tour de style marocain (creneaux) */}
      <g fill="#1b1440">
        <rect x="455" y={sol - 300} width="56" height="300" />
        <rect x="465" y={sol - 330} width="36" height="30" />
        <path d={`M476 ${sol - 330} L483 ${sol - 352} L490 ${sol - 330} Z`} />
        {[0, 1, 2, 3].map((i) => <rect key={i} x={455 + i * 15} y={sol - 312} width="9" height="12" />)}
      </g>
      <g fill="#f7b955" opacity=".55">
        <path d={`M474 ${sol - 260} v-14 c0 -10 18 -10 18 0 v14 z`} /><path d={`M474 ${sol - 210} v-14 c0 -10 18 -10 18 0 v14 z`} />
      </g>
      {/* premier plan : riads avec arcs outrepasses et creneaux */}
      <g fill="url(#riad)">
        <path d={`M0 ${sol - 120} h360 v120 h-360 z`} />
        <path d={`M930 ${sol - 140} h510 v140 h-510 z`} />
        {Array.from({ length: 18 }, (_, i) => <rect key={`m${i}`} x={i * 20} y={sol - 132} width="12" height="14" />)}
        {Array.from({ length: 26 }, (_, i) => <rect key={`n${i}`} x={930 + i * 20} y={sol - 152} width="12" height="14" />)}
      </g>
      <g fill="#f4a95c" opacity=".7">
        {[40, 120, 200, 280].map((x) => <path key={x} d={`M${x} ${sol} v-46 c0 -30 44 -30 44 0 v46 z`} />)}
        {[980, 1070, 1160, 1250, 1340].map((x) => <path key={x} d={`M${x} ${sol} v-56 c0 -34 50 -34 50 0 v56 z`} />)}
      </g>
      <Palmier x={395} sol={sol} echelle={1.05} />
      <Palmier x={560} sol={sol} echelle={0.8} />
      <Palmier x={900} sol={sol} echelle={0.95} />
      <rect y={sol} width="1440" height="60" fill="#120f2c" />
      <rect y={sol} width="1440" height="3" fill="#f7b955" opacity=".35" />
    </svg>
  )
}
