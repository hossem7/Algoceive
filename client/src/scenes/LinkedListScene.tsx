import { motion, useReducedMotion } from 'motion/react'
import {
  cellsOf,
  type LinkedListScene as LinkedListSceneData,
  type SceneRendererProps,
} from './types'

/** Cycled in order so the first pointer is always the same colour. */
const POINTER_COLORS = ['text-pointer-a', 'text-pointer-b', 'text-pointer-c'] as const

/**
 * Nodes in a row joined by arrows, ending in null.
 *
 * No edge list: a linked list's order is the order of `cells`, and asking for
 * edges would let a scene describe a shape the renderer cannot draw. Reversal
 * is animated by restating `cells` in the new order each frame rather than by
 * redirecting arrows, which keeps the schema flat and the picture honest.
 *
 * The null terminator is drawn rather than implied, because "what does the last
 * node point at" is the question reversal bugs are usually hiding in.
 */
export function LinkedListScene({ scene, step }: SceneRendererProps<LinkedListSceneData>) {
  const reduceMotion = useReducedMotion()
  const transition = reduceMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 500, damping: 40 }

  const cells = cellsOf(scene, step)
  const colorOf = new Map(step.pointers.map((p, i) => [p.name, POINTER_COLORS[i % 3]]))
  const pointersAt = (index: number) => step.pointers.filter((p) => p.index === index)
  const pointerRows = Math.max(1, ...cells.map((_, i) => pointersAt(i).length), pointersAt(cells.length).length)

  return (
    <div className="overflow-x-auto pb-1">
      <div className="flex items-start justify-center gap-1">
        {cells.map((value, index) => (
          <div key={index} className="flex items-start">
            <div className="flex flex-col items-center">
              <motion.div
                animate={{
                  backgroundColor: step.highlight.includes(index)
                    ? 'var(--color-cell-active)'
                    : 'var(--color-cell)',
                }}
                transition={transition}
                className="flex h-11 min-w-11 items-center justify-center rounded-md border border-line px-3"
              >
                <span
                  className={`font-mono text-sm ${
                    step.highlight.includes(index)
                      ? 'font-semibold text-surface-sunken'
                      : 'text-ink'
                  }`}
                >
                  {value}
                </span>
              </motion.div>
              <PointerStack pointers={pointersAt(index)} colorOf={colorOf} rows={pointerRows} />
            </div>

            <Arrow />
          </div>
        ))}

        {/* The terminator, and the slot a pointer walked off the end lands in. */}
        <div className="flex flex-col items-center">
          <div className="flex h-11 items-center px-1">
            <span className="font-mono text-xs text-ink-faint">null</span>
          </div>
          <PointerStack pointers={pointersAt(cells.length)} colorOf={colorOf} rows={pointerRows} />
        </div>
      </div>
    </div>
  )
}

function Arrow() {
  return (
    <div className="flex h-11 items-center px-1">
      <svg viewBox="0 0 24 8" className="h-2 w-6 text-line" aria-hidden="true">
        <path d="M0 4h20M16 1l4 3-4 3" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    </div>
  )
}

function PointerStack({
  pointers,
  colorOf,
  rows,
}: {
  pointers: { name: string; index: number }[]
  colorOf: Map<string, string>
  rows: number
}) {
  return (
    <div className="mt-1 flex flex-col items-center" style={{ minHeight: `${rows * 1.125}rem` }}>
      {pointers.map((pointer) => (
        // layoutId is what slides a pointer from one node to the next as the
        // list is rewired, instead of it vanishing here and appearing there.
        <motion.span
          key={pointer.name}
          layoutId={`ll-pointer-${pointer.name}`}
          className={`font-mono text-xs leading-[1.125rem] font-semibold ${colorOf.get(pointer.name) ?? 'text-ink'}`}
        >
          {pointer.name}
        </motion.span>
      ))}
    </div>
  )
}
