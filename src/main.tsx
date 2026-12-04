import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './styles.css'
import App from './App'
import { requestPersistence } from './data/db'
import { mergeDuplicateExercises } from './data/repo'

requestPersistence()
// Nettoie les doublons d'exercices créés avant le correctif
mergeDuplicateExercises().catch(console.error)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
