import type { AuthoredHint, Buffer, Hint, PatternGroup, Problem } from './types'

/*
  All requests go to /api, which the Vite dev server proxies to the .NET
  server. Nothing here knows the API's real origin, which is what keeps
  deployment a configuration change rather than a code change.
*/

export class ApiError extends Error {
  // Declared as a field rather than a constructor parameter property, because
  // the project builds with erasableSyntaxOnly.
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, init)
  } catch {
    // fetch only rejects on network level failures, which locally almost
    // always means the .NET server is not running. Say so plainly.
    throw new ApiError('Could not reach the server. Is it running?', 0)
  }

  if (!response.ok) {
    const detail = await response
      .json()
      .then((body: { error?: string }) => body.error)
      .catch(() => undefined)
    throw new ApiError(detail ?? `Request failed with ${response.status}`, response.status)
  }

  if (response.status === 204) {
    return undefined as T
  }

  return (await response.json()) as T
}

export const listProblems = () => request<PatternGroup[]>('/problems')

export const getProblem = (slug: string) => request<Problem>(`/problems/${slug}`)

/** Resolves to null when nothing has been saved for this problem yet. */
export const getBuffer = (slug: string) =>
  request<Buffer | undefined>(`/problems/${slug}/buffer`).then((b) => b ?? null)

export const saveBuffer = (slug: string, code: string, signal?: AbortSignal) =>
  request<Buffer>(`/problems/${slug}/buffer`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
    signal,
  })

export const resetBuffer = (slug: string) =>
  request<void>(`/problems/${slug}/buffer`, { method: 'DELETE' })

/**
 * Hints already earned for this problem. Restoring them on load matters because
 * every hint cost a real API call, so making the user pay again for the same
 * one after a refresh would be its own small punishment.
 */
export const getHints = (slug: string) => request<Hint[]>(`/problems/${slug}/hints`)

export const resetHints = (slug: string) =>
  request<void>(`/problems/${slug}/hints`, { method: 'DELETE' })

/**
 * The committed hints for this problem, if any have been written yet.
 *
 * These are the same four levels the API used to generate per request, authored
 * once by `tools/generate-hints.mjs` and reviewed into `content/hints`. Empty
 * for a problem whose hints have not been written, which is how the panel knows
 * to fall back to the live path.
 */
export const getAuthoredHints = (slug: string) =>
  request<AuthoredHint[]>(`/problems/${slug}/authored-hints`)

/**
 * Records that a committed hint was read, as a turn in this problem's
 * conversation. The response is discarded — the client already has the text.
 * What this buys is the unlock ladder surviving a reload, and a later
 * regeneration modifier reaching Claude with the hint it is meant to rephrase.
 */
export const readAuthoredHint = (slug: string, level: string) =>
  request<Hint>(`/problems/${slug}/hints/${level}`, { method: 'POST' })

/*
  The hint stream itself does not go through `request`, because it is an SSE
  response rather than JSON. See hints/useHintStream.ts.
*/
