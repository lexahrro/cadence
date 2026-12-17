import { NavLink } from 'react-router-dom'
import { IconCal, IconHome, IconStats } from './Icons'

export default function TabBar() {
  return (
    <div className="tabs">
      <nav>
        <NavLink to="/" end><IconHome />Accueil</NavLink>
        <NavLink to="/calendar"><IconCal />Calendrier</NavLink>
        <NavLink to="/stats"><IconStats />Stats</NavLink>
      </nav>
    </div>
  )
}
