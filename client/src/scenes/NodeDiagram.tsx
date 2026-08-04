import { motion, useReducedMotion } from 'motion/react'
import type { Edge, Step } from './types'

/*
  Nodes and edges, for the two scene types that carry an adjacency list.

  Layout is derived rather than authored. The schema cannot express positions —
  it is a flat node array and a flat edge list, because structured output does
  not do recursion — so the alternative to computing coordinates here would be
  asking a model to invent them, which is exactly the kind of thing it is bad at
  and a reader notices instantly.
*/

const POINTER_COLORS = ['text-pointer-a', 'text-pointer-b', 'text-pointer-c'] as const

const RADIUS = 18
const X_GAP = 58
const Y_GAP = 66
const PADDING = 28

type Point = { x: number; y: number }

/**
 * Tidy layout: children sit under their parent, parents centre over their
 * children, and leaves claim the next free column.
 *
 * This is the classic layered walk rather than anything cleverer. It gives a
 * binary tree the shape people draw on a whiteboard, which is the point — a
 * tree laid out by any other rule reads as a graph that happens to be acyclic.
 */
function treeLayout(count: number, edges: Edge[]): Point[] {
  const children = new Map<number, number[]>()
  const hasParent = new Set<number>()

  for (const edge of edges) {
    children.set(edge.from, [...(children.get(edge.from) ?? []), edge.to])
    hasParent.add(edge.to)
  }

  // The root is whatever nothing points at. A malformed edge set can leave none
  // — a cycle, say — so fall back to node 0 rather than rendering nothing.
  const roots = Array.from({ length: count }, (_, i) => i).filter((i) => !hasParent.has(i))
  const points: Point[] = Array.from({ length: count }, () => ({ x: 0, y: 0 }))
  const seen = new Set<number>()
  let nextColumn = 0

  const place = (node: number, depth: number): number => {
    // Guards a cycle: without this a bad edge list recurses forever.
    if (seen.has(node)) return points[node]?.x ?? 0
    seen.add(node)

    const kids = (children.get(node) ?? []).filter((k) => !seen.has(k))
    const x = kids.length === 0
      ? nextColumn++
      : kids.map((kid) => place(kid, depth + 1)).reduce((a, b) => a + b, 0) / kids.length

    points[node] = { x, y: depth }
    return x
  }

  for (const root of roots.length > 0 ? roots : [0]) place(root, 0)
  // Anything unreachable still needs somewhere to sit rather than stacking at
  // the origin on top of the root.
  for (let i = 0; i < count; i++) if (!seen.has(i)) place(i, 0)

  return points
}

/**
 * Even circle. No root, no depth, no assumption about direction — which is the
 * honest shape for an arbitrary graph, and keeps every node the same distance
 * from its neighbours so no edge is implied to be more important.
 */
function circleLayout(count: number): Point[] {
  const radius = Math.max(1, count / (2 * Math.PI)) * 1.9
  return Array.from({ length: count }, (_, i) => {
    const angle = (2 * Math.PI * i) / Math.max(1, count) - Math.PI / 2
    return { x: radius + radius * Math.cos(angle), y: radius + radius * Math.sin(angle) }
  })
}

export function NodeDiagram({
  data,
  edges,
  step,
  layout,
}: {
  data: string[]
  edges: Edge[]
  step: Step
  layout: 'tree' | 'circle'
}) {
  const reduceMotion = useReducedMotion()
  const transition = reduceMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 400, damping: 34 }

  const units = layout === 'tree' ? treeLayout(data.length, edges) : circleLayout(data.length)
  const points = units.map((p) => ({ x: PADDING + p.x * X_GAP, y: PADDING + p.y * Y_GAP }))

  const width = Math.max(...points.map((p) => p.x), PADDING) + PADDING
  const height = Math.max(...points.map((p) => p.y), PADDING) + PADDING

  const colorOf = new Map(step.pointers.map((p, i) => [p.name, POINTER_COLORS[i % 3]]))

  return (
    <div className="overflow-x-auto pb-1">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="mx-auto block h-auto"
        style={{ maxWidth: '100%', width: width }}
        role="img"
        aria-label={`${data.length} nodes, ${edges.length} edges`}
      >
        {/* Edges first, so nodes draw over them and a line never crosses a label. */}
        {edges.map((edge, index) => {
          const from = points[edge.from]
          const to = points[edge.to]
          if (!from || !to) return null

          return (
            <g key={index}>
              <line
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke="var(--color-line)"
                strokeWidth="1.5"
              />
              {edge.label && (
                <text
                  x={(from.x + to.x) / 2}
                  y={(from.y + to.y) / 2 - 4}
                  textAnchor="middle"
                  className="fill-ink-faint font-mono"
                  fontSize="9"
                >
                  {edge.label}
                </text>
              )}
            </g>
          )
        })}

        {points.map((point, index) => {
          const highlighted = step.highlight.includes(index)
          const pointers = step.pointers.filter((p) => p.index === index)

          return (
            <g key={index}>
              <motion.circle
                cx={point.x}
                cy={point.y}
                r={RADIUS}
                animate={{
                  fill: highlighted ? 'var(--color-cell-active)' : 'var(--color-cell)',
                }}
                transition={transition}
                stroke="var(--color-line)"
                strokeWidth="1"
              />
              <text
                x={point.x}
                y={point.y + 4}
                textAnchor="middle"
                className={`font-mono ${highlighted ? 'fill-surface-sunken font-semibold' : 'fill-ink'}`}
                fontSize="12"
              >
                {data[index]}
              </text>

              {pointers.map((pointer, order) => (
                <text
                  key={pointer.name}
                  x={point.x + RADIUS + 4}
                  y={point.y - RADIUS + 10 + order * 11}
                  className={`font-mono font-semibold ${colorOf.get(pointer.name) ?? 'fill-ink'}`}
                  fontSize="10"
                  fill="currentColor"
                >
                  {pointer.name}
                </text>
              ))}
            </g>
          )
        })}
      </svg>
    </div>
  )
}
