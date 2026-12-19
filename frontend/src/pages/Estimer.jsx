import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { appel, telechargerFichier } from '../api.js'
import Sensibilite from '../composants/Sensibilite.jsx'
import Fiabilite from '../composants/Fiabilite.jsx'
import ChoixQuartier from '../composants/ChoixQuartier.jsx'
import BandeauPage from '../composants/BandeauPage.jsx'
import { motion } from 'framer-motion'
import { Compteur } from '../composants/Effets.jsx'

const villes = ['Casablanca', 'Rabat', 'Marrakech', 'Tanger', 'Agadir', 'Fes', 'Meknes', 'Oujda', 'Kenitra', 'El Jadida']
const monnaie = (n) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(n)
const champs = [
  ['surface', 'Surface (m²)', 10, 2000], ['chambres', 'Chambres', 1, 15],
  ['etage', 'Étage', 0, 60], ['age', 'Âge du bien (années)', 0, 150],
]

export default function Estimer() {
  const [params] = useSearchParams()
  const [bien, setBien] = useState({ ville: villes.includes(params.get('ville')) ? params.get('ville') : villes[0], type_bien: 'appartement', surface: 80, chambres: 3, score_quartier: 5, etage: 2, age: 10, jardin: 0, parking: 0, piscine: 0 })
  const [resultat, setResultat] = useState(null)
  const [explication, setExplication] = useState(null)
  const [erreur, setErreur] = useState('')
  const [charge, setCharge] = useState(false)
  const [favori, setFavori] = useState('')
  const maj = (cle, valeur) => setBien((ancien) => ({ ...ancien, [cle]: valeur }))

  async function envoyer(e) {
    e.preventDefault(); setCharge(true); setErreur(''); setExplication(null); setFavori('')
    const entrees = { ...bien, surface: Number(bien.surface), chambres: Number(bien.chambres), score_quartier: Number(bien.score_quartier), etage: Number(bien.etage), age: Number(bien.age) }
    try {
      const estimation = await appel('/v1/estimate', { methode: 'POST', corps: entrees })
      setResultat({ ...estimation, entrees })
      try { setExplication(await appel('/v1/estimate/explanation', { methode: 'POST', corps: entrees })) }
      catch { setExplication({ indisponible: true }) }
    } catch (e2) { setErreur(e2.message) }
    finally { setCharge(false) }
  }

  const diagnostic = resultat ? [
    { titre: 'Points favorables déclarés', items: [resultat.entrees.parking && 'Stationnement déclaré', resultat.entrees.jardin && 'Jardin déclaré', resultat.entrees.piscine && 'Piscine déclarée', resultat.entrees.score_quartier >= 7 && 'Quartier recherché'].filter(Boolean) },
    { titre: 'Éléments à examiner', items: [resultat.entrees.age >= 25 && 'Âge du bien à vérifier lors d’une visite', resultat.entrees.score_quartier <= 4 && 'Quartier au standing modeste', resultat.entrees.parking === 0 && 'Aucun stationnement déclaré', resultat.entrees.jardin === 0 && resultat.entrees.piscine === 0 && 'Aucun espace extérieur déclaré'].filter(Boolean) },
  ] : []

  return <div className="space-y-7">
    <BandeauPage surtitre="Estimation immobilière" titre="Estimez votre bien au Maroc" texte="Renseignez ses caractéristiques pour obtenir un repère indicatif en dirhams. L’estimation est enregistrée dans votre historique." />
    <form onSubmit={envoyer} className="grid gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:grid-cols-2">
      <label className="text-sm font-medium">Ville<select value={bien.ville} onChange={(e) => maj('ville', e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 p-3">{villes.map((v) => <option key={v}>{v}</option>)}</select></label>
      <label className="text-sm font-medium">Type de bien<select value={bien.type_bien} onChange={(e) => maj('type_bien', e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 p-3">{['appartement', 'maison', 'studio', 'villa', 'riad'].map((v) => <option key={v}>{v}</option>)}</select></label>
      {champs.map(([cle, label, min, max]) => <label key={cle} className="text-sm font-medium">{label}<input type="number" min={min} max={max} required value={bien[cle]} onChange={(e) => maj(cle, e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 p-3" /></label>)}
      <div className="sm:col-span-2"><ChoixQuartier valeur={bien.score_quartier} onChange={(v) => maj('score_quartier', v)} /></div>
      {['jardin', 'parking', 'piscine'].map((cle) => <label key={cle} className="flex items-center gap-3 rounded-xl bg-slate-50 p-3 text-sm"><input type="checkbox" checked={Boolean(bien[cle])} onChange={(e) => maj(cle, e.target.checked ? 1 : 0)} className="accent-indigo-700" />{cle[0].toUpperCase() + cle.slice(1)}</label>)}
      <button disabled={charge} className="rounded-xl bg-indigo-700 px-5 py-3 font-semibold text-white disabled:opacity-60 sm:col-span-2">{charge ? 'Calcul en cours…' : 'Obtenir mon estimation'}</button>
    </form>
    {erreur && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-rose-700">{erreur}</p>}
    {resultat && <div className="space-y-5">
      <motion.section key={resultat.id} initial={{ opacity: 0, y: 18, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 20 }} className="bord-anime relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-950 via-indigo-800 to-indigo-600 p-7 text-white shadow-xl shadow-indigo-900/25 sm:p-9">
        <span aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-amber-300/20 blur-3xl flotte" />
        <p className="text-sm text-indigo-100">Repère indicatif · {resultat.entrees.type_bien} à {resultat.entrees.ville}</p>
        <p className="mt-2 text-4xl font-bold sm:text-5xl"><Compteur valeur={Math.round(resultat.prix)} duree={1400} /> <span className="texte-or">DH</span></p>
        <div className="mt-5 grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-white/10 p-4"><p className="text-xs text-indigo-100">Fourchette indicative</p><b className="mt-1 block">{monnaie(resultat.bas)} – {monnaie(resultat.haut)} DH</b></div><div className="rounded-xl bg-white/10 p-4"><p className="text-xs text-indigo-100">Prix estimé au m²</p><b className="mt-1 block">{monnaie(resultat.prix / resultat.entrees.surface)} DH/m²</b></div><div className="rounded-xl bg-white/10 p-4"><p className="text-xs text-indigo-100">Fiabilité du repère</p><b className="mt-1 block capitalize">{resultat.fiabilite ? `${resultat.fiabilite.niveau} · ${resultat.fiabilite.score}/100` : `±${Math.round(resultat.marge * 100)} %`}</b></div></div>
        <p className="mt-4 max-w-3xl text-xs leading-5 text-indigo-100">La fourchette reprend le 80e percentile des erreurs relatives observées lors de l’évaluation du modèle. Elle ne garantit pas le prix d’une transaction. Modèle {resultat.version_modele} · données d’entraînement simulées.</p>
        <button onClick={() => telechargerFichier(`/v1/reports/estimations/${resultat.id}.pdf`, `immoai-estimation-${resultat.id}.pdf`).catch((e) => setErreur(e.message))} className="mt-5 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-indigo-800">Télécharger le rapport PDF</button>
        <button onClick={() => appel(`/v1/favoris/${resultat.id}`, { methode: 'POST' }).then(() => setFavori('Ajouté à vos favoris.')).catch((e) => setFavori(e.statut === 409 ? 'Déjà dans vos favoris.' : e.message))} className="ml-3 mt-5 rounded-xl border border-white/40 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10">★ Ajouter aux favoris</button>
        <Link to={`/simulateurs?prix=${resultat.prix}&onglet=credit`} className="ml-3 mt-5 inline-block rounded-xl border border-white/40 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10">Simuler le financement →</Link>
        <Link to={`/simulateurs?prix=${resultat.prix}&onglet=cout`} className="ml-3 mt-5 inline-block rounded-xl border border-white/40 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10">Coût total avec frais →</Link>
        {favori && <p className="mt-3 text-sm text-indigo-100">{favori}</p>}
      </motion.section>
      <section className="grid gap-5 lg:grid-cols-2">
        <article className="rounded-2xl border border-slate-200 bg-white p-6"><h2 className="font-serif text-xl font-bold">Diagnostic personnalisé</h2><p className="mt-1 text-xs text-slate-500">Atouts et points faibles calculés par le modèle (SHAP), puis lecture de vos déclarations. Aucune comparaison avec des annonces.</p><div className="mt-4 grid gap-4 sm:grid-cols-2">{(explication?.atouts ? [{ titre: 'Atouts selon le modèle', items: explication.atouts.map((x) => x.texte) }, { titre: 'Points qui pèsent sur le prix', items: explication.points_faibles.map((x) => x.texte) }, ...diagnostic] : diagnostic).map((g) => <div key={g.titre} className="rounded-xl bg-slate-50 p-4"><h3 className="text-sm font-semibold">{g.titre}</h3>{g.items.length ? <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-slate-600">{g.items.map((x) => <li key={x}>{x}</li>)}</ul> : <p className="mt-2 text-sm text-slate-500">Aucun point particulier dans les informations saisies.</p>}</div>)}</div></article>
        <article className="rounded-2xl border border-slate-200 bg-white p-6"><h2 className="font-serif text-xl font-bold">Pourquoi ce repère ?</h2><p className="mt-1 text-xs text-slate-500">Explication SHAP simplifiée du calcul du modèle.</p>{explication?.indisponible ? <p className="mt-4 text-sm text-slate-500">L’explication détaillée est momentanément indisponible.</p> : explication ? <><div className="mt-4 space-y-3">{explication.facteurs.slice(0, 6).map((x) => <div key={x.facteur}><div className="flex justify-between gap-3 text-sm"><span>{x.facteur}</span><b className={x.impact_pct_approx >= 0 ? 'text-emerald-700' : 'text-rose-700'}>{x.impact_pct_approx > 0 ? '+' : ''}{x.impact_pct_approx} %</b></div><div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className={'h-full rounded-full ' + (x.impact_pct_approx >= 0 ? 'bg-emerald-500' : 'bg-rose-400')} style={{ width: `${Math.min(100, Math.abs(x.impact_pct_approx) * 2)}%` }} /></div></div>)}</div><p className="mt-4 text-xs leading-5 text-slate-500">Ces facteurs décrivent le comportement du modèle entraîné sur des exemples simulés; ils ne prouvent pas les causes d’un prix réel.</p></> : <p className="mt-4 text-sm text-slate-500">Calcul de l’explication…</p>}</article>
      </section>
      {resultat.fiabilite && <Fiabilite f={resultat.fiabilite} />}
      <Sensibilite bien={resultat.entrees} />
    </div>}
    <p className="text-xs leading-5 text-slate-400">Outil pédagogique fondé sur des données simulées. Le résultat n’est ni une expertise, ni une annonce, ni une promesse de prix de vente.</p>
  </div>
}
