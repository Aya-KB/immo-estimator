// Rendu Markdown leger et sur (aucun HTML injecte) : titres, listes, gras, italique, code.
function enLigne(texte, cle) {
  const morceaux = []
  const motif = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g
  let dernier = 0
  let m
  let i = 0
  while ((m = motif.exec(texte))) {
    if (m.index > dernier) morceaux.push(texte.slice(dernier, m.index))
    const t = m[0]
    if (t.startsWith('**')) morceaux.push(<strong key={`${cle}-${i++}`} className="font-semibold text-slate-900">{t.slice(2, -2)}</strong>)
    else if (t.startsWith('`')) morceaux.push(<code key={`${cle}-${i++}`} className="rounded bg-slate-100 px-1 py-0.5 text-[0.85em] text-indigo-800">{t.slice(1, -1)}</code>)
    else morceaux.push(<em key={`${cle}-${i++}`}>{t.slice(1, -1)}</em>)
    dernier = m.index + t.length
  }
  if (dernier < texte.length) morceaux.push(texte.slice(dernier))
  return morceaux
}

export default function Markdown({ texte = '' }) {
  const blocs = []
  let liste = null
  const fermer = () => { if (liste) { blocs.push(liste); liste = null } }
  texte.split('\n').forEach((ligne, n) => {
    const l = ligne.trimEnd()
    const puce = l.match(/^\s*(?:[-*•])\s+(.*)$/)
    const num = l.match(/^\s*(\d+)[.)]\s+(.*)$/)
    const titre = l.match(/^(#{1,4})\s+(.*)$/)
    if (puce || num) {
      const type = puce ? 'ul' : 'ol'
      if (!liste || liste.type !== type) { fermer(); liste = { type, items: [], cle: n } }
      liste.items.push(enLigne((puce || num)[puce ? 1 : 2], `li${n}`))
      return
    }
    fermer()
    if (!l.trim()) return blocs.push({ type: 'espace', cle: n })
    if (titre) return blocs.push({ type: 'titre', contenu: enLigne(titre[2], `h${n}`), cle: n })
    blocs.push({ type: 'p', contenu: enLigne(l, `p${n}`), cle: n })
  })
  fermer()
  return <div className="space-y-2 leading-7">{blocs.map((b) => {
    if (b.type === 'ul') return <ul key={b.cle} className="ml-1 space-y-1">{b.items.map((it, i) => <li key={i} className="flex gap-2"><span className="mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" /><span>{it}</span></li>)}</ul>
    if (b.type === 'ol') return <ol key={b.cle} className="ml-1 space-y-1">{b.items.map((it, i) => <li key={i} className="flex gap-2"><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-indigo-100 text-[11px] font-bold text-indigo-700">{i + 1}</span><span>{it}</span></li>)}</ol>
    if (b.type === 'titre') return <p key={b.cle} className="pt-1 font-semibold text-slate-900">{b.contenu}</p>
    if (b.type === 'espace') return null
    return <p key={b.cle}>{b.contenu}</p>
  })}</div>
}
