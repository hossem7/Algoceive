/*
  Playback state for every scene type. Kept as a pure reducer separate from the
  Player component so the stepping rules can be tested without rendering
  anything, and so a second surface (the Phase 4 trace view) can reuse them.

  stepCount lives in the state rather than being closed over, which keeps the
  reducer a plain function of (state, action) and lets `load` swap scenes
  without rebuilding the reducer.
*/

export const SPEEDS = [0.5, 1, 2] as const

export type Speed = (typeof SPEEDS)[number]

/** Milliseconds per step at 1x. Slow enough to read a caption. */
export const BASE_INTERVAL_MS = 1400

export type PlaybackState = {
  index: number
  playing: boolean
  speed: Speed
  stepCount: number
}

export type PlaybackAction =
  | { type: 'load'; stepCount: number }
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'toggle' }
  | { type: 'next' }
  | { type: 'previous' }
  | { type: 'seek'; index: number }
  | { type: 'restart' }
  | { type: 'setSpeed'; speed: Speed }
  /** The timer fired. Distinct from `next` because it stops at the end. */
  | { type: 'tick' }

export function initialPlayback(stepCount: number): PlaybackState {
  return { index: 0, playing: false, speed: 1, stepCount }
}

export function intervalMs(speed: Speed): number {
  return BASE_INTERVAL_MS / speed
}

const clamp = (index: number, stepCount: number) => Math.min(Math.max(index, 0), Math.max(stepCount - 1, 0))

export function playbackReducer(state: PlaybackState, action: PlaybackAction): PlaybackState {
  const lastIndex = Math.max(state.stepCount - 1, 0)

  switch (action.type) {
    case 'load':
      // A new scene starts from the beginning and paused. Autoplaying a hint
      // the moment it arrives means the first frames go by while the reader is
      // still on the prose above them.
      return { ...state, index: 0, playing: false, stepCount: action.stepCount }

    case 'play':
      // Pressing play on a finished animation replays it, which is what the
      // button appears to promise. Otherwise it would look broken.
      return { ...state, playing: true, index: state.index >= lastIndex ? 0 : state.index }

    case 'pause':
      return { ...state, playing: false }

    case 'toggle':
      return playbackReducer(state, { type: state.playing ? 'pause' : 'play' })

    // Stepping and scrubbing are manual control, so they take over from the
    // timer rather than fighting it.
    case 'next':
      return { ...state, index: clamp(state.index + 1, state.stepCount), playing: false }

    case 'previous':
      return { ...state, index: clamp(state.index - 1, state.stepCount), playing: false }

    case 'seek':
      return { ...state, index: clamp(action.index, state.stepCount), playing: false }

    case 'restart':
      return { ...state, index: 0 }

    case 'setSpeed':
      return { ...state, speed: action.speed }

    case 'tick':
      // Reaching the end stops playback rather than looping. A loop makes the
      // last frame hard to read, and the last frame is usually the answer.
      return state.index >= lastIndex
        ? { ...state, playing: false }
        : { ...state, index: state.index + 1 }
  }
}
