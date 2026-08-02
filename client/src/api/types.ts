/*
  Mirrors server/Models/Problem.cs. The shape is documented in
  content/README.md, which is the source of truth for both sides.
*/

import type { Scene } from '../scenes/types'

export type Difficulty = 'easy' | 'medium' | 'hard'

/** A raw JSON value, used for test args and expected results. */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue }

export type ProblemSummary = {
  slug: string
  title: string
  difficulty: Difficulty
  pattern: string
  leetcodeId: number | null
}

export type PatternGroup = {
  id: string
  title: string
  blurb: string
  order: number
  problems: ProblemSummary[]
}

export type Example = {
  input: string
  output: string
  explanation: string | null
}

export type Parameter = {
  name: string
  type: string
}

export type SolutionSignature = {
  method: string
  returnType: string
  parameters: Parameter[]
}

export type TestCase = {
  name: string
  args: JsonValue[]
  expected: JsonValue
}

export type Problem = {
  slug: string
  title: string
  difficulty: Difficulty
  pattern: string
  leetcodeId: number | null
  statement: string
  examples: Example[]
  constraints: string[]
  solution: SolutionSignature
  supportTypes: string[]
  starterCode: string
  tests: TestCase[]
  compare: 'exact' | 'unordered' | 'set'
  /** Phase 4 only. Present in the payload, unused by the client for now. */
  traceMapping: JsonValue
}

export type Buffer = {
  code: string
  updatedAt: string
}

/*
  Hints. Mirrors server/Endpoints/Hints.cs.
*/

/** In unlock order. The panel opens one at a time; the server records which. */
export const HINT_LEVELS = ['nudge', 'approach', 'pseudocode', 'solution'] as const

export type HintLevel = (typeof HINT_LEVELS)[number]

/** Ways to ask for the same level again when the first explanation missed. */
export const HINT_MODIFIERS = ['simpler', 'analogy', 'visual', 'formal'] as const

export type HintModifier = (typeof HINT_MODIFIERS)[number]

export type Hint = {
  level: HintLevel
  modifier: HintModifier | null
  text: string
  /** Null when the response carried no scene, or the scene failed validation. */
  scene: Scene | null
  createdAt: string
}

/**
 * A hint committed to content/hints rather than generated per request. Mirrors
 * server/Models/AuthoredHint.cs. No `modifier`, because a committed file answers
 * the level and nothing else — "explain that again, differently" is the one part
 * of the panel that still has to ask Claude.
 */
export type AuthoredHint = {
  level: HintLevel
  text: string
  scene: Scene | null
}

/** Reported per response so a broken prompt cache is visible, not just logged. */
export type HintUsage = {
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
}
