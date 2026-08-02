import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, getBuffer, getProblem, saveBuffer } from './client'

function mockFetch(response: Partial<Response> & { json?: () => Promise<unknown> }) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: () => Promise.resolve({}),
    ...response,
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('api client', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('prefixes requests with /api so the dev proxy picks them up', async () => {
    const fetchMock = mockFetch({ json: () => Promise.resolve({ slug: 'two-sum' }) })

    await getProblem('two-sum')

    expect(fetchMock).toHaveBeenCalledWith('/api/problems/two-sum', undefined)
  })

  it('turns 204 into null rather than a parse error', async () => {
    mockFetch({ status: 204, json: () => Promise.reject(new Error('no body')) })

    await expect(getBuffer('two-sum')).resolves.toBeNull()
  })

  it('surfaces the server error message', async () => {
    mockFetch({
      ok: false,
      status: 404,
      json: () => Promise.resolve({ error: "No problem with slug 'nope'." }),
    })

    await expect(getProblem('nope')).rejects.toThrow("No problem with slug 'nope'.")
  })

  it('falls back to the status code when there is no error body', async () => {
    mockFetch({ ok: false, status: 500, json: () => Promise.reject(new Error('not json')) })

    await expect(getProblem('two-sum')).rejects.toThrow('Request failed with 500')
  })

  it('reports an unreachable server plainly', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))

    const error = await getProblem('two-sum').catch((e: ApiError) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(0)
    expect((error as ApiError).message).toMatch(/Is it running/)
  })

  it('sends the buffer as JSON on PUT', async () => {
    const fetchMock = mockFetch({ json: () => Promise.resolve({ code: 'x', updatedAt: 'now' }) })

    await saveBuffer('two-sum', 'x')

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/problems/two-sum/buffer',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ code: 'x' }),
      }),
    )
  })
})
