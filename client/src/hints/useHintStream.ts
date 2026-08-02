import { useCallback, useEffect, useRef, useState } from 'react'
import { getAuthoredHints, getHints, readAuthoredHint, resetHints } from '../api/client'
import {
  HINT_LEVELS,
  type AuthoredHint,
  type Hint,
  type HintLevel,
  type HintModifier,
  type HintUsage,
} from '../api/types'
import type { Scene } from '../scenes/types'

export type HintStatus = 'idle' | 'loading' | 'streaming' | 'error'

/**
 * Consumes the SSE stream from POST /api/hint.
 *
 * fetch rather than EventSource, because EventSource can only issue a GET and
 * the request carries the problem, the level, and the whole editor buffer.
 * The wire format is still standard SSE, so this parser stays small.
 */
export function useHintStream(slug: string, getCode: () => string) {
  const [hints, setHints] = useState<Hint[]>([])
  const [streaming, setStreaming] = useState<Hint | null>(null)
  const [status, setStatus] = useState<HintStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const [usage, setUsage] = useState<HintUsage | null>(null)

  // The committed hints for this problem, keyed by level. Empty for a problem
  // whose hints have not been authored yet, which sends every level to Claude
  // exactly as before.
  const [authored, setAuthored] = useState<Map<HintLevel, AuthoredHint>>(new Map())

  const abort = useRef<AbortController | null>(null)

  // Read through a ref so `request` does not change identity every keystroke,
  // which would restart any effect depending on it.
  const codeRef = useRef(getCode)
  codeRef.current = getCode

  useEffect(() => {
    let active = true

    getHints(slug)
      .then((earned) => {
        if (active) setHints(earned)
      })
      // A failed restore is not worth an error banner: the panel still works,
      // it just starts empty.
      .catch(() => undefined)

    getAuthoredHints(slug)
      .then((committed) => {
        if (active) setAuthored(new Map(committed.map((hint) => [hint.level, hint])))
      })
      // Losing these costs money rather than correctness: every level falls
      // through to the live path, which is what used to happen anyway.
      .catch(() => undefined)

    return () => {
      active = false
      abort.current?.abort()
      abort.current = null
    }
  }, [slug])

  const stop = useCallback(() => {
    abort.current?.abort()
    abort.current = null
    setStreaming(null)
    setStatus('idle')
  }, [])

  const request = useCallback(
    async (level: HintLevel, modifier?: HintModifier) => {
      /*
        Three ways a level can be answered, cheapest first.

        A level already on screen is a re-click, not a new request. Before the
        authored hints existed this silently billed a second call and appended a
        duplicate below the first.
      */
      if (!modifier && hints.some((hint) => hint.level === level && hint.modifier === null)) {
        return
      }

      // A committed hint costs nothing and arrives instantly. The POST records
      // it as a conversation turn rather than fetching it — the text is already
      // in hand — so the unlock ladder survives a reload and a later modifier
      // knows what it is rephrasing.
      const committed = !modifier ? authored.get(level) : undefined
      if (committed) {
        setError(null)
        setHints((previous) => [
          ...previous,
          {
            level,
            modifier: null,
            text: committed.text,
            scene: committed.scene,
            createdAt: new Date().toISOString(),
          },
        ])
        readAuthoredHint(slug, level).catch(() => undefined)
        return
      }

      // Everything else is genuinely per reader: a regeneration modifier, or a
      // problem nobody has authored hints for yet.
      abort.current?.abort()
      const controller = new AbortController()
      abort.current = controller

      setError(null)
      setStatus('loading')
      setStreaming({ level, modifier: modifier ?? null, text: '', scene: null, createdAt: '' })

      let response: Response
      try {
        response = await fetch('/api/hint', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug, level, code: codeRef.current(), modifier: modifier ?? null }),
          signal: controller.signal,
        })
      } catch {
        if (controller.signal.aborted) return
        setStreaming(null)
        setStatus('error')
        setError('Could not reach the server. Is it running?')
        return
      }

      // Failures before the stream opens are plain JSON, which is how the
      // missing API key case explains itself.
      if (!response.ok || !response.body) {
        const detail = await response
          .json()
          .then((body: { error?: string }) => body.error)
          .catch(() => undefined)

        setStreaming(null)
        setStatus('error')
        setError(detail ?? `The hint request failed with ${response.status}.`)
        return
      }

      setStatus('streaming')

      let text = ''
      let scene: Scene | null = null

      try {
        for await (const event of readEvents(response.body, controller.signal)) {
          switch (event.name) {
            case 'text':
              text += (event.data as { text: string }).text
              setStreaming({ level, modifier: modifier ?? null, text, scene, createdAt: '' })
              break

            case 'scene':
              scene = event.data as Scene
              setStreaming({ level, modifier: modifier ?? null, text, scene, createdAt: '' })
              break

            case 'usage':
              setUsage(event.data as HintUsage)
              break

            case 'error':
              setStatus('error')
              setError((event.data as { error: string }).error)
              setStreaming(null)
              return

            case 'done':
              setHints((previous) => [
                ...previous,
                { level, modifier: modifier ?? null, text, scene, createdAt: new Date().toISOString() },
              ])
              setStreaming(null)
              setStatus('idle')
              return
          }
        }
      } catch {
        if (controller.signal.aborted) return
        setStatus('error')
        setError('The hint stream ended unexpectedly.')
        setStreaming(null)
        return
      }

      // The stream closed without a done event, which means the server went
      // away mid response. Keep what arrived rather than discarding it.
      if (!controller.signal.aborted) {
        setStreaming(null)
        setStatus('idle')
        if (text) {
          setHints((previous) => [
            ...previous,
            { level, modifier: modifier ?? null, text, scene, createdAt: new Date().toISOString() },
          ])
        }
      }
    },
    [slug, hints, authored],
  )

  const reset = useCallback(async () => {
    stop()
    await resetHints(slug)
    setHints([])
    setError(null)
    setUsage(null)
  }, [slug, stop])

  return {
    hints,
    streaming,
    status,
    error,
    usage,
    request,
    stop,
    reset,
    unlockedLevel: unlockedLevel(hints),
  }
}

