import { Player } from './Player'
import { findScene } from './registry'

/**
 * An animated figure inside topic prose, addressed by the filename of a scene
 * in content/scenes.
 *
 * Topic authors write `<SceneFigure name="two-pointers-converging" />` with no
 * import, because Topic.tsx passes this component into MDX. That keeps the
 * content files free of relative paths into the client, which is the thing that
 * would break the moment either directory moved.
 */
export function SceneFigure({ name, caption }: { name: string; caption?: string }) {
  const scene = findScene(name)

  if (!scene) {
    // Loud in development, and harmless in a build: a topic that references a
    // scene nobody wrote should say so rather than render an empty gap.
    return (
      <p className="rounded border border-pointer-b/40 bg-surface-raised p-3 text-sm text-pointer-b">
        No scene called "{name}" in content/scenes.
      </p>
    )
  }

  return (
    <figure className="not-prose my-6">
      <Player scene={scene} />
      {caption && <figcaption className="mt-2 text-sm text-ink-muted">{caption}</figcaption>}
    </figure>
  )
}
