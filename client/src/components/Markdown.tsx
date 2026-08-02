import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

/** Renders a markdown string with the same styling MDX topics get. */
export function Markdown({ children, className = '' }: { children: string; className?: string }) {
  return (
    <div className={`prose ${className}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{children}</ReactMarkdown>
    </div>
  )
}
