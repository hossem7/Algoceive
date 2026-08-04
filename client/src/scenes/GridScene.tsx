import { GridTrack } from './GridTrack'
import { cellsOf, type GridScene as GridSceneData, type SceneRendererProps } from './types'

/**
 * A matrix. For islands, flood fill, spiral traversal, and anything else that
 * walks two dimensions.
 *
 * No axis labels: a grid of characters or terrain is read as a picture, and
 * numbering every row and column competes with the content. DPTableScene, whose
 * whole subject is which index depends on which, turns them on.
 */
export function GridScene({ scene, step }: SceneRendererProps<GridSceneData>) {
  return (
    <GridTrack data={cellsOf(scene, step)} columns={scene.columns} step={step} showAxes={false} />
  )
}
