#!/usr/bin/env node
/*
  Authors content/hints/<slug>.json by asking Claude once per level, so the app
  never has to ask again at runtime.

  This is a build time tool, not part of the server. It talks to the same
  /api/hint endpoint the panel used to call on every click, which means the
  authored hints are exactly what the live path produced — same prompt, same
  tool, same validator — just paid for once and committed.

  Usage, with the server running:

    node tools/generate-hints.mjs two-sum
    node tools/generate-hints.mjs --all
    node tools/generate-hints.mjs --all --force     # overwrite existing files

  Review what it writes before committing. That review is the entire point of
  moving these out of the request path.
*/

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const LEVELS = ['nudge', 'approach', 'pseudocode', 'solution']

/** The floor the tutor prompt states. Below this it is not an animation. */
const MIN_STEPS = 6
const API = process.env.ALGOCEIVE_API ?? 'http://localhost:5080'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const hintsDir = path.join(root, 'content', 'hints')

const args = process.argv.slice(2)
const force = args.includes('--force')
const slugArgs = args.filter((a) => !a.startsWith('--'))

if (slugArgs.length === 0 && !args.includes('--all')) {
  console.error('Usage: node tools/generate-hints.mjs <slug...> | --all [--force]')
  process.exit(1)
}

/** Reads one SSE stream, returning the assembled prose and the scene. */
async function streamHint(slug, level) {
  const response = await fetch(`${API}/api/hint`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slug, level, code: null, modifier: null }),
  })

  if (!response.ok) {
    const detail = await response.json().catch(() => ({}))
    throw new Error(detail.error ?? `${level} failed with ${response.status}`)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let text = ''
  let scene = null
  let usage = null

  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })

    let boundary = buffer.indexOf('\n\n')
    while (boundary !== -1) {
      const block = buffer.slice(0, boundary)
      buffer = buffer.slice(boundary + 2)
      boundary = buffer.indexOf('\n\n')

      const name = block.match(/^event: (.+)$/m)?.[1]
      const raw = block
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trim())
        .join('\n')
      if (!raw) continue

      const data = JSON.parse(raw)
      if (name === 'text') text += data.text
      else if (name === 'scene') scene = data
      else if (name === 'usage') usage = data
      else if (name === 'error') throw new Error(data.error)
    }
  }

  return { text, scene, usage }
}

/*
  Generating walks the same conversation the panel would, so each level sees the
  ones before it and the four read as a ladder rather than four unrelated takes.
  The conversation is cleared on both sides of the run: before, so history from
  an earlier attempt cannot bleed in, and after, so a reader opening the problem
  does not inherit the generator's transcript.
*/
async function generate(slug) {
  await fetch(`${API}/api/problems/${slug}/hints`, { method: 'DELETE' })

  const hints = []
  let cost = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }

  for (const level of LEVELS) {
    process.stdout.write(`  ${level.padEnd(11)} `)

    /*
      One retry per level, for prose or a scene that came back unusable. Neither
      failure looks deterministic, so asking again is cheaper than throwing away
      the levels that already succeeded.

      A thin scene counts as a failure here even though the server accepts it.
      That split is deliberate: at runtime a one frame scene beats no scene at
      all, but this is authoring, and a file committed with a stub animation
      would be served to every reader forever.
    */
    const unusable = ({ text, scene }) =>
      !text.trim() ? 'no prose' : !scene ? 'no scene' : scene.steps.length < MIN_STEPS ? `${scene.steps.length} steps` : null

    let attempt = await streamHint(slug, level)
    let why = unusable(attempt)
    if (why) {
      process.stdout.write(`(${why}, retrying) `)
      attempt = await streamHint(slug, level)
      why = unusable(attempt)
    }

    const { text, scene, usage } = attempt

    // Prose alone is still publishable; a level with no text is not.
    if (!text.trim()) throw new Error(`${level} returned no prose twice`)
    if (why) console.warn(`(${why} after retry) `)

    hints.push({ level, text, scene })
    if (usage) {
      cost = {
        input: cost.input + usage.input,
        output: cost.output + usage.output,
        cacheRead: cost.cacheRead + usage.cacheRead,
        cacheWrite: cost.cacheWrite + usage.cacheWrite,
      }
    }
    console.log(`${scene ? `${scene.steps.length} steps` : 'no scene'}, ${text.length} chars`)
  }

  await fetch(`${API}/api/problems/${slug}/hints`, { method: 'DELETE' })

  await mkdir(hintsDir, { recursive: true })
  await writeFile(
    path.join(hintsDir, `${slug}.json`),
    `${JSON.stringify({ slug, hints }, null, 2)}\n`,
    'utf8',
  )

  return cost
}

async function allSlugs() {
  const response = await fetch(`${API}/api/problems`)
  if (!response.ok) throw new Error(`Could not list problems: ${response.status}`)
  const groups = await response.json()
  return groups.flatMap((g) => g.problems.map((p) => p.slug))
}

const slugs = args.includes('--all') ? await allSlugs() : slugArgs
const total = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }
let written = 0

for (const slug of slugs) {
  const target = path.join(hintsDir, `${slug}.json`)
  if (existsSync(target) && !force) {
    console.log(`${slug}: exists, skipping (use --force to regenerate)`)
    continue
  }

  console.log(slug)
  try {
    const cost = await generate(slug)
    for (const key of Object.keys(total)) total[key] += cost[key]
    written += 1
  } catch (error) {
    // One bad problem should not abandon the other seventy four.
    console.error(`  failed: ${error.message}`)
  }
}

// Sonnet 5 introductory rates. Cache writes bill at 1.25x input, reads at 0.1x.
const cost =
  (total.input * 2 + total.cacheWrite * 2.5 + total.cacheRead * 0.2 + total.output * 10) / 1_000_000

console.log(
  `\n${written} file(s) written. ${total.output.toLocaleString()} output tokens, about $${cost.toFixed(2)}.`,
)
if (total.cacheRead === 0 && written > 0) {
  console.warn('No cache reads: the prompt prefix is being invalidated, and this cost 10x what it should.')
}
