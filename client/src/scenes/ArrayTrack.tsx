import { motion, useReducedMotion } from 'motion/react'
import type { Step } from './types'

/*
  The row of cells that ArrayScene and SlidingWindowScene both draw. They differ
  only in whether the window span is shaded, so the drawing lives here once and
  each renderer is a thin wrapper. When a third linear renderer arrives it
  should join them here rather than copying this file.
*/

/** Cycled in order so the first pointer is always the same colour. */
const POINTER_COLORS = ['text-pointer-a', 'text-pointer-b', 'text-pointer-c'] as const

/**
 * Pointers can sit one before the start or one past the end, both of which are
 * states real two pointer code passes through. Those get their own narrow
 * columns at either end so the row does not shift when a pointer walks off.
 */
const BEFORE_START = -1

export function ArrayTrack({
  data,
  step,
  showWindow,
}: {
  data: string[]
  step: Step
  showWindow: boolean
}) {
  const reduceMotion = useReducedMotion()
  const transition = reduceMotion ? { duration: 0 } : { type: 'spring' as const, stiffness: 500, damping: 40 }

  const colorOf = new Map(step.pointers.map((pointer, index) => [pointer.name, POINTER_COLORS[index % 3]]))
  const pointersAt = (index: number) => step.pointers.filter((pointer) => pointer.index === index)

  const hasWindow = showWindow && step.windowStart >= 0 && step.windowEnd >= 0
  const inWindow = (index: number) => hasWindow && index >= step.windowStart && index <= step.windowEnd

  // Reserve room for the tallest pointer stack so the row does not jump as
  // pointers converge onto one cell.
  const pointerRows = Math.max(1, ...data.map((_, index) => pointersAt(index).length))

  return (
    <div className="overflow-x-auto pb-1">
      <div className="flex items-start justify-center gap-1">
        <EdgeColumn
          pointers={pointersAt(BEFORE_START)}
          colorOf={colorOf}
          rows={pointerRows}
          transition={transition}
        />

        {data.map((value, index) => (
          <div key={index} className="flex flex-col items-center">
            <Cell
              value={value}
              highlighted={step.highlight.includes(index)}
              windowed={inWindow(index)}
              dimmed={hasWindow && !inWindow(index)}
              transition={transition}
            />
            <span className="mt-1 font-mono text-[0.625rem] text-ink-faint">{index}</span>
            <PointerStack
              pointers={pointersAt(index)}
              colorOf={colorOf}
              rows={pointerRows}
              transition={transition}
            />
          </div>
        ))}

        <EdgeColumn
          pointers={pointersAt(data.length)}
          colorOf={colorOf}
          rows={pointerRows}
          transition={transition}
        />
      </div>
    </div>
  )
}

type Transition = { duration: number } | { type: 'spring'; stiffness: number; damping: number }

function Cell({
  value,
  highlighted,
  windowed,
  dimmed,
  transition,
}: {
  value: string
  highlighted: boolean
  windowed: boolean
  dimmed: boolean
  transition: Transition
}) {
  // Highlight wins over window shading: it marks the cell the caption is
  // talking about, which is the more specific claim.
  const background = highlighted
    ? 'var(--color-cell-active)'
    : windowed
      ? 'var(--color-window)'
      : dimmed
        ? 'var(--color-cell-excluded)'
        : 'var(--color-cell)'

  return (
    <motion.div
      animate={{ backgroundColor: background, opacity: dimmed ? 0.55 : 1 }}
      transition={transition}
      className="flex h-11 min-w-11 items-center justify-center rounded-md border border-line px-2"
    >
      {/* The label sits above the animated background rather than inside the
          animated colour, so text contrast never tweens through a bad value. */}
      <span
        className={`font-mono text-sm ${highlighted ? 'font-semibold text-surface-sunken' : 'text-ink'}`}
      >
        {value}
      </span>
    </motion.div>
  )
}

function PointerStack({
  pointers,
  colorOf,
  rows,
  transition,
}: {
  pointers: { name: string; index: number }[]
  colorOf: Map<string, string>
  rows: number
  transition: Transition
}) {
  return (
    <div className="mt-0.5 flex flex-col items-center" style={{ minHeight: `${rows * 1.125}rem` }}>
      {pointers.map((pointer) => (
        // layoutId is what makes a pointer slide from one cell to the next
        // instead of disappearing here and reappearing there. It is keyed on
        // the pointer's name, so it survives across steps.
        <motion.span
          key={pointer.name}
          layoutId={`pointer-${pointer.name}`}
          transition={transition}
          className={`font-mono text-xs leading-[1.125rem] font-semibold ${colorOf.get(pointer.name) ?? 'text-ink'}`}
        >
          {pointer.name}
        </motion.span>
      ))}
    </div>
  )
}

function EdgeColumn({
  pointers,
  colorOf,
  rows,
  transition,
}: {
  pointers: { name: string; index: number }[]
  colorOf: Map<string, string>
  rows: number
  transition: Transition
}) {
  return (
    <div className="flex w-6 flex-col items-center">
      <div className="h-11" />
      <span className="mt-1 text-[0.625rem] text-transparent">.</span>
      <PointerStack pointers={pointers} colorOf={colorOf} rows={rows} transition={transition} />
    </div>
  )
}
