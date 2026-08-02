import { useCallback, useState } from 'react'
import {
  HINT_LEVELS,
  HINT_MODIFIERS,
  type Hint,
  type HintLevel,
  type HintModifier,
} from '../api/types'
import { Player } from '../scenes'
import type { Step } from '../scenes/types'
import { HintMarkdown } from './HintMarkdown'
import { useHintStream } from './useHintStream'

const LEVEL_LABELS: Record<HintLevel, string> = {
  nudge: 'Nudge',
  approach: 'Approach',
  pseudocode: 'Pseudocode',
  solution: 'Solution',
}

const LEVEL_BLURBS: Record<HintLevel, string> = {
  nudge: 'One push in the right direction',
  approach: 'The pattern, and why this problem invites it',
  pseudocode: 'The algorithm, in steps',
  solution: 'Working C#, explained',
}

const MODIFIER_LABELS: Record<HintModifier, string> = {
  simpler: 'Simpler',
  analogy: 'Use an analogy',
  visual: 'More visual',
  formal: 'More formal',
}

export function HintPanel({
  slug,
  getCode,
}: {
  slug: string
  /** Read lazily so the panel does not re-render on every keystroke. */
  getCode: () => string
}) {
  const { hints, streaming, status, error, usage, request, stop, reset, unlockedLevel } =
    useHintStream(slug, getCode)

  const busy = status === 'loading' || status === 'streaming'
  const unlockedIndex = HINT_LEVELS.indexOf(unlockedLevel)
  const latest = streaming ?? hints[hints.length - 1]

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-line px-3 py-2">
        <h2 className="text-sm font-medium text-ink">Hints</h2>
        <div className="flex items-center gap-3">
          {usage && <CacheIndicator cacheRead={usage.cacheRead} />}
          {hints.length > 0 && (
            <button
              type="button"
              onClick={reset}
              className="rounded px-2 py-1 text-xs text-ink-muted transition-colors hover:bg-surface-sunken hover:text-ink"
            >
              Start over
            </button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-3">
        {hints.length === 0 && !streaming && !error && (
          <p className="text-sm text-ink-muted">
            Stuck? Start with a nudge. Each level tells you a little more, and every one comes with
            an animation you can step through.
          </p>
        )}

        {hints.map((hint, index) => (
          <HintBlock key={index} hint={hint} />
        ))}

        {streaming && <HintBlock hint={streaming} streaming />}

        {status === 'loading' && (
          <p className="font-mono text-xs text-ink-faint">Thinking...</p>
        )}

        {error && (
          <p className="rounded border border-pointer-b/40 bg-surface-raised p-3 text-sm text-pointer-b">
            {error}
          </p>
        )}
      </div>

      <div className="border-t border-line p-3">
        {busy ? (
          <button
            type="button"
            onClick={stop}
            className="w-full rounded border border-line px-3 py-2 text-sm text-ink-muted transition-colors hover:bg-surface-sunken hover:text-ink"
          >
            Stop
          </button>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-1.5">
              {HINT_LEVELS.map((level, index) => (
                <LevelButton
                  key={level}
                  level={level}
                  // The next level opens only once the one before it has been
                  // read. Landing on the full solution by accident wastes the
                  // problem, and there is no undoing having seen it.
                  locked={index > unlockedIndex}
                  onClick={() => request(level)}
                />
              ))}
            </div>

            {latest && (
              <div className="mt-3">
                <span className="text-xs text-ink-faint">Didn't land? Ask again:</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {HINT_MODIFIERS.map((modifier) => (
                    <button
                      key={modifier}
                      type="button"
                      onClick={() => request(latest.level, modifier)}
                      className="rounded border border-line px-2 py-1 text-xs text-ink-muted transition-colors hover:bg-surface-sunken hover:text-ink"
                    >
                      {MODIFIER_LABELS[modifier]}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

function LevelButton({
  level,
  locked,
  onClick,
}: {
  level: HintLevel
  locked: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={locked}
      title={locked ? 'Read the level before this one first' : LEVEL_BLURBS[level]}
      className="rounded border border-line px-3 py-2 text-left transition-colors enabled:hover:bg-surface-sunken disabled:opacity-35"
    >
      <span className="block text-sm text-ink">{LEVEL_LABELS[level]}</span>
      <span className="block text-xs text-ink-faint">{LEVEL_BLURBS[level]}</span>
    </button>
  )
}

function HintBlock({ hint, streaming }: { hint: Hint; streaming?: boolean }) {
  // Each hint owns the highlight for its own code block, so several hints can
  // sit in the scroll without their animations fighting over one marker.
  const [codeLine, setCodeLine] = useState(0)

  // Stable identity, so Player's step effect does not refire every render.
  const handleStep = useCallback((step: Step) => setCodeLine(step.codeLine), [])

  return (
    <article>
      <div className="mb-2 flex items-baseline gap-2">
        <span className="font-mono text-xs tracking-wide text-ink-faint uppercase">
          {LEVEL_LABELS[hint.level]}
        </span>
        {hint.modifier && (
          <span className="font-mono text-xs text-ink-faint">
            ({MODIFIER_LABELS[hint.modifier]})
          </span>
        )}
      </div>

      <HintMarkdown highlightLine={codeLine}>{hint.text}</HintMarkdown>

      {/* The scene arrives as its own block after the prose has streamed, so
          this simply appears when it is ready. */}
      {hint.scene && (
        <div className="mt-4">
          <Player scene={hint.scene} onStepChange={handleStep} />
        </div>
      )}

      {streaming && !hint.scene && hint.text.length > 0 && (
        <p className="mt-3 font-mono text-xs text-ink-faint">Drawing the animation...</p>
      )}
    </article>
  )
}

/**
 * The one cost signal worth putting on screen. A cache read of zero on a follow
 * up request means the cached system prefix was invalidated, and every hint
 * from then on costs roughly ten times what it should.
 */
function CacheIndicator({ cacheRead }: { cacheRead: number }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <button
      type="button"
      onClick={() => setExpanded((open) => !open)}
      title={
        cacheRead > 0
          ? `${cacheRead.toLocaleString()} cached prompt tokens read on the last request`
          : 'The last request read nothing from the prompt cache'
      }
      className={`font-mono text-xs ${cacheRead > 0 ? 'text-ink-faint' : 'text-pointer-b'}`}
    >
      {expanded ? `cache ${cacheRead.toLocaleString()}` : cacheRead > 0 ? 'cached' : 'uncached'}
    </button>
  )
}
