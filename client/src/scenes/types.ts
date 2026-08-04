/*
  Mirrors server/Models/Scene.cs. Claude produces these through the
  render_scene tool today, and the Phase 4 tracer will produce the same shape
  from the user's own C#, which is what makes that phase cheap.

  Every field is present and non-nullable. Absence is a sentinel rather than
  null or undefined: -1 for indices, 0 for line numbers. That is what lets the
  tool schema be strict, and it means renderers never branch on missing data.
*/

export type SceneType =
  | 'array'
  | 'slidingWindow'
  | 'stack'
  | 'linkedList'
  | 'tree'
  | 'graph'
  | 'grid'
  | 'dpTable'

/**
 * A directed link between two entries of `data`, by index.
 *
 * The flat adjacency list the structured output rules force: trees and graphs
 * cannot be nested objects, so a node is an index and its children are edges.
 */
export type Edge = {
  from: number
  to: number
  /** Weight or name. Empty when the edge needs neither. */
  label: string
}

export type Pointer = {
  name: string
  /** Index into `data`. -1 is not yet placed, `data.length` is off the end. */
  index: number
}

export type Variable = {
  name: string
  /** Already formatted for display. Renderers never format. */
  value: string
}

export type Step = {
  caption: string
  /**
   * What the structure holds on this frame, replacing `data`. Empty means the
   * contents did not change — an array walk moves only its pointers, while a
   * stack, a DP table and a linked list rewrite their values as they go.
   *
   * Indices below are into this when it is non-empty, and into `data` otherwise.
   * Use `cellsOf` rather than reaching for either directly.
   */
  cells: string[]
  highlight: number[]
  pointers: Pointer[]
  vars: Variable[]
  /** Inclusive window bounds. Both -1 when there is no window. */
  windowStart: number
  windowEnd: number
  /** 1-based line in the hint's code block, or 0 for none. */
  codeLine: number
}

type SceneBase = {
  title: string
  data: string[]
  steps: Step[]
}

/** Linear: a row of cells, or a stack of them. `edges` and `columns` unused. */
export type ArrayScene = SceneBase & { sceneType: 'array' }
export type SlidingWindowScene = SceneBase & { sceneType: 'slidingWindow' }
export type StackScene = SceneBase & { sceneType: 'stack' }
export type LinkedListScene = SceneBase & { sceneType: 'linkedList' }

/** Linked: drawn from the edge list, with `data` as the node labels. */
export type TreeScene = SceneBase & { sceneType: 'tree'; edges: Edge[] }
export type GraphScene = SceneBase & { sceneType: 'graph'; edges: Edge[] }

/** Two dimensional: `data` read row major, `columns` wide. */
export type GridScene = SceneBase & { sceneType: 'grid'; columns: number }
export type DPTableScene = SceneBase & { sceneType: 'dpTable'; columns: number }

/*
  A discriminated union rather than one record with a sceneType field. The
  variants genuinely differ: tree and graph carry a flat edge list, grid and
  dpTable carry a row width, and the four linear ones carry neither. Narrowing
  on sceneType means a renderer receives exactly the fields it can draw, and
  SceneView fails to compile if a sceneType has no renderer.
*/
export type Scene =
  | ArrayScene
  | SlidingWindowScene
  | StackScene
  | LinkedListScene
  | TreeScene
  | GraphScene
  | GridScene
  | DPTableScene

/** What every renderer receives. Player owns playback, renderers own drawing. */
export type SceneRendererProps<T extends Scene = Scene> = {
  scene: T
  step: Step
}

/**
 * What this frame actually holds.
 *
 * Every renderer needs this and none of them should reimplement it: a step's
 * own `cells` win when it has any, and the scene's `data` stands in otherwise.
 * Reaching for `scene.data` directly is the bug that makes a stack render its
 * starting contents on every frame.
 */
export const cellsOf = (scene: SceneBase, step: Step): string[] => {
  /*
    Read defensively, despite the type. A scene served by the API has been
    through the server's serializer and always carries `cells`, if only as an
    empty array — but the Learn figures in content/scenes are imported straight
    through the bundler, and a hand written file has no reason to spell out a
    field that means "nothing changed". Those are exactly the files a person
    edits by hand, so they are the ones that must not crash.
  */
  const cells = step.cells as string[] | undefined
  return cells !== undefined && cells.length > 0 ? cells : scene.data
}
