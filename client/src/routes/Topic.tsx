import { Link, useParams } from 'react-router-dom'
import { listProblems } from '../api/client'
import { DifficultyBadge } from '../components/DifficultyBadge'
import { useAsync } from '../lib/useAsync'
import { SceneFigure } from '../scenes'
import { findTopic } from '../topics/registry'
import type { ProblemSummary } from '../api/types'
import { NotFound } from './NotFound'

/*
  Components a topic can use without importing anything. MDX resolves unknown
  capitalised tags against this map, which is what lets content/topics stay free
  of relative paths into the client.
*/
const mdxComponents = { SceneFigure }

export function Topic() {
  const { slug = '' } = useParams()
  const topic = findTopic(slug)

  if (!topic) {
    return <NotFound message={`No topic called "${slug}".`} backTo="/learn" backLabel="Learn" />
  }

  const { Component } = topic

  return (
    <div className="mx-auto max-w-3xl">
      <Link to="/learn" className="text-sm text-ink-muted hover:text-ink">
        &larr; Learn
      </Link>

      <article className="prose mt-4">
        <Component components={mdxComponents} />
      </article>

      {topic.related && topic.related.length > 0 && <RelatedProblems slugs={topic.related} />}
    </div>
  )
}

/**
 * Topics reference problems by slug, so the titles have to come from the API.
 * A topic pointing at a slug that no longer exists renders nothing for it
 * rather than a broken row.
 */
function RelatedProblems({ slugs }: { slugs: string[] }) {
  const state = useAsync(listProblems, [])
  if (state.status !== 'ok') return null

  const bySlug = new Map<string, ProblemSummary>(
    state.data.flatMap((group) => group.problems).map((problem) => [problem.slug, problem]),
  )
  const related = slugs.map((s) => bySlug.get(s)).filter((p) => p !== undefined)

  if (related.length === 0) return null

  return (
    <section className="mt-12 border-t border-line pt-6">
      <h2 className="text-sm font-medium text-ink-muted">Practice this</h2>
      <ul className="mt-3 divide-y divide-line overflow-hidden rounded-lg border border-line">
        {related.map((problem) => (
          <li key={problem.slug}>
            <Link
              to={`/problems/${problem.slug}`}
              className="flex items-center justify-between gap-4 bg-surface-raised px-4 py-3 transition-colors hover:bg-surface-sunken"
            >
              <span>{problem.title}</span>
              <DifficultyBadge difficulty={problem.difficulty} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
