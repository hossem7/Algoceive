import { ArrayScene } from './ArrayScene'
import { DPTableScene } from './DPTableScene'
import { GraphScene } from './GraphScene'
import { GridScene } from './GridScene'
import { LinkedListScene } from './LinkedListScene'
import { SlidingWindowScene } from './SlidingWindowScene'
import { StackScene } from './StackScene'
import { TreeScene } from './TreeScene'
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
    case 'stack':
      return <StackScene scene={scene} step={step} />
    case 'linkedList':
      return <LinkedListScene scene={scene} step={step} />
    case 'tree':
      return <TreeScene scene={scene} step={step} />
    case 'graph':
      return <GraphScene scene={scene} step={step} />
    case 'grid':
      return <GridScene scene={scene} step={step} />
    case 'dpTable':
      return <DPTableScene scene={scene} step={step} />
  }
}
