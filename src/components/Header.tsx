import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { IconBack } from './Icons'

export function BackButton() {
  const nav = useNavigate()
  return (
    <button className="back" onClick={() => (history.length > 1 ? nav(-1) : nav('/'))}>
      <IconBack /> Retour
    </button>
  )
}

export default function Header({ title, sub, right, back }: { title: string; sub?: ReactNode; right?: ReactNode; back?: boolean }) {
  return (
    <>
      {back && <BackButton />}
      <div className="header">
        <div className="grow">
          <h1>{title}</h1>
          {sub && <div className="sub">{sub}</div>}
        </div>
        {right}
      </div>
    </>
  )
}
