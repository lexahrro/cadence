import { useSyncExternalStore, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import Header from '../components/Header'
import { BUILD } from '../components/ErrorReport'
import { useExercises, useNutrition, useTemplates } from '../data/hooks'
import { getBjConfig } from '../lib/ballejaune'
import { getSyncState, isAdmin, isBjOwner, subscribeSync } from '../data/sync'
import { IconChev, IconList, IconSport, IconTransfer, IconUser, IconUsers } from '../components/Icons'

function Item({ to, icon, title, sub, count }: { to: string; icon: ReactNode; title: string; sub: string; count?: number }) {
  return (
    <Link to={to} className="set-item">
      {icon}
      <span className="grow">
        <span className="t">{title}</span>
        <span className="s">{sub}</span>
      </span>
      {count !== undefined && <span className="n">{count}</span>}
      <IconChev />
    </Link>
  )
}

export default function Settings() {
  const s = useSyncExternalStore(subscribeSync, getSyncState)
  const exercises = useExercises()
  const templates = useTemplates()
  const profile = useNutrition()
  const who = s.firstName || s.email || 'Compte'
  const status = s.email === null ? 'Session expirée' : s.error ? 'Erreur de synchro' : 'Synchronisé'
  const bjOk = !!getBjConfig().url

  return (
    <>
      <Header title="Réglages" back />

      <div className="set-group">
        <Item to="/settings/account" title="Compte" sub={`${who} · ${status}`}
          icon={<span className="set-ico avatar">{who.charAt(0).toUpperCase()}</span>} />
        <Item to="/settings/profile" title="Profil" sub={profile === null ? 'À compléter' : 'Naissance, sexe, taille, masse grasse'}
          icon={<span className="set-ico"><IconUser /></span>} />
        {isAdmin() && (
          <Item to="/settings/users" title="Utilisateurs" sub="Créer un compte, mot de passe oublié"
            icon={<span className="set-ico"><IconUsers /></span>} />
        )}
      </div>

      <div className="set-group">
        <Item to="/settings/files" title="Import / export" sub="Sauvegarde dans un fichier"
          icon={<span className="set-ico"><IconTransfer /></span>} />
        {isBjOwner() && (
          <Item to="/settings/ballejaune" title="Balle Jaune" sub={bjOk ? 'Relais configuré' : 'Relais à configurer'}
            icon={<span className="set-ico tennis"><IconSport sport="tennis" /></span>} />
        )}
      </div>

      <h2 className="section">Muscu</h2>
      <div className="set-group">
        <Item to="/settings/exercises" title="Exercices" sub="Catégories, poids de corps" count={exercises?.length}
          icon={<span className="set-ico workout"><IconSport sport="workout" /></span>} />
        <Item to="/templates" title="Modèles" sub="Séances types à démarrer" count={templates?.length}
          icon={<span className="set-ico workout"><IconList /></span>} />
      </div>

      <div className="muted small" style={{ marginTop: 28, textAlign: 'center' }}>Cadence · Version {BUILD}</div>
    </>
  )
}
