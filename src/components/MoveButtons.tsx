/** Flèches ↑/↓ pour réordonner un bloc (même système que l'éditeur de modèles). */
export type Reorder = { up?: () => void; down?: () => void }

export default function MoveButtons({ up, down }: Reorder) {
  return (
    <div className="move-btns">
      <button className="icon-btn" disabled={!up} onClick={up} aria-label="Monter">↑</button>
      <button className="icon-btn" disabled={!down} onClick={down} aria-label="Descendre">↓</button>
    </div>
  )
}
