import { lazy, Suspense, useCallback, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getProblem } from '../api/client'
import type { JsonValue, Problem as ProblemModel, TestCase } from '../api/types'
import { DifficultyBadge } from '../components/DifficultyBadge'
import { Markdown } from '../components/Markdown'
import { Loading } from '../components/Status'
import { useEditorBuffer, type SaveStatus } from '../editor/useEditorBuffer'
import { HintPanel } from '../hints/HintPanel'
import { useAsync } from '../lib/useAsync'
import { NotFound } from './NotFound'

// Monaco is by far the largest thing in the bundle, and only this route uses
// it. Splitting it here keeps Learn and Practice light.
const EditorPane = lazy(() =>
  import('../editor/EditorPane').then((m) => ({ default: m.EditorPane })),
)

export function Problem() {
  const { slug = '' } = useParams()
  const load = useCallback(() => getProblem(slug), [slug])
  const state = useAsync(load, [slug])

  if (state.status === 'loading') return <Loading label="Loading problem" />
  if (state.status === 'error') {
    return <NotFound message={state.error} backTo="/problems" backLabel="Practice" />
  }

  // Keyed on slug so the editor state is rebuilt from scratch when you
  // navigate between problems rather than carrying the previous buffer over.
  return <ProblemView key={state.data.slug} problem={state.data} />
}

type Tab = 'problem' | 'hints'

function ProblemView({ problem }: { problem: ProblemModel }) {
  const { code, setCode, status, reset } = useEditorBuffer(problem.slug, problem.starterCode)
  const [tab, setTab] = useState<Tab>('problem')

  // The hint panel needs the current buffer at request time, but re-rendering
  // it on every keystroke would restart its stream state. A ref gives it the
  // latest code without making it a render dependency.
  const codeRef = useRef(code)
  codeRef.current = code
  const getCode = useCallback(() => codeRef.current, [])

  return (
    <div className="grid gap-4 lg:h-[calc(100vh-9rem)] lg:grid-cols-2">
      {/* Tabs rather than a third column: the animations need real width, and
          the statement is mostly read once while the hints are read alongside
          the code. */}
      <div className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-line">
        <div className="flex shrink-0 items-center gap-1 border-b border-line bg-surface-raised px-2 py-1.5">
          <Link to="/problems" className="px-2 text-sm text-ink-muted hover:text-ink">
            &larr;
          </Link>
          <TabButton current={tab} value="problem" onSelect={setTab}>
            Problem
          </TabButton>
          <TabButton current={tab} value="hints" onSelect={setTab}>
            Hints
          </TabButton>
        </div>

        {/* Both panes stay mounted. Switching to the statement mid stream must
            not abort the request that is already being paid for. */}
        <div className={`min-h-0 flex-1 overflow-y-auto p-4 ${tab === 'problem' ? '' : 'hidden'}`}>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">{problem.title}</h1>
            <DifficultyBadge difficulty={problem.difficulty} />
          </div>

          <Markdown className="mt-4">{problem.statement}</Markdown>

          <Examples problem={problem} />
          <Constraints items={problem.constraints} />
          <Tests problem={problem} />
        </div>

        <div className={`min-h-0 flex-1 ${tab === 'hints' ? '' : 'hidden'}`}>
          <HintPanel slug={problem.slug} getCode={getCode} />
        </div>
      </div>

      <div className="flex h-[32rem] flex-col overflow-hidden rounded-lg border border-line lg:h-full">
        <div className="flex items-center justify-between border-b border-line bg-surface-raised px-3 py-2">
          <span className="font-mono text-xs text-ink-faint">
            {problem.solution.returnType} {problem.solution.method}(
            {problem.solution.parameters.map((p) => `${p.type} ${p.name}`).join(', ')})
          </span>
          <div className="flex items-center gap-3">
            <SaveIndicator status={status} />
            <button
              type="button"
              onClick={reset}
              className="rounded px-2 py-1 text-xs text-ink-muted transition-colors hover:bg-surface-sunken hover:text-ink"
            >
              Reset
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1">
          <Suspense
            fallback={
              <span className="block p-3 font-mono text-sm text-ink-faint">
                Loading editor...
              </span>
            }
          >
            <EditorPane value={code} onChange={setCode} />
          </Suspense>
        </div>

        {/* Phase 3 replaces this with the real judge. */}
        <div className="border-t border-line bg-surface-raised px-3 py-2 text-xs text-ink-faint">
          Running your code arrives in Phase 3. For now the editor saves as you type.
        </div>
      </div>
    </div>
  )
}

