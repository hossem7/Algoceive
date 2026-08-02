import { useCallback, useEffect, useRef, useState } from 'react'
import { getBuffer, resetBuffer, saveBuffer } from '../api/client'

export type SaveStatus = 'loading' | 'clean' | 'saving' | 'saved' | 'error'

const SAVE_DEBOUNCE_MS = 800

/**
 * Owns the editor contents for one problem: restores the saved buffer on
 * mount, falls back to the problem's starter code, and autosaves edits.
 *
 * Saving is debounced and skipped when the text already matches what the
 * server has, so switching problems or just reading one writes nothing.
 */
export function useEditorBuffer(slug: string, starterCode: string) {
  const [code, setCode] = useState('')
  const [status, setStatus] = useState<SaveStatus>('loading')
  const lastSaved = useRef<string | null>(null)

  useEffect(() => {
    let cancelled = false
    lastSaved.current = null
    setStatus('loading')

    getBuffer(slug)
      .then((buffer) => {
        if (cancelled) return
        const restored = buffer?.code ?? starterCode
        // Treat the restored text as already saved, so simply opening a
        // problem never triggers a write.
        lastSaved.current = restored
        setCode(restored)
        setStatus('clean')
      })
      .catch(() => {
        if (cancelled) return
        // A failed restore should not block writing code. Start from the
        // starter and let the first autosave surface any real problem.
        lastSaved.current = starterCode
        setCode(starterCode)
        setStatus('clean')
      })

    return () => {
      cancelled = true
    }
  }, [slug, starterCode])

  useEffect(() => {
    if (status === 'loading' || lastSaved.current === null) return
    if (code === lastSaved.current) return

    const timer = setTimeout(() => {
      setStatus('saving')
      saveBuffer(slug, code)
        .then(() => {
          lastSaved.current = code
          setStatus('saved')
        })
        .catch(() => setStatus('error'))
    }, SAVE_DEBOUNCE_MS)

    return () => clearTimeout(timer)
    // status is deliberately absent: including it would re-arm the timer on
    // every status transition and save in a loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, code])

  const reset = useCallback(() => {
    setCode(starterCode)
    lastSaved.current = starterCode
    setStatus('clean')
    // Drop the row entirely rather than storing the starter code, so an
    // untouched problem has no database row at all.
    resetBuffer(slug).catch(() => setStatus('error'))
  }, [slug, starterCode])

  return { code, setCode, status, reset }
}
