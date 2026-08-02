# content

Everything the app teaches lives here as data, not code. Two kinds:

- `problems/*.json` — the Practice section, one file per problem.
- `hints/*.json` — the four hint levels for a problem, written once instead of
  generated per request.
- `topics/*.mdx` — the Learn section, one file per topic.
- `scenes/*.json` — standalone animations that topic prose can embed.
- `patterns.json` — the pattern taxonomy that groups problems in the UI.
- `support/*.cs` — shared C# type definitions (`ListNode`, `TreeNode`) that
  some problems compile against.

The server reads `problems/`, `hints/` and `patterns.json` at startup and serves
them over `/api/problems`. The client imports `topics/` and `scenes/` directly at
build time, because MDX has to be compiled by the bundler and a topic page should
not need the API running to draw its own figures.

`scenes/` is the one directory both sides read. The server does not serve it —
it loads it only to validate it, so a scene with a pointer off the end of its
data fails `dotnet test` rather than reaching a reader as a broken figure.

## Problem schema

```jsonc
{
  "slug": "two-sum",              // URL segment, matches the filename
  "title": "Two Sum",
  "difficulty": "easy",           // easy | medium | hard
  "pattern": "arrays-hashing",    // must exist in patterns.json
  "leetcodeId": 1,                // for cross reference, optional

  "statement": "markdown",        // the problem text
  "examples": [
    { "input": "nums = [2,7,11,15], target = 9", "output": "[0,1]",
      "explanation": "optional prose" }
  ],
  "constraints": ["2 <= nums.length <= 10^4"],

  "solution": {
    "method": "TwoSum",
    "returnType": "int[]",
    "parameters": [
      { "name": "nums", "type": "int[]" },
      { "name": "target", "type": "int" }
    ]
  },
  "supportTypes": [],             // e.g. ["ListNode"], compiled in by Phase 3
  "starterCode": "public class Solution { ... }",

  "tests": [
    { "name": "example 1", "args": [[2, 7, 11, 15], 9], "expected": [0, 1] }
  ],
  "compare": "exact",             // exact | unordered | set

  "traceMapping": {               // Phase 4 only, unused until then
    "sceneType": "array",
    "collection": "nums",
    "pointers": ["left", "right"]
  }
}
```

### Notes on the fields

`args` holds real JSON values, not strings. The declared `parameters[].type`
tells the Phase 3 harness what C# type to deserialize each one into, so
`[2,7,11,15]` becomes an `int[]` and a linked list problem's `[1,2,3]` becomes
a `ListNode` chain. Keeping them as values rather than C# literals means the
client can render them without a parser.

`compare` decides how a Phase 3 run judges output. `exact` is positional,
`unordered` sorts both sides first, `set` ignores duplicates too. Problems
like 3Sum that accept any ordering need `unordered`.

`traceMapping` is the one small per problem mapping that turns a raw Phase 4
step list into a scene. It names the collection to draw and which locals are
pointers. It is authored now, alongside the problem, because the information
is freshest here even though nothing reads it until Phase 4.

## Hint schema

One file per problem, named for its slug. Optional: a problem with no hints file
falls through to the Claude path, so these can be authored a few at a time.

```jsonc
{
  "slug": "two-sum",
  "hints": [
    {
      "level": "nudge",             // nudge | approach | pseudocode | solution
      "text": "markdown prose",
      "scene": { "sceneType": "array", "title": "...", "data": [], "steps": [] }
    }
    // ...one entry per level, at most one each
  ]
}
```

These exist because the four levels say the same thing to every reader. Two
Sum's nudge does not depend on who is asking, so paying for it per request buys
nothing but latency. Regeneration modifiers — simpler, analogy, more visual,
more formal — still go to Claude, because "explain that again, differently" is
the one part of the panel that genuinely depends on the reader.

Write them with `node tools/generate-hints.mjs <slug>` against a running server,
then read what it produced before committing. That review is the whole point of
moving them out of the request path; the generator is a first draft, not an
oracle. Each `scene` goes through the same `SceneValidator` as a generated one,
so a hand edited index is caught at startup.

## Scene schema

One file per animation, in `scenes/`. The filename is the id. The shape is the
scene schema documented in `docs/plan.md` and mirrored by
`client/src/scenes/types.ts`.

Topic prose embeds one by name, with no import:

```mdx
<SceneFigure
  name="two-pointers-converging"
  caption="Optional line under the figure."
/>
```

`SceneFigure` is passed into MDX by `routes/Topic.tsx`, which is what keeps
content files free of relative paths into the client. A name with no matching
file renders a visible error rather than an empty gap.

## Topic schema

Each `topics/*.mdx` file exports a `meta` object and then writes prose:

```mdx
export const meta = {
  slug: 'two-pointers',
  title: 'Two pointers',
  summary: 'One line shown in the topic list.',
  order: 2,
  related: ['two-sum', 'valid-palindrome'],   // problem slugs
}

# Two pointers

Prose goes here.
```

`related` links a topic to the problems that exercise it, which is what
renders the "practice this" list at the bottom of a topic page.
