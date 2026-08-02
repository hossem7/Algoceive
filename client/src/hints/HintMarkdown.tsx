import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

/**
 * The hint's prose, with one line of its code block highlighted as the
 * animation plays.
 *
 * The highlight lands here rather than in Monaco because in this phase the
 * scene's `codeLine` counts lines in Claude's fenced block, not in the user's
 * buffer. Pointing it at the editor would highlight an unrelated line of
 * whatever they happen to have written. Phase 4 produces the trace from the
 * user's own code, and that is when the same field starts meaning a line in
 * Monaco.
 */
export function HintMarkdown({
  children,
  highlightLine,
}: {
  children: string
  /** 1-based line in the first fenced block, or 0 for none. */
  highlightLine: number
}) {
  return (
    <div className="prose text-sm">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ className, children: code, ...props }) {
            // react-markdown no longer passes an `inline` flag, so a fenced
            // block is identified by the language class it carries.
            if (!/language-/.test(className ?? '')) {
              return (
                <code className={className} {...props}>
                  {code}
                </code>
              )
            }

            return (
              <CodeLines
                className={className}
                code={String(code).replace(/\n$/, '')}
                highlightLine={highlightLine}
              />
            )
          },
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  )
}

function CodeLines({
  className,
  code,
  highlightLine,
}: {
  className?: string
  code: string
  highlightLine: number
}) {
  return (
    <code className={className}>
      {code.split('\n').map((line, index) => {
        const active = index + 1 === highlightLine

        return (
          <span
            key={index}
            className={`-mx-4 block border-l-2 px-4 transition-colors ${
              active ? 'border-pointer-a bg-cell-active/15' : 'border-transparent'
            }`}
          >
            {/* A non-breaking space keeps blank lines from collapsing, so the
                line numbering the scene refers to stays honest. */}
            {line || ' '}
          </span>
        )
      })}
    </code>
  )
}
