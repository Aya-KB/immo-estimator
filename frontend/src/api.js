export const API = import.meta.env.VITE_API_URL || '/api'
const CLE = 'immo_jeton'

export const jeton = () => sessionStorage.getItem(CLE)
export const memoriserJeton = (t) =>
  t ? sessionStorage.setItem(CLE, t) : sessionStorage.removeItem(CLE)

export class ErreurApi extends Error {
  constructor(statut, message, requestId = null) {
    super(requestId ? `${message} (référence ${requestId})` : message)
    this.statut = statut
    this.requestId = requestId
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
  if (!r.ok) throw new ErreurApi(r.status, messageErreur(data), r.headers.get('X-Request-ID'))
  return data
}

export async function telechargerFichier(chemin, nom) {
  let r
  try {
    r = await fetch(API + chemin, {
      headers: jeton() ? { Authorization: 'Bearer ' + jeton() } : {},
    })
  } catch {
    throw new ErreurApi(0, "Serveur injoignable. Vérifiez que l'API est démarrée.")
  }
  if (!r.ok) {
    let detail = null
    try { detail = await r.json() } catch { detail = null }
    if (r.status === 401 && jeton()) {
      memoriserJeton(null)
      window.dispatchEvent(new Event('immo:expire'))
    }
    throw new ErreurApi(r.status, messageErreur(detail), r.headers.get('X-Request-ID'))
  }
  const url = URL.createObjectURL(await r.blob())
  const lien = document.createElement('a')
  lien.href = url
  lien.download = nom
  document.body.appendChild(lien)
  lien.click()
  lien.remove()
  URL.revokeObjectURL(url)
}
