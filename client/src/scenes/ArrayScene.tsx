import { ArrayTrack } from './ArrayTrack'
import { cellsOf, type ArrayScene as ArraySceneData, type SceneRendererProps } from './types'

/**
 * The default renderer, and the right one for most of the Blind 75: two
 * pointers, binary search, prefix sums, hashing, and anything else that walks a
 * linear collection.
 */
export function ArrayScene({ scene, step }: SceneRendererProps<ArraySceneData>) {
  return <ArrayTrack data={cellsOf(scene, step)} step={step} showWindow={false} />
}
