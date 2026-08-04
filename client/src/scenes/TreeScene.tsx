import { NodeDiagram } from './NodeDiagram'
import { cellsOf, type SceneRendererProps, type TreeScene as TreeSceneData } from './types'

/**
 * A tree, laid out by depth with children under their parent.
 *
 * Worth keeping separate from GraphScene even though both draw nodes and edges,
 * because the layout is the whole difference: a tree drawn in a circle is
 * technically correct and useless for teaching traversal order.
 */
export function TreeScene({ scene, step }: SceneRendererProps<TreeSceneData>) {
  return (
    <NodeDiagram data={cellsOf(scene, step)} edges={scene.edges} step={step} layout="tree" />
  )
}
