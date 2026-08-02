import Editor, { type Monaco } from '@monaco-editor/react'
// Side effecting: points the loader at the local monaco-editor instead of a CDN.
import './monaco'

/*
  Monaco's built in dark theme sits on #1e1e1e, which does not match the app
  surface. These are the design tokens from index.css converted to the hex
  Monaco requires. Keep them in step if the tokens change.
*/
const THEME = 'algoviz-dark'

function defineTheme(monaco: Monaco) {
  monaco.editor.defineTheme(THEME, {
    base: 'vs-dark',
    inherit: true,
    rules: [],
    colors: {
      'editor.background': '#131519',
      'editor.lineHighlightBackground': '#1c1f26',
      'editorLineNumber.foreground': '#5a6070',
      'editorLineNumber.activeForeground': '#b6bcc9',
      'editorGutter.background': '#131519',
      'editorIndentGuide.background1': '#272b33',
    },
  })
}

export function EditorPane({
  value,
  onChange,
}: {
  value: string
  onChange: (next: string) => void
}) {
  return (
    <Editor
      height="100%"
      language="csharp"
      theme={THEME}
      value={value}
      beforeMount={defineTheme}
      onChange={(next) => onChange(next ?? '')}
      loading={<span className="font-mono text-sm text-ink-faint">Loading editor...</span>}
      options={{
        fontSize: 14,
        fontFamily: "'Cascadia Code', 'JetBrains Mono', ui-monospace, monospace",
        fontLigatures: true,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        tabSize: 4,
        insertSpaces: true,
        automaticLayout: true,
        padding: { top: 12, bottom: 12 },
        renderLineHighlight: 'line',
        smoothScrolling: true,
        // Phase 2 highlights the line a scene step maps to, which needs the
        // glyph margin free and line numbers always visible.
        glyphMargin: true,
        lineNumbersMinChars: 3,
      }}
    />
  )
}
