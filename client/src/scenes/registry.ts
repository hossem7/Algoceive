import type { Scene } from './types'

/*
  Standalone scenes for the Learn section, from content/scenes.

  Topic prose needs animations that belong to a concept rather than to a
  problem, so they live in their own directory and are addressed by filename.
  Like topics, they are imported through the bundler rather than fetched: they
  are small, there are few of them, and a topic page should not need the API to
  be running to draw its own figures.

  The server loads the same files at startup and runs each one through
  SceneValidator, so a malformed scene fails `dotnet test` rather than reaching
  a reader. That check is the reason nothing here re-validates.
*/
const modules = import.meta.glob<{ default: Scene }>('../../../content/scenes/*.json', {
  eager: true,
})

export const scenes: ReadonlyMap<string, Scene> = new Map(
  Object.entries(modules).map(([path, module]) => [
    path.split('/').pop()!.replace(/\.json$/, ''),
    module.default,
  ]),
)

export const findScene = (name: string): Scene | null => scenes.get(name) ?? null
