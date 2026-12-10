export const API = import.meta.env.VITE_API_URL || 'http://localhost:8010'
const CLE = 'immo_jeton'

export const jeton = () => sessionStorage.getItem(CLE)
export const memoriserJeton = (t) =>
  t ? sessionStorage.setItem(CLE, t) : sessionStorage.removeItem(CLE)

export class ErreurApi extends Error {
  constructor(statut, message) {
    super(message)
    this.statut = statut
  }
}

function messageErreur(corps) {
  if (!corps) return 'Erreur inconnue'
  if (typeof corps.detail === 'string') return corps.detail
  if (Array.isArray(corps.detail))
    return corps.detail.map((d) => (d.loc || []).slice(1).join('.') + ' : ' + d.msg).join(' ; ')
  return 'Erreur inconnue'
}

export async function appel(chemin, { methode = 'GET', corps, auth = true } = {}) {
  const entetes = {}
  if (corps) entetes['Content-Type'] = 'application/json'
  if (auth && jeton()) entetes.Authorization = 'Bearer ' + jeton()
  let r
  try {
    r = await fetch(API + chemin, {
      method: methode,
      headers: entetes,
      body: corps ? JSON.stringify(corps) : undefined,
    })
  } catch {
    throw new ErreurApi(0, "Serveur injoignable. Vérifiez que l'API est démarrée.")
  }
  if (r.status === 204) return null
  let data = null
  try {
    data = await r.json()
  } catch {
    data = null
  }
  if (r.status === 401 && auth && jeton()) {
    memoriserJeton(null)
    window.dispatchEvent(new Event('immo:expire'))
  }
  if (!r.ok) throw new ErreurApi(r.status, messageErreur(data))
  return data
}