// Configuration de l'application mobile ImmoAI Maroc (TP11).
//
// API_URL : sur le web (Expo, port 8081) et l'emulateur iOS, localhost fonctionne.
// Sur un telephone reel ou l'emulateur Android, remplacer par l'IP du PC
// (ex. http://192.168.1.20:8200) ou http://10.0.2.2:8200 (emulateur Android).
export const API_URL = 'http://localhost:8200';

// Identifiants de DEMONSTRATION d'un compte de TEST cree sur l'API locale.
// Ce ne sont PAS des secrets : ils sont visibles dans le paquet de l'application
// (tout ce qui est embarque dans une appli mobile est lisible). En production,
// l'utilisateur saisit ses propres identifiants et le jeton est stocke de facon
// sure (expo-secure-store), jamais une cle d'administration dans le code.
export const DEMO_EMAIL = 'demo.mobile@example.com';
export const DEMO_MOT_DE_PASSE = 'DemoMobile-2026';

// Delai maximal d'attente d'une reponse (ms).
export const DELAI_MS = 8000;

export const VILLES = ['Casablanca', 'Rabat', 'Marrakech', 'Tanger', 'Agadir',
  'Fes', 'Oujda', 'Kenitra', 'Meknes', 'El Jadida'];
export const TYPES = ['appartement', 'maison', 'studio', 'villa', 'riad'];

// Bien de reference (dossier temoin)
export const TEMOIN = {
  ville: 'Casablanca', type_bien: 'appartement', surface: 95, chambres: 3,
  score_quartier: 7, age: 10, etage: 3, jardin: 0, parking: 1, piscine: 0,
};
