import { NodeDiagram } from './NodeDiagram'
import { cellsOf, type GraphScene as GraphSceneData, type SceneRendererProps } from './types'

/**
 * A graph, laid out on a circle.
 *
 * No root and no depth, because an arbitrary graph has neither. The even circle
 * keeps every node the same distance from its neighbours, so no edge is implied
 * to matter more than another and a cycle is visible rather than folded flat.
 */
export function GraphScene({ scene, step }: SceneRendererProps<GraphSceneData>) {
  return (
    <NodeDiagram data={cellsOf(scene, step)} edges={scene.edges} step={step} layout="circle" />
  )
}
