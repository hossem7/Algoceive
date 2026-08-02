/*
  Mirrors server/Models/Scene.cs. Claude produces these through the
  render_scene tool today, and the Phase 4 tracer will produce the same shape
  from the user's own C#, which is what makes that phase cheap.

  Every field is present and non-nullable. Absence is a sentinel rather than
  null or undefined: -1 for indices, 0 for line numbers. That is what lets the
  tool schema be strict, and it means renderers never branch on missing data.
*/

export type SceneType = 'array' | 'slidingWindow'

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

export type ArrayScene = SceneBase & { sceneType: 'array' }
export type SlidingWindowScene = SceneBase & { sceneType: 'slidingWindow' }

/*
  A discriminated union rather than one record with a sceneType field, even
  though today's two variants carry identical payloads. The renderers still to
  come do not: TreeScene and GraphScene need flat node and edge arrays, and
  DPTableScene needs two dimensions. Narrowing on sceneType from the start
  means adding those is a new union member rather than a pile of optional
  fields on a shared shape.
*/
export type Scene = ArrayScene | SlidingWindowScene

/** What every renderer receives. Player owns playback, renderers own drawing. */
export type SceneRendererProps<T extends Scene = Scene> = {
  scene: T
  step: Step
}
