import { useState } from 'react'
import Header from '../../components/Header'
import { getBjConfig, setBjConfig } from '../../lib/ballejaune'

export default function SettingsBalleJaune() {
  const [bj, setBj] = useState(getBjConfig)
  const [bjSaved, setBjSaved] = useState(false)
  return (
    <>
      <Header title="Balle Jaune" back />
      <div className="card">
        <label className="field">
          <span>Adresse du relais</span>
          <input className="input" inputMode="url" placeholder="https://….supabase.co/functions/v1/ballejaune-slots" value={bj.url} onChange={(e) => { setBj({ ...bj, url: e.target.value }); setBjSaved(false) }} />
        </label>
        <label className="field">
          <span>Clé Cadence</span>
          <input className="input" type="password" autoComplete="off" value={bj.key} onChange={(e) => { setBj({ ...bj, key: e.target.value }); setBjSaved(false) }} />
        </label>
        <button className="btn block" style={{ marginTop: 14 }} onClick={() => { setBjConfig(bj); setBjSaved(true) }}>{bjSaved ? 'Enregistré' : 'Enregistrer'}</button>
        <p className="muted small" style={{ marginBottom: 0 }}>Gardés sur cet appareil uniquement, jamais exportés. Tes identifiants Balle Jaune restent dans le relais.</p>
      </div>
    </>
  )
}
