# Algoceive

Learn data structures and algorithms by watching them run.

Write your solution in C#, and get hints in a side panel that explain the
concept with animated visuals instead of walls of text. Ask the panel to
explain something a different way and it will.

Two sections:

- **Learn** covers DSA concepts grouped by topic.
- **Practice** holds the Blind 75, grouped by pattern (two pointers, sliding
  window, dynamic programming, graphs, trees, stacks and queues, and so on).

## How the visuals work

Claude never draws anything. It returns a validated JSON scene trace, and the
app animates that trace with a small set of hand built React renderers. This
keeps every visual consistent, fast, and impossible to render broken.

The same scene format is later produced by your own C# code once it runs
through the tracer, so the animation shows your algorithm rather than a
canned example.

## Requirements

- Node 22 or newer
- .NET 9 SDK

## Running it

Two terminals.

Server:

```
cd server
dotnet run
```

Client:

```
cd client
npm install
npm run dev
```

Open http://localhost:5173. The Vite dev server proxies `/api` to the .NET
server on port 5080, so the browser only ever talks to one origin.

## Tests

```
dotnet test          # ContentStore, including a load of the committed content
cd client && npm test
```

## Content

Problems and topics live in `content/`, outside both projects, because both
consume them. The server reads `content/problems/*.json` at startup and serves
them; the client compiles `content/topics/*.mdx` into the bundle, since MDX has
to go through the bundler. `content/README.md` documents both schemas.

A malformed problem file fails server startup rather than producing a broken
page, and `dotnet test` catches it earlier still.

Two consequences of `content/` sitting outside `client/` are worth knowing,
both handled in `client/vite.config.ts`. The dev server needs `fs.allow` to
serve files from there, and the JSX runtime that MDX compiles into topics has
to be aliased to the client's copy, because `content/` has no `node_modules`
of its own.

## The API key

The Anthropic API key must never reach the browser. It lives in .NET user
secrets locally and in host secrets when deployed. It is not read from any
committed file.

```
cd server
dotnet user-secrets init
dotnet user-secrets set "Anthropic:ApiKey" "your-key-here"
```

You only need this from Phase 2 onward. Phases 0 and 1 run without a key.

## Known advisories

`npm audit` reports a high severity advisory against react-router covering a
CSRF bypass in RSC mode. This app is a plain single page app with no React
Server Components and no server actions, so the affected code path is never
used. The only available "fix" is a downgrade to 7.11.0, which loses features
for no real security gain, so we stay on the current release. Revisit when
react-router ships a patched version above 7.18.2.

`dompurify` reached us through monaco-editor and is pinned forward to 3.4.12
via an `overrides` entry in `client/package.json`.

## Monaco

`@monaco-editor/react` loads Monaco from jsdelivr by default, at a version
that does not match the `monaco-editor` in `package.json`.
`client/src/editor/monaco.ts` points the loader at the local package instead,
so there is no third party CDN in the request path and the editor works
offline. It also wires up the editor web worker, which Monaco requires.

The production build emits `ts.worker`, `css.worker` and friends because they
ship with the package. Nothing fetches them: C# is Monarch tokenisation with
no language service, so only the base editor worker is ever loaded.
