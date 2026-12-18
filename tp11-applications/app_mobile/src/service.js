// Couche service : seul fichier qui parle a l'API ImmoAI (aucun code d'ecran ici).
// Utilisable par App.js (React Native) ET par essai.mjs (Node, sans ecran).
import { API_URL, DELAI_MS } from './config.js';

export class ErreurService extends Error {
  constructor(message, { code, statut = null, requestId = null } = {}) {
    super(message);
    this.code = code;          // 'auth' | 'donnees' | 'debit' | 'reseau' | 'delai' | 'serveur'
    this.statut = statut;
    this.requestId = requestId;
  }
}

function messagePourStatut(statut) {
  if (statut === 401) return ['auth', 'Session invalide ou identifiants incorrects. Reconnectez-vous.'];
  if (statut === 422) return ['donnees', 'Donnees refusees : verifiez les valeurs saisies (surface 10-2000 m2, etc.).'];
  if (statut === 429) return ['debit', 'Trop de demandes. Patientez une minute puis reessayez.'];
  return ['serveur', `Le service a rencontre un probleme (HTTP ${statut}). Reessayez plus tard.`];
}

async function appeler(chemin, { corps, jeton, delaiMs = DELAI_MS, apiUrl = API_URL } = {}) {
  const controleur = new AbortController();
  const minuteur = setTimeout(() => controleur.abort(), delaiMs);
  let reponse;
  try {
    reponse = await fetch(`${apiUrl}${chemin}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}),
      },
      body: JSON.stringify(corps),
      signal: controleur.signal,
    });
  } catch (e) {
    if (e.name === 'AbortError') {
      throw new ErreurService(`Le service ne repond pas (delai de ${delaiMs / 1000} s depasse).`, { code: 'delai' });
    }
    throw new ErreurService('Service injoignable : verifiez votre connexion ou que l\'API est demarree.', { code: 'reseau' });
  } finally {
    clearTimeout(minuteur);
  }
  const requestId = reponse.headers.get('X-Request-ID');
  if (!reponse.ok) {
    const [code, message] = messagePourStatut(reponse.status);
    throw new ErreurService(message, { code, statut: reponse.status, requestId });
  }
  return { donnees: await reponse.json(), requestId };
}

export async function login(email, motDePasse, options = {}) {
  const { donnees } = await appeler('/auth/login', { ...options, corps: { email, mot_de_passe: motDePasse } });
  return donnees.access_token;
}

export async function estimate(jeton, bien, options = {}) {
  const { donnees, requestId } = await appeler('/v1/estimate', { ...options, jeton, corps: bien });
  return { ...donnees, requestId };
}
