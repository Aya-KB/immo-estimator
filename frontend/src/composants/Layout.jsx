import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import Logo from './Logo.jsx'
import Skyline from './Skyline.jsx'

const liens = [['/','Accueil'], ['/estimer','Estimer'], ['/budget','Mon budget'], ['/simulateurs','Simulateurs'], ['/marche','Marché'], ['/suivi','Suivi'], ['/bibliotheque','Bibliothèque']]
function Lien({to,enfants,onClick}) { return <NavLink to={to} end={to==='/'} onClick={onClick} className={({isActive})=>'rounded-full px-3.5 py-2 text-sm font-medium transition '+(isActive?'bg-teal-50 text-teal-800':'text-slate-600 hover:bg-slate-100 hover:text-slate-950')}>{enfants}</NavLink> }
export default function Layout(){
 const {user,deconnecter}=useAuth(); const lieu=useLocation(); const [menu,setMenu]=useState(false); useEffect(()=>setMenu(false),[lieu.pathname]); const assistant=lieu.pathname==='/assistant'
 return <div className="min-h-screen bg-[#f4f7f6] text-slate-800">
  <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 shadow-[0_3px_18px_rgba(15,50,48,.04)] backdrop-blur-xl"><div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3 sm:px-7">
   <NavLink to="/" className="flex shrink-0 items-center gap-3" aria-label="ImmoAI Maroc, accueil"><Logo taille={40}/></NavLink>
   <nav className="hidden items-center gap-1 xl:flex" aria-label="Navigation principale">{liens.map(([to,titre])=><Lien key={to} to={to} enfants={titre}/>)}{user.role==='admin'&&<Lien to="/admin" enfants="Administration"/>}</nav>
   <div className="hidden items-center gap-2 md:flex"><NavLink to="/profil" className="flex items-center gap-2 rounded-full px-3 py-2 text-sm text-slate-600 hover:bg-slate-100"><span className="grid h-8 w-8 place-items-center rounded-full bg-teal-100 font-semibold text-teal-800">{user.nom?.slice(0,1)?.toUpperCase()}</span><span className="max-w-28 truncate">{user.nom}</span></NavLink><button onClick={deconnecter} className="rounded-full px-3 py-2 text-sm text-slate-500 hover:bg-rose-50 hover:text-rose-700">Déconnexion</button></div>
   <button onClick={()=>setMenu(x=>!x)} aria-expanded={menu} aria-label="Ouvrir ou fermer le menu" className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 text-xl xl:hidden">{menu?'×':'☰'}</button>
  </div><AnimatePresence>{menu&&<motion.nav initial={{height:0,opacity:0}} animate={{height:'auto',opacity:1}} exit={{height:0,opacity:0}} className="overflow-hidden border-t border-slate-100 bg-white px-4 pb-4 xl:hidden"><div className="mx-auto grid max-w-7xl gap-1 pt-3 sm:grid-cols-2">{liens.map(([to,titre])=><Lien key={to} to={to} enfants={titre} onClick={()=>setMenu(false)}/>)}{user.role==='admin'&&<Lien to="/admin" enfants="Administration" onClick={()=>setMenu(false)}/>}<Lien to="/profil" enfants={'Profil · '+user.nom} onClick={()=>setMenu(false)}/><button onClick={deconnecter} className="px-3 py-2 text-left text-sm text-rose-700">Déconnexion</button></div></motion.nav>}</AnimatePresence></header>
  <motion.main key={lieu.pathname} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{duration:.24}} className={assistant?'mx-auto max-w-[1600px] px-3 py-4 sm:px-5 sm:py-6':'mx-auto max-w-[1440px] px-4 py-7 sm:px-7 sm:py-9'}><Outlet/></motion.main>
  {!assistant&&<footer className="relative mt-10 overflow-hidden bg-[#0b1033] text-white"><Skyline className="absolute inset-0 h-full w-full opacity-60" etoiles={false}/><div className="absolute inset-0 bg-gradient-to-t from-[#0b1033] via-[#0b1033]/70 to-transparent"/><div className="relative mx-auto flex max-w-[1440px] flex-col gap-4 px-6 pb-8 pt-28 sm:flex-row sm:items-end sm:justify-between"><Logo clair taille={34}/><p className="max-w-xl text-xs leading-5 text-indigo-200 sm:mr-44">Repères indicatifs calculés sur des données simulées : ni expertise, ni annonce, ni promesse de prix. © 2026 ImmoAI Maroc — projet MLOps.</p></div></footer>}
  {!assistant&&<NavLink to="/assistant" className="copilote-fab fixed bottom-6 right-6 z-50 inline-flex items-center gap-3 rounded-full bg-teal-700 px-5 py-3.5 font-semibold text-white shadow-[0_12px_35px_rgba(13,111,105,.3)] transition hover:-translate-y-1 hover:bg-teal-800"><span className="grid h-8 w-8 place-items-center rounded-full bg-white/15 text-lg">✦</span>Copilote</NavLink>}
 </div>
}
