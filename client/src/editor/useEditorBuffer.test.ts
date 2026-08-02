import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useEditorBuffer } from './useEditorBuffer'
import * as api from '../api/client'

vi.mock('../api/client', () => ({
  getBuffer: vi.fn(),
  saveBuffer: vi.fn(),
  resetBuffer: vi.fn(),
}))

const getBuffer = vi.mocked(api.getBuffer)
const saveBuffer = vi.mocked(api.saveBuffer)
const resetBuffer = vi.mocked(api.resetBuffer)

const STARTER = 'public class Solution { }'

describe('useEditorBuffer', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getBuffer.mockResolvedValue(null)
    saveBuffer.mockResolvedValue({ code: '', updatedAt: '2026-01-01T00:00:00Z' })
    resetBuffer.mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('falls back to the starter code when nothing is saved', async () => {
    const { result } = renderHook(() => useEditorBuffer('two-sum', STARTER))

    await waitFor(() => expect(result.current.status).toBe('clean'))
    expect(result.current.code).toBe(STARTER)
  })

  it('restores a saved buffer in preference to the starter code', async () => {
    getBuffer.mockResolvedValue({ code: 'my work in progress', updatedAt: 'now' })

    const { result } = renderHook(() => useEditorBuffer('two-sum', STARTER))

    await waitFor(() => expect(result.current.code).toBe('my work in progress'))
  })

  it('still lets you type when restoring fails', async () => {
    getBuffer.mockRejectedValue(new Error('server down'))

    const { result } = renderHook(() => useEditorBuffer('two-sum', STARTER))

    await waitFor(() => expect(result.current.status).toBe('clean'))
    expect(result.current.code).toBe(STARTER)
  })

  it('does not save when a problem is merely opened', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const { result } = renderHook(() => useEditorBuffer('two-sum', STARTER))

    await waitFor(() => expect(result.current.status).toBe('clean'))
    await act(async () => {
      vi.advanceTimersByTime(5000)
    })

    expect(saveBuffer).not.toHaveBeenCalled()
  })

  it('debounces edits into a single save', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const { result } = renderHook(() => useEditorBuffer('two-sum', STARTER))
    await waitFor(() => expect(result.current.status).toBe('clean'))

    act(() => result.current.setCode('a'))
    act(() => result.current.setCode('ab'))
    act(() => result.current.setCode('abc'))

    // Still inside the debounce window, so nothing has gone out yet.
    await act(async () => {
      vi.advanceTimersByTime(400)
    })
    expect(saveBuffer).not.toHaveBeenCalled()

    await act(async () => {
      vi.advanceTimersByTime(1000)
    })

    expect(saveBuffer).toHaveBeenCalledTimes(1)
    expect(saveBuffer).toHaveBeenCalledWith('two-sum', 'abc')
  })

  it('does not re-save text that matches what the server already has', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const { result } = renderHook(() => useEditorBuffer('two-sum', STARTER))
    await waitFor(() => expect(result.current.status).toBe('clean'))

    act(() => result.current.setCode('edited'))
    await act(async () => {
      vi.advanceTimersByTime(1000)
    })
    expect(saveBuffer).toHaveBeenCalledTimes(1)

    // Type something and then undo it back to the saved text.
    act(() => result.current.setCode('edited again'))
    act(() => result.current.setCode('edited'))
    await act(async () => {
      vi.advanceTimersByTime(1000)
    })

    expect(saveBuffer).toHaveBeenCalledTimes(1)
  })

  it('reports an error when saving fails', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    saveBuffer.mockRejectedValue(new Error('nope'))

    const { result } = renderHook(() => useEditorBuffer('two-sum', STARTER))
    await waitFor(() => expect(result.current.status).toBe('clean'))

    act(() => result.current.setCode('edited'))
    await act(async () => {
      vi.advanceTimersByTime(1000)
    })

    await waitFor(() => expect(result.current.status).toBe('error'))
  })

  it('reset restores the starter code and drops the saved row', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    getBuffer.mockResolvedValue({ code: 'old work', updatedAt: 'now' })

    const { result } = renderHook(() => useEditorBuffer('two-sum', STARTER))
    await waitFor(() => expect(result.current.code).toBe('old work'))

    act(() => result.current.reset())

    expect(result.current.code).toBe(STARTER)
    expect(resetBuffer).toHaveBeenCalledWith('two-sum')

    // Resetting must not then autosave the starter code back.
    await act(async () => {
      vi.advanceTimersByTime(2000)
    })
    expect(saveBuffer).not.toHaveBeenCalled()
  })
})
