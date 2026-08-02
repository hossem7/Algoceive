import { useEffect, useReducer } from 'react'
// Imported from the module rather than the barrel, which re-exports Player.
import { SceneView } from './SceneView'
import {
  initialPlayback,
  intervalMs,
  playbackReducer,
  SPEEDS,
  type Speed,
} from './playback'
import type { Scene, Step } from './types'

/**
 * Playback for every scene type. Renderers draw one frame and know nothing
 * about time; this owns play, pause, step, scrub and speed for all of them.
 */
export function Player({
  scene,
  onStepChange,
}: {
  scene: Scene
  /** Fires on every frame change so the editor can highlight the current line. */
  onStepChange?: (step: Step) => void
}) {
  const [state, dispatch] = useReducer(playbackReducer, scene.steps.length, initialPlayback)

  // Rewind when a different scene arrives. Regenerating a hint replaces the
  // scene under a Player that is otherwise mid animation.
  useEffect(() => {
    dispatch({ type: 'load', stepCount: scene.steps.length })
  }, [scene])

  useEffect(() => {
    if (!state.playing) return

    const timer = setInterval(() => dispatch({ type: 'tick' }), intervalMs(state.speed))
    return () => clearInterval(timer)
  }, [state.playing, state.speed])

  const step = scene.steps[state.index]

  useEffect(() => {
    if (step) onStepChange?.(step)
  }, [step, onStepChange])

  if (!step) return null

  const lastIndex = scene.steps.length - 1

  return (
    <div className="rounded-lg border border-line bg-surface-raised p-3">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-medium text-ink">{scene.title}</h3>
        <span className="shrink-0 font-mono text-xs text-ink-faint">
          {state.index + 1}/{scene.steps.length}
        </span>
      </div>

      <SceneView scene={scene} step={step} />

      {/* Reserves two lines so the frame does not resize as captions change
          length, which would make the whole panel jump on every step. */}
      <p className="mt-3 min-h-[2.5rem] text-sm text-ink-muted">{step.caption}</p>

      {step.vars.length > 0 && (
        <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          {step.vars.map((variable) => (
            <div key={variable.name} className="flex gap-1.5 font-mono text-xs">
              <dt className="text-ink-faint">{variable.name}</dt>
              <dd className="text-ink">{variable.value}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="mt-3 flex items-center gap-2">
        <Control
          label="Restart"
          onClick={() => dispatch({ type: 'seek', index: 0 })}
          disabled={state.index === 0}
        >
          <path d="M4 3v10M13 3 6 8l7 5V3Z" />
        </Control>

        <Control
          label="Previous step"
          onClick={() => dispatch({ type: 'previous' })}
          disabled={state.index === 0}
        >
          <path d="M10 3 4 8l6 5V3Z" />
        </Control>

        <Control
          label={state.playing ? 'Pause' : 'Play'}
          onClick={() => dispatch({ type: 'toggle' })}
          primary
        >
          {state.playing ? <path d="M5 3h2v10H5zM9 3h2v10H9z" /> : <path d="M5 3l7 5-7 5V3Z" />}
        </Control>

        <Control
          label="Next step"
          onClick={() => dispatch({ type: 'next' })}
          disabled={state.index === lastIndex}
        >
          <path d="M6 3l6 5-6 5V3Z" />
        </Control>

        <input
          type="range"
          min={0}
          max={lastIndex}
          value={state.index}
          onChange={(event) => dispatch({ type: 'seek', index: Number(event.target.value) })}
          aria-label="Scrub steps"
          className="min-w-0 flex-1"
          style={{ accentColor: 'var(--color-pointer-a)' }}
        />

        <div className="flex shrink-0 gap-0.5 rounded border border-line p-0.5">
          {SPEEDS.map((speed) => (
            <button
              key={speed}
              type="button"
              onClick={() => dispatch({ type: 'setSpeed', speed: speed as Speed })}
              aria-pressed={state.speed === speed}
              className={`rounded px-1.5 py-0.5 font-mono text-[0.625rem] transition-colors ${
                state.speed === speed
                  ? 'bg-surface-sunken text-ink'
                  : 'text-ink-faint hover:text-ink-muted'
              }`}
            >
              {speed}x
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function Control({
  label,
  onClick,
  disabled,
  primary,
  children,
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  primary?: boolean
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={`rounded p-1.5 transition-colors disabled:opacity-30 ${
        primary
          ? 'bg-surface-sunken text-ink hover:bg-line'
          : 'text-ink-muted hover:bg-surface-sunken hover:text-ink'
      }`}
    >
      <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true">
        {children}
      </svg>
    </button>
  )
}
