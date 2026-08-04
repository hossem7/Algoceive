# Algoceive build plan

## Why this exists

LeetCode's interface and the "grind until it clicks" model do not work well
for everyone. Motivation runs out before the concepts land. The fix is not
more discipline, it is a better teaching surface: write your solution in C#,
and get hints beside it that explain the concept with animated visuals rather
than walls of text. If an explanation does not land, ask for it a different
way and it gets regenerated.

Two sections. Learn covers DSA concepts by topic. Practice holds the Blind 75,
grouped by pattern.

## How the animations work

This was the open question at the start, so it is worth stating plainly.

Claude never draws anything. It returns a validated JSON scene trace, and the
app animates that trace using a small set of hand built React renderers. The
benefits are concrete: roughly one second to render instead of ten, cheap in
tokens, visually consistent across all 75 problems, and structurally unable to
produce a broken frame.

The same scene format is later produced by your own C# code once it runs
through the tracer, so the animation ends up showing your algorithm rather
than a canned example.

## Decisions

| Decision | Choice |
|---|---|
| Visuals | Scene schema plus about 8 prebuilt renderers |
| Code execution | Run and Roslyn instrument C# to drive the visuals, phased |
| Stack | Vite React 19 SPA plus ASP.NET Core 9 API |
| Repo | hossem7/Algoceive, private |
| Persistence | SQLite with EF Core |
| UI libraries | Tailwind 4, Motion, Monaco |
| Deploy | Vercel for the SPA, Fly.io for the API |

## Layout

```
algoceive/
  client/                      Vite, React 19, TypeScript
    src/
      scenes/                  the visual engine
        types.ts               Scene and Step discriminated union
        Player.tsx             play, pause, step, scrub, speed
        ArrayScene.tsx  SlidingWindowScene.tsx  StackScene.tsx
        TreeScene.tsx   GraphScene.tsx  LinkedListScene.tsx
        GridScene.tsx   DPTableScene.tsx
        index.ts               sceneType to component registry
      hints/
        HintPanel.tsx          streamed markdown plus inline scene view
        useHintStream.ts       SSE consumer
      editor/EditorPane.tsx    Monaco, C# mode
      routes/                  /learn/:topic and /problems/:slug
  server/                      ASP.NET Core 9 minimal API
    Endpoints/  Health.cs  Hints.cs  Run.cs  Problems.cs
    Services/   ClaudeClient.cs  SceneValidator.cs
    Runner/     Instrumentor.cs  Compiler.cs  ProcessHost.cs  TraceMapper.cs
    Data/       AppDbContext.cs
  content/
    problems/*.json            metadata, tests, traceMapping
    topics/*.mdx               Learn section
```

The API key can never ship to the browser, so every Claude call goes through
`POST /api/hint`, which streams SSE back to the client.

## The scene schema

One shape, produced by both Claude and your executed code. This is what makes
the tracer phase cheap to build.

```jsonc
{
  "sceneType": "array",       // one of the eight renderers
  "title": "Two pointers converging",
  "data": ["2", "7", "11", "15"],
  "edges": [],                // tree and graph only: {from, to, label} by index
  "columns": 0,               // grid and dpTable only: row width, read row major
  "steps": [
    {
      "caption": "sum = 17 > 9, move R left",
      "cells": [],            // what the structure holds now, or empty for unchanged
      "highlight": [0, 3],
      "pointers": [{ "name": "L", "index": 0 }, { "name": "R", "index": 3 }],
      "vars": [{ "name": "sum", "value": "17" }],
      "windowStart": -1,
      "windowEnd": -1,
      "codeLine": 7
    }
  ]
}
```

Three fields carry the six renderers beyond the linear pair, and they were
added in exactly the shape this section predicted.

`edges` is the flat adjacency list, because structured output does not do
recursion: a node is an index into `data` and its children are edges out of it.
Tree layout is derived rather than authored — asking a model to invent
coordinates is the sort of thing a reader spots instantly.

`columns` turns `data` into a table read row major, which is all `grid` and
`dpTable` need to differ from a row.

`steps[].cells` is the one that was not obvious. An array's contents are fixed
and only the annotations move, which is why `data` alone carried the first two
renderers. A stack pushes and pops, a DP table fills in, and a linked list
rewires — for those the values *are* the animation, so a frame has to be able
to state its own. Indices in `highlight`, `pointers` and the window are into
whichever of the two is in force for that frame, which is why validation is per
frame rather than per scene.

Each renderer consumes a sceneType specific steps array. Player owns playback
for all of them. The codeLine field drives a synchronized highlight in the
Monaco editor, which is the single most useful feature for a beginner and is
nearly free once the schema carries it.

Two constraints from the Claude structured output rules shape this design.

First, recursive schemas are not supported. Trees and graphs have to be flat
node arrays with index references, not nested objects. Build TreeScene and
GraphScene around adjacency lists from day one, because retrofitting this
later is painful.

