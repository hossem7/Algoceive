import { Link } from 'react-router-dom'
import { topics } from '../topics/registry'

export function Home() {
  return (
    <div className="mx-auto max-w-2xl py-12">
      <h1 className="text-4xl font-semibold tracking-tight">
        Learn algorithms by watching them run.
      </h1>
      <p className="mt-4 text-lg text-ink-muted">
        Write your solution in C#, and get hints beside it that explain the concept with
        animated visuals instead of walls of text.
      </p>

      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        <Link
          to="/learn"
          className="rounded-lg border border-line bg-surface-raised p-5 transition-colors hover:border-ink-faint"
        >
          <h2 className="font-medium">Learn</h2>
          <p className="mt-1 text-sm text-ink-muted">
            {topics.length} topics covering the concepts behind the patterns.
          </p>
        </Link>

        <Link
          to="/problems"
          className="rounded-lg border border-line bg-surface-raised p-5 transition-colors hover:border-ink-faint"
        >
          <h2 className="font-medium">Practice</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Problems grouped by the pattern that solves them.
          </p>
        </Link>
      </div>
    </div>
  )
}
