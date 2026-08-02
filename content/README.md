# content

Everything the app teaches lives here as data, not code. Two kinds:

- `problems/*.json` — the Practice section, one file per problem.
- `topics/*.mdx` — the Learn section, one file per topic.
- `patterns.json` — the pattern taxonomy that groups problems in the UI.
- `support/*.cs` — shared C# type definitions (`ListNode`, `TreeNode`) that
  some problems compile against.

The server reads `problems/` and `patterns.json` at startup and serves them
over `/api/problems`. The client imports `topics/` directly at build time,
because MDX has to be compiled by the bundler.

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
