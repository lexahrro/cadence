import { useRef, type ReactNode } from 'react'

export default function Sheet({ title, onClose, children, className = '' }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  // Ne ferme que si le geste a commencé ET fini sur le fond : quand le clavier se ferme,
  // la feuille rétrécit et un tap destiné à un bouton pouvait tomber sur le fond.
  const downOnBg = useRef(false)
  return (
    <div
      className="sheet-bg"
      onPointerDown={(e) => (downOnBg.current = e.target === e.currentTarget)}
      onClick={(e) => {
        if (downOnBg.current && e.target === e.currentTarget) onClose()
        downOnBg.current = false
      }}
    >
      <div className={`sheet ${className}`}>
        <h3>{title}</h3>
        {children}
      </div>
    </div>
  )
}
