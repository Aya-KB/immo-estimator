// Ligne 7 du plan de tests : depasser la limite de debit de l'API (30 estimations/min/compte).
import { DEMO_EMAIL, DEMO_MOT_DE_PASSE, TEMOIN } from './src/config.js';
import { estimate, login } from './src/service.js';

const jeton = await login(DEMO_EMAIL, DEMO_MOT_DE_PASSE);
for (let i = 1; i <= 40; i += 1) {
  try {
    await estimate(jeton, TEMOIN);
  } catch (e) {
    console.log(`appel ${i} -> code=${e.code} statut=${e.statut} message="${e.message}" ref=${e.requestId}`);
    process.exit(0);
  }
}
console.log('aucun 429 en 40 appels');
