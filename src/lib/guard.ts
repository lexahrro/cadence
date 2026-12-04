/**
 * Fait échouer une action qui ne répond pas au lieu de laisser l'écran figé :
 * l'erreur est affichée (voir GlobalErrors) avec un bouton Recharger.
 */
export function guard<T>(p: Promise<T>, label: string, ms = 5000): Promise<T> {
  let t: ReturnType<typeof setTimeout>
  return Promise.race([
    p,
    new Promise<never>((_, reject) => {
      t = setTimeout(() => reject(new Error(`La base de données ne répond pas (${label}, ${ms / 1000} s).`)), ms)
    }),
  ]).finally(() => clearTimeout(t))
}