/**
 * How far down the ladder the user has earned. Levels open one at a time so a
 * person asking for a nudge cannot land on the full solution by accident, which
 * is the failure mode that makes hint systems useless.
 */
export function unlockedLevel(hints: Hint[]): HintLevel {
  const reached = hints.reduce((highest, hint) => Math.max(highest, HINT_LEVELS.indexOf(hint.level)), -1)

  // One past the deepest level seen, capped at the last one.
  return HINT_LEVELS[Math.min(reached + 1, HINT_LEVELS.length - 1)]
}

type SseEvent = { name: string; data: unknown }

/**
 * Splits an SSE body into events. Only the `event:` and `data:` fields are
 * used; this stream has no ids and does not reconnect, so `id:` and `retry:`
 * would be dead weight.
 */
async function* readEvents(body: ReadableStream<Uint8Array>, signal: AbortSignal): AsyncGenerator<SseEvent> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })

      // A blank line terminates an event. Anything after the last one is a
      // partial event, so it stays in the buffer for the next chunk.
      let boundary = buffer.indexOf('\n\n')
      while (boundary !== -1) {
        const block = buffer.slice(0, boundary)
        buffer = buffer.slice(boundary + 2)

        const event = parseEvent(block)
        if (event) yield event

        boundary = buffer.indexOf('\n\n')
      }
    }
  } finally {
    reader.cancel().catch(() => undefined)
  }
}

function parseEvent(block: string): SseEvent | null {
  let name = 'message'
  const data: string[] = []

  for (const line of block.split('\n')) {
    if (line.startsWith('event:')) name = line.slice(6).trim()
    else if (line.startsWith('data:')) data.push(line.slice(5).trim())
  }

  if (data.length === 0) return null

  try {
    return { name, data: JSON.parse(data.join('\n')) }
  } catch {
    // A malformed frame is not worth tearing the stream down for. Skip it and
    // let the rest of the hint through.
    return null
  }
}
