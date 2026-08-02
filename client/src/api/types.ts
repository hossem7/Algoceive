/*
  Mirrors server/Models/Problem.cs. The shape is documented in
  content/README.md, which is the source of truth for both sides.
*/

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
