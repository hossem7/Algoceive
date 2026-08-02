import { Link } from 'react-router-dom'
import { topics } from '../topics/registry'

export function Learn() {
  return (
    <div>
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Learn</h1>
        <p className="mt-1 text-ink-muted">
          The concepts behind the patterns, in the order they build on each other.
        </p>
      </header>

      <ul className="space-y-3">
        {topics.map((topic) => (
          <li key={topic.slug}>
            <Link
              to={`/learn/${topic.slug}`}
              className="block rounded-lg border border-line bg-surface-raised p-5 transition-colors hover:border-ink-faint"
            >
              <h2 className="font-medium">{topic.title}</h2>
              <p className="mt-1 text-sm text-ink-muted">{topic.summary}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
