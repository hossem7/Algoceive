import * as monaco from 'monaco-editor'
import { loader } from '@monaco-editor/react'
// monaco-editor 0.56 maps "./*.js" onto "./esm/vs/*.js" in its exports field,
// so the old esm/vs/... specifier resolves to a doubled path and fails.
import editorWorker from 'monaco-editor/editor/editor.worker.js?worker'

/*
  @monaco-editor/react loads Monaco from jsdelivr by default, at whatever
  version its loader was pinned to. That is a runtime dependency on a third
  party CDN and a version that does not match the monaco-editor in
  package.json. Pointing the loader at the local package fixes both, and
  keeps the app working offline.

  Importing this module has side effects, so it must run before any editor
  mounts. EditorPane imports it for that reason.
*/

declare global {
  // eslint-disable-next-line no-var
  var MonacoEnvironment: monaco.Environment | undefined
}

// C# in Monaco is Monarch tokenisation with no language server, so the
// generic editor worker is the only one needed.
globalThis.MonacoEnvironment = {
  getWorker: () => new editorWorker(),
}

loader.config({ monaco })

export { monaco }
