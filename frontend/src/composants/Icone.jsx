// Jeu d'icones vectorielles coherent (trait 1.8, coins arrondis).
const TRACES = {
  copier: 'M9 9h11v11H9zM5 15V4h11',
  regenerer: 'M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4',
  pouce: 'M7 11v9H4v-9zM7 11l4-7.5a2 2 0 0 1 3.4 1.9L13.5 10h5.6a2 2 0 0 1 2 2.4l-1.3 6A2 2 0 0 1 17.8 20H7',
  telecharger: 'M12 4v11m-5-5 5 5 5-5M4 20h16',
  trombone: 'M20.5 11.5 12 20a5 5 0 0 1-7-7l8.6-8.6a3.4 3.4 0 0 1 4.8 4.8L9.8 17.8a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9',
  flecheBas: 'M12 5v14m-6-6 6 6 6-6',
  panneau: 'M4 4h16v16H4zM9.5 4v16',
  stop: 'M7 7h10v10H7z',
  cloche: 'M6 9a6 6 0 1 1 12 0c0 6 2.5 8 2.5 8h-17S6 15 6 9M10 20.5a2.2 2.2 0 0 0 4 0',
  calendrier: 'M4 6h16v14H4zM4 10h16M8 3v4m8-4v4',
  accueil: 'M3 11.5 12 4l9 7.5M5.5 10v9.5h5v-6h3v6h5V10',
  estimer: 'M4 20h16M6 16V9m4 7V5m4 11v-5m4 5V8',
  budget: 'M3 7h18v12H3zM3 11h18M7 15h3',
  simulateurs: 'M5 4h14v16H5zM8 8h8M8 12h2m3 0h3m-8 4h2m3 0h3',
  marche: 'M9 4 3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5zM9 4v13.5m6-11V20',
  suivi: 'M3 17l5-5 4 4 8-8M15 8h5v5',
  bibliotheque: 'M6 4h12v16l-6-4-6 4z',
  assistant: 'M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z',
  admin: 'M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6zM9 12l2 2 4-4',
  profil: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1.5-4 4.5-6 8-6s6.5 2 8 6',
  sortie: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  menu: 'M4 7h16M4 12h16M4 17h16',
  fermer: 'M6 6l12 12M18 6 6 18',
  plus: 'M12 5v14M5 12h14',
  envoyer: 'M5 12h14M13 6l6 6-6 6',
  corbeille: 'M5 7h14M10 7V4h4v3m-7 0 1 13h8l1-13',
  recherche: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zm9 3-4.5-4.5',
  document: 'M7 3h7l4 4v14H7zM14 3v4h4M9.5 12h6m-6 4h6',
  epingle: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7',
  etoile: 'M12 4l2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z',
  crayon: 'M4 20l4-1 11-11-3-3L5 16zM14 6l3 3',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01',
  points: 'M5 12h.01M12 12h.01M19 12h.01',
  valider: 'M5 12l4 4 10-10',
}

export default function Icone({ nom, taille = 20, className = '' }) {
  return (
    <svg viewBox="0 0 24 24" width={taille} height={taille} fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={TRACES[nom] || TRACES.document} />
    </svg>
  )
}
