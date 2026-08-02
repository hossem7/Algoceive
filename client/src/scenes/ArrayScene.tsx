import { ArrayTrack } from './ArrayTrack'
import type { ArrayScene as ArraySceneData, SceneRendererProps } from './types'

/**
 * The default renderer, and the right one for most of the Blind 75: two
 * pointers, binary search, prefix sums, hashing, and anything else that walks a
 * linear collection.
 */
export function ArrayScene({ scene, step }: SceneRendererProps<ArraySceneData>) {
  return <ArrayTrack data={scene.data} step={step} showWindow={false} />
}
