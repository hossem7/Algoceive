import { GridTrack } from './GridTrack'
import { cellsOf, type DPTableScene as DPTableSceneData, type SceneRendererProps } from './types'

/**
 * The same table as GridScene, with the row and column indices labelled.
 *
 * Worth a separate sceneType for that one difference, because a DP lesson is
 * almost entirely about indices: "dp[i] is dp[i-1] plus dp[i-2]" is unreadable
 * against an unlabelled grid, and the reader ends up counting cells instead of
 * following the recurrence.
 *
 * A one dimensional table is a legitimate use — climbing stairs is a single row
 * — and `columns` equal to the length of the data draws exactly that.
 */
export function DPTableScene({ scene, step }: SceneRendererProps<DPTableSceneData>) {
  return <GridTrack data={cellsOf(scene, step)} columns={scene.columns} step={step} showAxes />
}