function TabButton({
  current,
  value,
  onSelect,
  children,
}: {
  current: Tab
  value: Tab
  onSelect: (tab: Tab) => void
  children: React.ReactNode
}) {
  const active = current === value

  return (
    <button
      type="button"
      onClick={() => onSelect(value)}
      aria-pressed={active}
      className={`rounded px-2.5 py-1 text-sm transition-colors ${
        active ? 'bg-surface-sunken text-ink' : 'text-ink-muted hover:text-ink'
      }`}
    >
      {children}
    </button>
  )
}

const SAVE_LABELS: Record<SaveStatus, string> = {
  loading: 'Loading',
  clean: 'Saved',
  saving: 'Saving',
  saved: 'Saved',
  error: 'Not saved',
}

function SaveIndicator({ status }: { status: SaveStatus }) {
  return (
    <span
      className={`font-mono text-xs ${status === 'error' ? 'text-pointer-b' : 'text-ink-faint'}`}
      role="status"
    >
      {SAVE_LABELS[status]}
    </span>
  )
}

function Examples({ problem }: { problem: ProblemModel }) {
  if (problem.examples.length === 0) return null

  return (
    <section className="mt-8">
      <h2 className="text-sm font-medium text-ink-muted">Examples</h2>
      <div className="mt-3 space-y-3">
        {problem.examples.map((example, index) => (
          <div
            key={index}
            className="rounded-lg border border-line bg-surface-raised p-4 font-mono text-sm"
          >
            <div>
              <span className="text-ink-faint">Input: </span>
              {example.input}
            </div>
            <div className="mt-1">
              <span className="text-ink-faint">Output: </span>
              {example.output}
            </div>
            {example.explanation && (
              <div className="mt-2 font-sans text-ink-muted">{example.explanation}</div>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}

function Constraints({ items }: { items: string[] }) {
  if (items.length === 0) return null

  return (
    <section className="mt-8">
      <h2 className="text-sm font-medium text-ink-muted">Constraints</h2>
      <ul className="mt-3 space-y-1">
        {items.map((item) => (
          <li key={item} className="font-mono text-sm text-ink-muted">
            {item}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Formats a test's args against the declared parameter names. */
function callSignature(problem: ProblemModel, test: TestCase): string {
  return problem.solution.parameters
    .map((parameter, index) => `${parameter.name} = ${format(test.args[index])}`)
    .join(', ')
}

function format(value: JsonValue | undefined): string {
  return value === undefined ? '?' : JSON.stringify(value)
}

function Tests({ problem }: { problem: ProblemModel }) {
  return (
    <section className="mt-8 mb-4">
      <h2 className="text-sm font-medium text-ink-muted">
        Test cases <span className="text-ink-faint">({problem.tests.length})</span>
      </h2>
      <ul className="mt-3 divide-y divide-line overflow-hidden rounded-lg border border-line">
        {problem.tests.map((test) => (
          <li key={test.name} className="bg-surface-raised px-4 py-3">
            <div className="text-xs text-ink-faint">{test.name}</div>
            <div className="mt-1 font-mono text-sm break-all">{callSignature(problem, test)}</div>
            <div className="mt-1 font-mono text-sm text-ink-muted break-all">
              <span className="text-ink-faint">expected </span>
              {format(test.expected)}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
