import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { appel, jeton, memoriserJeton } from './api.js'

const Ctx = createContext(null)
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [pret, setPret] = useState(false)

  const deconnecter = useCallback(() => {
    memoriserJeton(null)
    setUser(null)
  }, [])

  useEffect(() => {
    const expire = () => setUser(null)
    window.addEventListener('immo:expire', expire)
    if (!jeton()) {
      setPret(true)
    } else {
      appel('/auth/me')
        .then(setUser)
        .catch(() => memoriserJeton(null))
        .finally(() => setPret(true))
    }
    return () => window.removeEventListener('immo:expire', expire)
  }, [])

  async function connecter(email, motDePasse) {
    const r = await appel('/auth/login', {
      methode: 'POST',
      auth: false,
      corps: { email, mot_de_passe: motDePasse },
    })
    memoriserJeton(r.access_token)
    setUser(await appel('/auth/me'))
  }

  async function inscrire(email, nom, motDePasse) {
    await appel('/auth/register', {
      methode: 'POST',
      auth: false,
      corps: { email, nom, mot_de_passe: motDePasse },
    })
    await connecter(email, motDePasse)
  }

  async function modifierProfil(corps) {
    const profil = await appel('/auth/me', { methode: 'PATCH', corps })
    setUser(profil)
    return profil
  }

  return (
    <Ctx.Provider value={{ user, pret, connecter, inscrire, deconnecter, modifierProfil }}>
      {children}
    </Ctx.Provider>
  )
}
