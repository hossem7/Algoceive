import { motion, useReducedMotion } from 'motion/react'
import { cellsOf, type SceneRendererProps, type StackScene as StackSceneData } from './types'

/**
 * A stack, drawn bottom up with the top marked.
 *
 * Vertical rather than horizontal on purpose. A stack drawn as a row is just an
 * array with extra rules, and the reader has to be told which end is the top;
 * drawn as a pile, the growth direction is the picture. Index 0 of `cells` is
 * the bottom, so the last entry is the top — the same order a language's stack
 * type enumerates in.
 *
 * Contents come from the step, because push and pop are the entire subject.
 */
export function StackScene({ scene, step }: SceneRendererProps<StackSceneData>) {
  const reduceMotion = useReducedMotion()
  const transition = reduceMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 500, damping: 40 }

  const cells = cellsOf(scene, step)
  const topIndex = cells.length - 1

  return (
    <div className="flex justify-center py-2">
      <div className="flex flex-col items-center gap-2">
        <span className="font-mono text-[0.625rem] tracking-wide text-ink-faint uppercase">
          {cells.length === 0 ? 'empty' : 'top'}
        </span>

        {/* Reversed so the last entry draws at the top of the pile while index 0
            stays the bottom, which is the order the data is written in. */}
        <div className="flex min-h-11 flex-col-reverse justify-end gap-1">
          {cells.map((value, index) => (
            <motion.div
              key={index}
              // layout plus a stable key is what makes the pile settle downward
              // when an entry pops rather than the whole column redrawing.
              layout
              initial={reduceMotion ? false : { opacity: 0, y: -12 }}
              animate={{
                opacity: 1,
                y: 0,
                backgroundColor: step.highlight.includes(index)
                  ? 'var(--color-cell-active)'
                  : index === topIndex
                    ? 'var(--color-window)'
                    : 'var(--color-cell)',
              }}
              transition={transition}
              className="flex h-11 min-w-24 items-center justify-center rounded-md border border-line px-3"
            >
              <span
                className={`font-mono text-sm ${
                  step.highlight.includes(index) ? 'font-semibold text-surface-sunken' : 'text-ink'
                }`}
              >
                {value}
              </span>
            </motion.div>
          ))}
        </div>

        {/* A floor, so an empty stack still reads as a container rather than as
            nothing having rendered. */}
        <div className="h-0.5 w-28 rounded-full bg-line" />
        <span className="font-mono text-[0.625rem] text-ink-faint">
          {cells.length} item{cells.length === 1 ? '' : 's'}
        </span>
      </div>
    </div>
  )
}
