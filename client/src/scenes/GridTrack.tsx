import { motion, useReducedMotion } from 'motion/react'
import type { Step } from './types'

/*
  The table that GridScene and DPTableScene both draw, the way ArrayTrack serves
  the two linear renderers. They differ only in whether row and column indices
  are labelled, which matters for a DP table — "dp[i][j] depends on dp[i-1][j]"
  is unreadable without the axes — and is noise on a matrix of characters.
*/

const POINTER_COLORS = ['text-pointer-a', 'text-pointer-b', 'text-pointer-c'] as const

export function GridTrack({
  data,
  columns,
  step,
  showAxes,
}: {
  data: string[]
  columns: number
  step: Step
  showAxes: boolean
}) {
  const reduceMotion = useReducedMotion()
  const transition = reduceMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 500, damping: 40 }

  // The validator guarantees columns is at least 1 for these scene types, but a
  // hand written scene file reaches the renderer without passing through it.
  const width = Math.max(1, columns)
  const rows = Math.ceil(data.length / width)

  const colorOf = new Map(step.pointers.map((p, i) => [p.name, POINTER_COLORS[i % 3]]))

  return (
    <div className="overflow-x-auto pb-1">
      <div className="flex justify-center">
        <div className="inline-flex flex-col gap-1">
          {showAxes && (
            <div className="flex gap-1 pl-6">
              {Array.from({ length: width }, (_, column) => (
                <span
                  key={column}
                  className="w-11 text-center font-mono text-[0.625rem] text-ink-faint"
                >
                  {column}
                </span>
              ))}
            </div>
          )}

          {Array.from({ length: rows }, (_, row) => (
            <div key={row} className="flex items-center gap-1">
              {showAxes && (
                <span className="w-5 text-right font-mono text-[0.625rem] text-ink-faint">
                  {row}
                </span>
              )}

              {Array.from({ length: width }, (_, column) => {
                const index = row * width + column

                // A ragged last row is legal: the author wrote as many values as
                // the algorithm fills, and padding it with blanks reads better
                // than shifting the grid.
                if (index >= data.length) {
                  return <div key={column} className="h-11 w-11" />
                }

                const highlighted = step.highlight.includes(index)
                const pointers = step.pointers.filter((p) => p.index === index)

                return (
                  <motion.div
                    key={column}
                    animate={{
                      backgroundColor: highlighted
                        ? 'var(--color-cell-active)'
                        : 'var(--color-cell)',
                    }}
                    transition={transition}
                    className="relative flex h-11 w-11 items-center justify-center rounded-md border border-line"
                  >
                    <span
                      className={`font-mono text-sm ${
                        highlighted ? 'font-semibold text-surface-sunken' : 'text-ink'
                      }`}
                    >
                      {data[index]}
                    </span>

                    {/* Pointers sit inside the cell rather than beneath it: a
                        grid has no free row underneath, and a cursor on a
                        matrix is naturally read as being in the square. */}
                    {pointers.length > 0 && (
                      <span className="absolute -top-1 -right-1 flex gap-0.5">
                        {pointers.map((pointer) => (
                          <motion.span
                            key={pointer.name}
                            layoutId={`grid-pointer-${pointer.name}`}
                            className={`rounded bg-surface-sunken px-1 font-mono text-[0.625rem] font-semibold ${
                              colorOf.get(pointer.name) ?? 'text-ink'
                            }`}
                          >
                            {pointer.name}
                          </motion.span>
                        ))}
                      </span>
                    )}
                  </motion.div>
                )
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
