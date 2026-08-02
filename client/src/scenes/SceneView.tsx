import { ArrayScene } from './ArrayScene'
import { SlidingWindowScene } from './SlidingWindowScene'
import type { Scene, Step } from './types'

/**
 * Maps a sceneType to its renderer.
 *
 * A switch rather than a lookup object because Scene is a discriminated union:
 * each branch narrows `scene` to the variant its renderer expects, and adding a
 * sceneType without a renderer becomes a compile error rather than a blank
 * frame at runtime.
 */
export function SceneView({ scene, step }: { scene: Scene; step: Step }) {
  switch (scene.sceneType) {
    case 'array':
      return <ArrayScene scene={scene} step={step} />
    case 'slidingWindow':
      return <SlidingWindowScene scene={scene} step={step} />
  }
}
