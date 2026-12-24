import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import TabBar from './components/TabBar'
import Home from './screens/Home'
import Workout from './screens/Workout'
import LogForm from './screens/LogForm'
import SessionView from './screens/SessionView'
import Calendar from './screens/Calendar'
import Stats from './screens/Stats'
import Templates from './screens/Templates'
import TemplateEdit from './screens/TemplateEdit'
import Settings from './screens/Settings'
import SettingsAccount from './screens/settings/Account'
import SettingsFiles from './screens/settings/Files'
import SettingsBalleJaune from './screens/settings/BalleJaune'
import SettingsExercises from './screens/settings/Exercises'
import SettingsUsers from './screens/settings/Users'
import Tennis from './screens/Tennis'
import Nutrition from './screens/Nutrition'
import NutritionProfile from './screens/NutritionProfile'
import FoodAdd from './screens/FoodAdd'
import Recipes from './screens/Recipes'
import RecipeView from './screens/RecipeView'
import RecipeEdit from './screens/RecipeEdit'
import ImportSki from './screens/ImportSki'
import { ErrorBoundary, GlobalErrors } from './components/ErrorReport'
import { ConfirmProvider } from './components/Confirm'
import { useSyncExternalStore } from 'react'
import { getSyncState, isAdmin, isBjOwner, subscribeSync } from './data/sync'
import Login from './screens/Login'

// HashRouter : fonctionne sur n'importe quel hébergeur statique (GitHub Pages compris) sans réécriture d'URL.
export default function App() {
  const sync = useSyncExternalStore(subscribeSync, getSyncState)
  // Aucun compte sur cet appareil : écran de connexion (attente le temps de vérifier une session existante).
  if (!sync.owner) {
    return (
      <ConfirmProvider>
        <div className="app">
          <GlobalErrors />
          {sync.email === null ? <Login /> : <div className="muted small" style={{ paddingTop: '40vh', textAlign: 'center' }}>Chargement…</div>}
        </div>
      </ConfirmProvider>
    )
  }
  return (
    <HashRouter>
      <ConfirmProvider>
      <div className="app">
        <GlobalErrors />
        <ErrorBoundary>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/workout" element={<Workout />} />
          <Route path="/log/:sport" element={<LogForm />} />
          <Route path="/session/:id" element={<SessionView />} />
          <Route path="/calendar" element={<Calendar />} />
          <Route path="/stats" element={<Stats />} />
          <Route path="/templates" element={<Templates />} />
          <Route path="/templates/:id" element={<TemplateEdit />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/settings/account" element={<SettingsAccount />} />
          <Route path="/settings/files" element={<SettingsFiles />} />
          <Route path="/settings/ballejaune" element={isBjOwner() ? <SettingsBalleJaune /> : <Navigate to="/settings" replace />} />
          <Route path="/settings/users" element={isAdmin() ? <SettingsUsers /> : <Navigate to="/settings" replace />} />
          <Route path="/settings/exercises" element={<SettingsExercises />} />
          <Route path="/tennis" element={isBjOwner() ? <Tennis /> : <Navigate to="/log/tennis" replace />} />
          <Route path="/nutrition" element={<Nutrition />} />
          <Route path="/nutrition/add" element={<FoodAdd />} />
          <Route path="/nutrition/recipes" element={<Recipes />} />
          <Route path="/nutrition/recipes/:id" element={<RecipeView />} />
          <Route path="/nutrition/recipes/:id/edit" element={<RecipeEdit />} />
          <Route path="/nutrition/profile" element={<NutritionProfile part="plan" />} />
          <Route path="/settings/profile" element={<NutritionProfile part="body" />} />
          <Route path="/import-ski" element={<ImportSki />} />
          <Route path="*" element={<Home />} />
        </Routes>
        </ErrorBoundary>
      </div>
      <TabBar />
      </ConfirmProvider>
    </HashRouter>
  )
}
