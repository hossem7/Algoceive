import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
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

  const [expanded, setExpanded] = useState(false)

  const busy = status === 'loading' || status === 'streaming'
  const unlockedIndex = HINT_LEVELS.indexOf(unlockedLevel)
  const latest = streaming ?? hints[hints.length - 1]

  // Escape closes, which is what every other overlay on the web does. Bound
  // only while open so it cannot swallow the key from the editor.
  useEffect(() => {
    if (!expanded) return

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExpanded(false)
    }

    document.addEventListener('keydown', onKey)
    // Stop the page behind the overlay scrolling with the wheel.
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [expanded])

  const panel = (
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
          <ExpandButton expanded={expanded} onClick={() => setExpanded((open) => !open)} />
        </div>
      </div>

      <div className={`min-h-0 flex-1 overflow-y-auto ${expanded ? 'space-y-10 p-6' : 'space-y-6 p-3'}`}>
        {hints.length === 0 && !streaming && !error && (
          <p className="text-sm text-ink-muted">
            Stuck? Start with a nudge. Each level tells you a little more, and every one comes with
            an animation you can step through.
          </p>
        )}

        {hints.map((hint, index) => (
          <HintBlock key={index} hint={hint} split={expanded} />
        ))}

        {streaming && <HintBlock hint={streaming} streaming split={expanded} />}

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

  if (!expanded) {
    return panel
  }

  /*
    Full screen rather than a centred dialog, because the thing being expanded
    is a solution listing beside its animation and both want real width.

    Portalled to the body rather than rendered in place: the panel lives inside
    a pane that scrolls, and a `fixed` child of a scrolling, transformed, or
    z-indexed ancestor is not reliably fixed to the viewport. Going through the
    body sidesteps every one of those cases.
  */
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Hints"
      className="fixed inset-0 z-50 flex flex-col bg-surface"
    >
      {panel}
    </div>,
    document.body,
  )
}

/**
 * Two arrows out, or two arrows in. Drawn inline because this is the only icon
 * in the app and a dependency for one glyph is a poor trade.
 */
function ExpandButton({ expanded, onClick }: { expanded: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={expanded ? 'Collapse hints (Esc)' : 'Expand hints'}
      aria-label={expanded ? 'Collapse hints' : 'Expand hints'}
      className="rounded p-1 text-ink-muted transition-colors hover:bg-surface-sunken hover:text-ink"
    >
      <svg
        viewBox="0 0 16 16"
        aria-hidden="true"
        className="size-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {expanded ? (
          <>
            <path d="M9.5 6.5h4M9.5 6.5v-4M9.5 6.5 14 2" />
            <path d="M6.5 9.5h-4M6.5 9.5v4M6.5 9.5 2 14" />
          </>
        ) : (
          <>
            <path d="M10 2h4v4M14 2l-4.5 4.5" />
            <path d="M6 14H2v-4M2 14l4.5-4.5" />
          </>
        )}
      </svg>
    </button>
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

/**
 * One hint: its prose, and the animation that goes with it.
 *
 * `split` puts the two side by side, which is only ever right in the expanded
 * view. It is driven by that state rather than by a viewport breakpoint because
 * the collapsed panel is a narrow column on what is usually a wide screen — a
 * `lg:` rule would fire there and wreck it.
 */
function HintBlock({
  hint,
  streaming,
  split,
}: {
  hint: Hint
  streaming?: boolean
  split?: boolean
}) {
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

      {/* Code gets the wider column: a C# listing is long lines, while an array
          animation is compact and mostly vertical. */}
      <div className={split ? 'grid items-start gap-8 xl:grid-cols-[3fr_2fr]' : undefined}>
        {/* min-w-0 or a long line in a code block blows the column out rather
            than scrolling inside it, which grid children do by default. */}
        <div className="min-w-0">
          <HintMarkdown highlightLine={codeLine}>{hint.text}</HintMarkdown>
        </div>

        {/* The scene arrives as its own block after the prose has streamed, so
            this simply appears when it is ready. Sticky in the split layout, so
            stepping the animation keeps the highlighted line in view instead of
            scrolling away from the code it is pointing at. */}
        {hint.scene && (
          <div className={split ? 'min-w-0 xl:sticky xl:top-0' : 'mt-4'}>
            <Player scene={hint.scene} onStepChange={handleStep} />
          </div>
        )}
      </div>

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
