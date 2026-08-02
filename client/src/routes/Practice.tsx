import { Link } from 'react-router-dom'
import { listProblems } from '../api/client'
import { DifficultyBadge } from '../components/DifficultyBadge'
import { ErrorNote, Loading } from '../components/Status'
import { useAsync } from '../lib/useAsync'

export function Practice() {
  const state = useAsync(listProblems, [])

  if (state.status === 'loading') return <Loading label="Loading problems" />
  if (state.status === 'error') return <ErrorNote message={state.error} />

  const total = state.data.reduce((sum, group) => sum + group.problems.length, 0)

  return (
    <div>
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Practice</h1>
        <p className="mt-1 text-ink-muted">
          {total} problems, grouped by the pattern that solves them. The grouping is the
          point: recognising which pattern applies is most of the work.
        </p>
      </header>

      <div className="space-y-10">
        {state.data.map((group) => (
          <section key={group.id}>
            <h2 className="text-lg font-medium">{group.title}</h2>
            <p className="mt-1 mb-3 text-sm text-ink-muted">{group.blurb}</p>

            <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line">
              {group.problems.map((problem) => (
                <li key={problem.slug}>
                  <Link
                    to={`/problems/${problem.slug}`}
                    className="flex items-center justify-between gap-4 bg-surface-raised px-4 py-3 transition-colors hover:bg-surface-sunken"
                  >
                    <span className="flex items-baseline gap-2">
                      {problem.leetcodeId !== null && (
                        <span className="font-mono text-xs text-ink-faint">
                          {problem.leetcodeId}
                        </span>
                      )}
                      <span>{problem.title}</span>
                    </span>
                    <DifficultyBadge difficulty={problem.difficulty} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
