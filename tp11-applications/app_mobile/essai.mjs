// Teste la couche service SANS ecran (Node >= 18), 5 situations reelles.
// Prerequis : API sur 8200 (compte demo cree), rien sur 8299, `python muet.py` sur 8998.
import { DEMO_EMAIL, DEMO_MOT_DE_PASSE, TEMOIN } from './src/config.js';
import { ErreurService, estimate, login } from './src/service.js';

async function cas(nom, fn) {
  const t0 = Date.now();
  try {
    const r = await fn();
    console.log(`[OK ] ${nom} -> ${r} (${Date.now() - t0} ms)`);
  } catch (e) {
    const detail = e instanceof ErreurService
      ? `code=${e.code} statut=${e.statut} message="${e.message}"${e.requestId ? ` ref=${e.requestId}` : ''}`
      : `ERREUR INATTENDUE ${e}`;
    console.log(`[ERR] ${nom} -> ${detail} (${Date.now() - t0} ms)`);
  }
}

const jeton = await login(DEMO_EMAIL, DEMO_MOT_DE_PASSE);

await cas('1 temoin', async () => {
  const r = await estimate(jeton, TEMOIN);
  return `prix=${r.prix} ${r.devise} [${r.bas}-${r.haut}] modele="${r.version_modele}" X-Request-ID=${r.requestId}`;
});
await cas('2 surface -5', () => estimate(jeton, { ...TEMOIN, surface: -5 }));
await cas('3a mauvais mot de passe', () => login(DEMO_EMAIL, 'mauvais-mot-de-passe'));
await cas('3b jeton invalide', () => estimate('jeton.invalide.xyz', TEMOIN));
await cas('4 API arretee (8299)', () => estimate(jeton, TEMOIN, { apiUrl: 'http://localhost:8299' }));
await cas('5 API muette (8998, delai 3 s)', () => estimate(jeton, TEMOIN, { apiUrl: 'http://localhost:8998', delaiMs: 3000 }));