Second, numeric and length constraints such as minimum and maxItems are not
enforced by the API. SceneValidator range checks indices on the server before
a scene reaches the client, and clamps rather than throwing.

## Claude integration

Package: `Anthropic`. Model: `claude-sonnet-5`.

Opus 5 was the original choice and the first billed run priced it: five requests
on Two Sum, the four levels plus one regeneration, came to $0.28. Output was 84%
of that, so prompt caching could never have been the lever — the cached prefix
is 2809 tokens against 9515 tokens generated. Sonnet 5 does the same work for
roughly 40% of the cost and needs no other change, because it takes the same
adaptive thinking, the same effort ladder, and the same strict tool.

Not Haiku 4.5, which is cheaper still. Its minimum cacheable prefix is 4096
tokens and the tutor prompt is under that, so caching would stop working
silently rather than failing loudly, and the whole cost model in this section
would quietly become fiction. It also predates adaptive thinking and the effort
parameter. Sonnet 5's minimum is 1024, well under the prompt.

One model per conversation, whatever the choice. Splitting by level — a cheap
model for the nudge, an expensive one for the solution — looks obvious and does
not work: caches are model scoped, all four levels of a problem share one
conversation, and every switch would mean a cold cache and a fresh write.

```csharp
var parameters = new MessageCreateParams
{
    Model = "claude-sonnet-5",
    MaxTokens = 8000,
    Thinking = new ThinkingConfigAdaptive(),
    OutputConfig = new OutputConfig { Effort = Effort.Medium },
    System = new List<TextBlockParam> {
        new() { Text = tutorSystemPrompt, CacheControl = new CacheControlEphemeral() }
    },
    Tools = [ renderSceneTool ],
    Messages = conversation,
};

await foreach (var ev in client.Messages.CreateStreaming(parameters))
{
    if (ev.TryPickContentBlockDelta(out var d) && d.Delta.TryPickText(out var t))
        await sse.SendTextDelta(t.Text);
}
```

Why a tool rather than a JSON output format: with a `render_scene` tool the
prose streams token by token into the hint panel, which feels good, while the
scene arrives as a separate tool use block. Wrapping everything in one JSON
object would force the client to render partial JSON. Set `strict: true` on
the tool so the scene input is schema valid by construction.

Prompt caching is the main cost lever. The system prompt holds the tutor
persona, the full scene schema documentation, and the renderer catalogue. That
is a large and byte stable prefix, so mark it with CacheControl and every
follow up reads it at roughly a tenth of the price. Never interpolate the
problem title or a timestamp into it, because that invalidates the whole
prefix. Problem context belongs in the first user turn instead.

Hints come in levels rather than all at once: nudge, approach, pseudocode,
solution. Each request carries the level plus the current editor buffer, and
the panel unlocks one level at a time. Asking for a different explanation
resends the same level with a modifier such as simpler, analogy, more visual,
or formal, appended as a user turn, so the conversation and the cache both
stay intact.

## Running and tracing C#

Split into two phases so a working judge lands before the harder tracer work.

Compile and run comes first. Roslyn compiles the user's Solution class in
memory against a per problem harness that feeds test cases and compares
output. The assembly is emitted to a stream and executed in a child process
with a wall clock timeout, an output cap, and a restricted reference set.

Instrumentation comes second. A CSharpSyntaxRewriter injects
`Tracer.Step(line, snapshot)` at loop body entry and statement boundaries. The
set of in scope locals comes from `SemanticModel.LookupSymbols(position)` on
the original tree, filtered to locals and parameters, so each injection site
knows exactly which variables to snapshot. TraceMapper then turns the raw step
list into a scene using the problem's traceMapping:

```jsonc
{ "sceneType": "array", "collection": "nums", "pointers": ["left", "right"] }
```

That is one small mapping per problem, authored alongside the problem content.

### Security, stated plainly

Executing arbitrary C# is genuinely dangerous, and AssemblyLoadContext is not
a security boundary. The mitigations are child process isolation, wall clock
and memory caps through a Windows Job Object, and a Roslyn level rejection of
`System.IO`, `System.Net`, `System.Diagnostics`, and reflection namespaces.

That combination is adequate for running this locally. It is not adequate for
a public deployment. If the runner ever becomes publicly reachable it has to
move into a container with a real syscall boundary.

## Phases

Phase 0, foundations. Done. Node 24 LTS installed, private repo created,
client and server scaffolded, health endpoint and dev proxy verified end to
end.

Phase 1, shell with no AI. Done. Content model in `content/`, with problems
served by the API and topics compiled into the client by the bundler. Practice
groups problems by pattern, the problem page carries statement, examples,
static test cases and a Monaco C# editor, and Learn renders MDX. SQLite
persists the editor buffer per problem through `/api/problems/{slug}/buffer`.

Thirteen problems across eight patterns are authored, which is enough to
exercise every part of the shell. The rest of the Blind 75 is data entry
against the schema in `content/README.md`, not engineering, and can land at
any time.

