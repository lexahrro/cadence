import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './styles.css'
import App from './App'
import { requestPersistence } from './data/db'
import { categorizeExercises, mergeDuplicateExercises, seedCatalogExercises } from './data/repo'
import { startAutoSync } from './data/sync'
import { registerSW } from 'virtual:pwa-register'

// Mise à jour : nouvelle version appliquée dès qu'elle est prête (rechargement automatique).
// On revérifie à chaque retour sur l'app, utile pour une PWA installée qui reste ouverte en arrière-plan.
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return
    const check = () => document.visibilityState === 'visible' && navigator.onLine && reg.update().catch(() => {})
    document.addEventListener('visibilitychange', check)
    setInterval(check, 60 * 60 * 1000)
  },
})

requestPersistence()
// Nettoie les doublons d'exercices créés avant le correctif, classe, puis ajoute une fois la liste d'exercices
mergeDuplicateExercises().then(categorizeExercises).then(seedCatalogExercises).catch(console.error)
// Sauvegarde en ligne automatique (sans effet tant qu'on n'est pas connecté)
startAutoSync()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
