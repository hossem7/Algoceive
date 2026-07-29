import { useEffect, useState } from 'react'

type Health = { status: string; service: string; time: string }

/*
  Placeholder shell for Phase 0. Its only job is to prove the client can
  reach the API through the Vite proxy. Phase 1 replaces this with the
  router and the Learn / Practice sections.
*/
export default function App() {
  const [health, setHealth] = useState<Health | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/health')
      .then((r) => {
        if (!r.ok) throw new Error(`API returned ${r.status}`)
        return r.json()
      })
      .then(setHealth)
      .catch((e: Error) => setError(e.message))
  }, [])

  return (
    <main className="mx-auto flex min-h-full max-w-2xl flex-col justify-center gap-6 p-8">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">algoviz</h1>
        <p className="mt-1 text-ink-muted">
          Learn data structures and algorithms by watching them run.
        </p>
      </div>

      <div className="rounded-lg border border-line bg-surface-raised p-4">
        <h2 className="text-sm font-medium text-ink-muted">API connection</h2>
        {health && (
          <p className="mt-2 font-mono text-sm text-cell-found">
            connected to {health.service}
          </p>
        )}
        {error && (
          <p className="mt-2 font-mono text-sm text-pointer-b">
            not reachable: {error}
          </p>
        )}
        {!health && !error && (
          <p className="mt-2 font-mono text-sm text-ink-faint">checking...</p>
        )}
        <p className="mt-3 text-xs text-ink-faint">
          The server must be running for this to succeed. Start it with{' '}
          <code className="font-mono">dotnet run</code> in the server folder.
        </p>
      </div>
    </main>
  )
}