Phase 2, the hint engine. Done. This is the actual point of the project. Build
`/api/hint` with SSE streaming, the cached system prompt, the strict
`render_scene` tool, and SceneValidator. Build Player, ArrayScene, and
SlidingWindowScene first, and get one problem looking genuinely good before
adding the other six renderers. Then hint levels, regeneration, conversation
persistence, and the synchronized code line highlight.

Built and verified against the real API. SceneValidator, the cached prompt, the
strict tool, `/api/hint` streaming SSE, the four levels with regeneration
modifiers, conversation persistence in SQLite, the Player with the two
renderers, and the hint panel wired into the problem page as a tab beside the
editor. SceneValidator and the playback reducer now have unit tests, 30 xUnit
cases and 25 Vitest cases.

The first end to end run went through all four levels on Two Sum plus one
`analogy` regeneration. Prose streamed, every response called `render_scene`
exactly once, and no scene needed clamping. The cost model holds: 2809 tokens
of cache write on the first request, then a 2809 token cache read on every
one after it, so the system prefix is byte stable as designed.

`codeLine` behaves the way the correction below describes. Nudge and approach
carry no fenced code block and returned 0 throughout; pseudocode and solution
returned real 1-based lines that track the algorithm through the block.

Verified on screen, which was the last check this phase was waiting on and the
one curl could never do. The Player plays, scrubs and steps, the code line
highlight tracks through the hint's code block, and the four structural
renderers draw the shapes they claim to.

The other six renderers have since landed: stack, linkedList, tree, graph, grid
and dpTable, alongside the schema they needed. Four of the thirteen problems
had been drawing a stack, a linked list, a tree and a DP table as flat rows of
cells, because array was the only thing the validator would accept, so those
were regenerated once their renderers existed.

One correction to the schema section above. It says `codeLine` drives a
highlight in Monaco. That is right for Phase 4 and wrong for Phase 2: the scene
here comes from Claude, so `codeLine` counts lines in Claude's fenced code
block, and pointing it at Monaco would highlight an unrelated line of whatever
the user has written. In this phase the highlight lives in the hint's own code
block. It moves to Monaco in Phase 4, when the trace is generated from the
user's buffer and the field finally means a line in it.

One thing Phase 2 leaves behind deliberately. All eight renderers exist, but no
committed problem uses `grid` or `graph`, because none of the thirteen is a
matrix or a graph. Those two are waiting on content rather than the other way
round, and they are the only part of the visual engine no reader has seen.

Phase 3, real execution. Not started. Roslyn compile and the child process
runner, the per problem harness, pass and fail per test case, and failing test
context fed into hint requests so Claude can see why the code broke.

That last item is the reason this phase matters more than "a working judge".
The authored hints deliberately cannot see your code — that is the trade that
made them free — so failing test context is what makes the panel personal
again, and it is worth building before the runner is fully polished.

Two decisions to make before starting. The plan below is blunt that
`AssemblyLoadContext` is not a security boundary, and its mitigations are
adequate locally and explicitly not for a deployment. And the Windows Job
Object is the first platform specific code in the project, which the CI added
at the end of Phase 2 runs on `ubuntu-latest` — so either the runner grows a
cross platform path or CI grows a second job.

Phase 4, trace your own code. The syntax rewriter, Tracer, and TraceMapper.
The animation now shows your algorithm. Add a toggle between your code and the
reference.

Phase 5, deploy. SPA to Vercel, API to Fly.io using its remote builder so no
local Docker is needed. API key goes in Fly secrets. Revisit runner sandboxing
before the API is publicly reachable.

## How to verify each phase

Phase 1: run both servers, navigate every topic, type in the editor, reload,
and confirm the buffer persists.

Phase 2: request a hint on Two Sum at each of the four levels. Confirm prose
streams incrementally, the array animation plays, scrubs, and steps, and the
code line highlight tracks the current step. Check that
`usage.cache_read_input_tokens` is above zero on the second request. If it is
zero then something is invalidating the system prefix and the cost model is
broken. Feed a deliberately malformed scene through SceneValidator and confirm
it clamps instead of crashing the panel.

Phase 3: submit a known correct and a known wrong solution and verify pass and
fail per case. Submit `while(true){}` and confirm the timeout kills it. Submit
code referencing `System.IO.File` and confirm Roslyn rejects it before
compilation.

Phase 4: trace a two pointer solution and confirm the rendered pointer
positions match a hand traced run.

Tests: xUnit on SceneValidator, TraceMapper, and Instrumentor. Vitest on the
scene reducers.

Both runners are already wired up. `dotnet test` covers ContentStore, which
includes a case that loads the committed content and fails if any problem file
is malformed. `npm test` in the client covers the API client and the editor
autosave logic.

## Still open

Whether the Learn section content is hand written, generated once and
committed, or generated on demand. Committed is cheaper and reviewable, so
that is the default unless there is a reason to change.

An Anthropic API key is needed before Phase 2 does anything useful. Phases 0
and 1 run fine without one. Settled: the key is in user secrets locally, and
the first billed run confirmed the caching works.
