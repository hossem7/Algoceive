import { ArrayTrack } from './ArrayTrack'
import { cellsOf, type SceneRendererProps, type SlidingWindowScene as SlidingWindowSceneData } from './types'

/**
 * The same row as ArrayScene, with the window span shaded and everything
 * outside it dimmed. Worth a separate sceneType because dimming the rest of the
 * array is the whole lesson: it makes "what is currently under consideration"
 * the thing your eye tracks as the bounds move.
 */
export function SlidingWindowScene({ scene, step }: SceneRendererProps<SlidingWindowSceneData>) {
  return <ArrayTrack data={cellsOf(scene, step)} step={step} showWindow />
}
