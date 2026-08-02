import type { Difficulty } from '../api/types'

// Colour is a secondary signal here. The word itself is always present, so
// this stays readable without relying on colour discrimination.
const styles: Record<Difficulty, string> = {
  easy: 'text-cell-found border-cell-found/40 bg-cell-found/10',
  medium: 'text-cell-active border-cell-active/40 bg-cell-active/10',
  hard: 'text-pointer-b border-pointer-b/40 bg-pointer-b/10',
}

export function DifficultyBadge({ difficulty }: { difficulty: Difficulty }) {
  return (
    <span
      className={`inline-block rounded-full border px-2 py-0.5 text-xs font-medium capitalize ${styles[difficulty]}`}
    >
      {difficulty}
    </span>
  )
}
