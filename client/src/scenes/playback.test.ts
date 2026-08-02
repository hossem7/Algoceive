import { describe, expect, it } from 'vitest'
import {
  BASE_INTERVAL_MS,
  initialPlayback,
  intervalMs,
  playbackReducer,
  type PlaybackAction,
  type PlaybackState,
} from './playback'

/*
  The reducer is the whole of playback: Player only owns a timer and some
  buttons. So these cover the rules a viewer would notice if they broke —
  manual control winning over the timer, the end of an animation staying put,
  and a newly arrived hint not playing itself past the reader.
*/

const STEPS = 5
const LAST = STEPS - 1

const state = (overrides: Partial<PlaybackState> = {}): PlaybackState => ({
  ...initialPlayback(STEPS),
  ...overrides,
})

/** Applies actions in order, so a test can describe a sequence rather than a step. */
const run = (start: PlaybackState, ...actions: PlaybackAction[]) =>
  actions.reduce(playbackReducer, start)

describe('initialPlayback', () => {
  it('starts at the first step, paused, at 1x', () => {
    expect(initialPlayback(STEPS)).toEqual({ index: 0, playing: false, speed: 1, stepCount: STEPS })
  })
})

describe('intervalMs', () => {
  it('scales the base interval by speed', () => {
    expect(intervalMs(1)).toBe(BASE_INTERVAL_MS)
    expect(intervalMs(2)).toBe(BASE_INTERVAL_MS / 2)
    expect(intervalMs(0.5)).toBe(BASE_INTERVAL_MS * 2)
  })
})

describe('load', () => {
  it('rewinds and pauses, so a hint does not play itself while you read the prose', () => {
    const next = playbackReducer(state({ index: 3, playing: true }), { type: 'load', stepCount: 9 })

    expect(next).toMatchObject({ index: 0, playing: false, stepCount: 9 })
  })

  it('keeps the chosen speed across scenes', () => {
    const next = playbackReducer(state({ speed: 2 }), { type: 'load', stepCount: 9 })

    expect(next.speed).toBe(2)
  })
})

describe('play and pause', () => {
  it('plays from where it was paused', () => {
    expect(playbackReducer(state({ index: 2 }), { type: 'play' })).toMatchObject({
      index: 2,
      playing: true,
    })
  })

  it('replays from the start when the animation has finished', () => {
    // Otherwise pressing play on a finished scene appears to do nothing.
    expect(playbackReducer(state({ index: LAST }), { type: 'play' })).toMatchObject({
      index: 0,
      playing: true,
    })
  })

  it('pauses without moving', () => {
    expect(playbackReducer(state({ index: 2, playing: true }), { type: 'pause' })).toMatchObject({
      index: 2,
      playing: false,
    })
  })

  it('toggles in both directions', () => {
    const playing = playbackReducer(state(), { type: 'toggle' })
    expect(playing.playing).toBe(true)

    expect(playbackReducer(playing, { type: 'toggle' }).playing).toBe(false)
  })
})

describe('manual stepping', () => {
  it('advances and pauses, so the timer cannot fight the button', () => {
    expect(playbackReducer(state({ playing: true }), { type: 'next' })).toMatchObject({
      index: 1,
      playing: false,
    })
  })

  it('goes back and pauses', () => {
    expect(playbackReducer(state({ index: 3, playing: true }), { type: 'previous' })).toMatchObject({
      index: 2,
      playing: false,
    })
  })

  it('stops at the last step rather than running off the end', () => {
    expect(playbackReducer(state({ index: LAST }), { type: 'next' }).index).toBe(LAST)
  })

  it('stops at the first step rather than going negative', () => {
    expect(playbackReducer(state({ index: 0 }), { type: 'previous' }).index).toBe(0)
  })
})

describe('seek', () => {
  it('scrubs to a step and pauses', () => {
    expect(playbackReducer(state({ playing: true }), { type: 'seek', index: 3 })).toMatchObject({
      index: 3,
      playing: false,
    })
  })

  it.each([
    ['past the end', 99, LAST],
    ['before the start', -4, 0],
  ])('clamps a seek %s', (_name, index, expected) => {
    expect(playbackReducer(state(), { type: 'seek', index }).index).toBe(expected)
  })
})

describe('restart', () => {
  it('rewinds without touching playback, so restarting mid-play keeps playing', () => {
    expect(playbackReducer(state({ index: 4, playing: true }), { type: 'restart' })).toMatchObject({
      index: 0,
      playing: true,
    })
  })
})

describe('setSpeed', () => {
  it('changes speed without moving or stopping', () => {
    expect(playbackReducer(state({ index: 2, playing: true }), { type: 'setSpeed', speed: 2 })).toEqual({
      index: 2,
      playing: true,
      speed: 2,
      stepCount: STEPS,
    })
  })
})

describe('tick', () => {
  it('advances one step and keeps playing', () => {
    expect(playbackReducer(state({ playing: true }), { type: 'tick' })).toMatchObject({
      index: 1,
      playing: true,
    })
  })

  it('stops on the last step instead of looping, because that frame is the answer', () => {
    expect(playbackReducer(state({ index: LAST, playing: true }), { type: 'tick' })).toMatchObject({
      index: LAST,
      playing: false,
    })
  })

  it('plays a whole scene through to a stop', () => {
    const ticks: PlaybackAction[] = Array.from({ length: STEPS + 3 }, () => ({ type: 'tick' }))

    expect(run(playbackReducer(state(), { type: 'play' }), ...ticks)).toMatchObject({
      index: LAST,
      playing: false,
    })
  })
})

describe('a scene with no steps', () => {
  /*
    SceneValidator rejects an empty scene, so this should be unreachable through
    the hint path. It stays covered because the reducer is also what the Phase 4
    trace view will use, and a traced run that produced no steps is an ordinary
    outcome there — an off by one in the clamp would be a crash, not a blank.
  */
  const empty = initialPlayback(0)

  it.each<PlaybackAction>([
    { type: 'next' },
    { type: 'previous' },
    { type: 'tick' },
    { type: 'seek', index: 5 },
    { type: 'play' },
  ])('holds index at 0 for $type', (action) => {
    expect(playbackReducer(empty, action).index).toBe(0)
  })

  it('does not sit there playing nothing', () => {
    expect(run(empty, { type: 'play' }, { type: 'tick' }).playing).toBe(false)
  })
})
