import { HashRouter, Route, Routes } from 'react-router-dom'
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
import Tennis from './screens/Tennis'
import ImportSki from './screens/ImportSki'
import { ErrorBoundary, GlobalErrors } from './components/ErrorReport'
import { ConfirmProvider } from './components/Confirm'

// HashRouter : fonctionne sur n'importe quel hébergeur statique (GitHub Pages compris) sans réécriture d'URL.
export default function App() {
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
          <Route path="/tennis" element={<Tennis />} />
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
