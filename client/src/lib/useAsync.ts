import { useEffect, useState } from 'react'

export type AsyncState<T> =
  | { status: 'loading' }
  | { status: 'ok'; data: T }
  | { status: 'error'; error: string }

/**
 * Minimal fetch-on-mount hook. Phase 1 has no mutations worth caching and no
 * shared server state between routes, so a query library would be weight for
 * nothing. Revisit if the hint panel in Phase 2 needs shared caching.
 */
export function useAsync<T>(load: () => Promise<T>, deps: unknown[]): AsyncState<T> {
  const [state, setState] = useState<AsyncState<T>>({ status: 'loading' })

  // The dependency list is the caller's `deps` argument, which is a runtime
  // value the linter cannot see into. The setState calls are guarded by the
  // cancelled flag, so there is no update loop here.
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading' })

    load()
      .then((data) => {
        if (!cancelled) setState({ status: 'ok', data })
      })
      .catch((error: Error) => {
        if (!cancelled) setState({ status: 'error', error: error.message })
      })

    return () => {
      cancelled = true
    }
    // The caller owns the dependency list, since it knows what `load` closes over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return state
}
