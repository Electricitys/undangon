#!/usr/bin/env node
/**
 * Regenerates the environment-variable table in docs/ops/deployment.md from
 * packages/env/manifest.json.
 *
 *   node ops/gen-env-docs.mjs          # rewrite the table in place
 *   node ops/gen-env-docs.mjs --check  # fail if it is out of date (for CI)
 *
 * The table is generated rather than hand-written for the same reason the three
 * validators share one manifest: a hand-maintained list of required variables
 * drifts from the code that enforces them, and then the documentation actively
 * misleads whoever is trying to fix a failed deploy.
 *
 * Everything between the marker comments is owned by this script.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

import { VARS } from '../packages/env/src/index.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const DOC = resolve(HERE, '../docs/ops/deployment.md')
const BEGIN = '<!-- BEGIN GENERATED ENV TABLE -->'
const END = '<!-- END GENERATED ENV TABLE -->'

/**
 * Grouped by the service that consumes a variable, because that is how someone
 * filling in `.env` reads it. The stage is still shown per row — it decides
 * *when* the value is read, which is a different question from *who* reads it,
 * and the build-time rows are the ones that need a rebuild rather than a
 * restart.
 */
const SERVICES = [
  ['deploy', 'Deploy', 'Read by `ops/deploy.sh` itself, to decide which images to fetch. Never reaches a container.'],
  ['web', 'Web', 'The Next.js frontend. Rows marked `build` are inlined into the JavaScript bundle by `next build`: they belong to the **image**, so changing one needs a rebuild and a new tag, not a restart. Everything else is read per request or at boot.'],
  ['api', 'API', 'The Payload CMS backend. Read at boot by `apps/api/src/env.ts`, which refuses to start if one is missing.'],
  ['db', 'Database', 'Consumed by the official `postgres` image. Its variable names are fixed by that image, which is why the `.env` keys are prefixed instead.'],
  ['font-source', 'Font source', 'The font preview service. Never published — the web app proxies `/fonts/*` to it over the compose network.'],
  ['backup', 'Backup', 'The backup sidecar. `RESTIC_*` and `AWS_*` are read by the `restic` binary, so those names are not ours to change either.'],
]

const STAGE_NOTE = {
  build: '`build` — inlined into the image',
  'runtime-web': '`runtime`',
  'runtime-api': '`runtime`',
  infra: '`deploy`',
}

const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ')

const requiredLabel = (v) => {
  if (Array.isArray(v.required) && v.required.length > 0) {
    return v.required.includes('development') ? '**always**' : `**${v.required.join(', ')}**`
  }
  if (v.requiredWhen) {
    const [[k, val]] = Object.entries(v.requiredWhen)
    const other = VARS.find((x) => x.name === k)
    return `when \`${other?.composeKey ?? k}=${val}\``
  }
  return 'optional'
}

const notes = (v) => {
  const bits = []
  if (v.secret) bits.push('**secret**')
  if (v.default !== undefined) bits.push(`default \`${v.default}\``)
  if (v.enum) bits.push(`one of ${v.enum.map((e) => `\`${e}\``).join(' / ')}`)
  if (v.reject) bits.push(`rejected in production: ${v.reject.map((r) => `\`${r}\``).join(', ')}`)
  if (v.whenUnset) bits.push(`if unset: ${v.whenUnset}`)
  return bits.join('; ')
}

const lines = []
lines.push(
  'Two names per variable. **Set in `.env`** is the key you type, prefixed by service.',
  '**Reaches the service as** is the name the running process reads — usually not ours to',
  'choose, since Next only inlines `NEXT_PUBLIC_*`, the postgres image insists on',
  '`POSTGRES_*`, and `restic` reads `RESTIC_*`. `docker-compose` maps between them.',
  '',
  'A blank first column means the value never travels through `.env`: it is either derived',
  'by compose, or development-only.',
  '',
)

for (const [service, heading, blurb] of SERVICES) {
  const rows = VARS.filter((v) => v.service === service)
  if (rows.length === 0) continue

  lines.push(`### ${heading}`, '', blurb, '')
  lines.push('| Set in `.env` | Reaches the service as | Required | When | Description | Notes |')
  lines.push('| --- | --- | --- | --- | --- | --- |')
  for (const v of rows) {
    const key = v.composeKey ? `\`${v.composeKey}\`` : '—'
    lines.push(
      `| ${key} | \`${v.name}\` | ${requiredLabel(v)} | ${STAGE_NOTE[v.stage] ?? v.stage} | ${cell(v.description)} | ${cell(notes(v))} |`,
    )
  }
  lines.push('')
}

const table = lines.join('\n').trimEnd()
const doc = readFileSync(DOC, 'utf8')
const start = doc.indexOf(BEGIN)
const end = doc.indexOf(END)

if (start === -1 || end === -1) {
  console.error(`Could not find the ${BEGIN} / ${END} markers in ${DOC}.`)
  process.exit(1)
}

const generated = `${doc.slice(0, start + BEGIN.length)}\n\n${table}\n\n${doc.slice(end)}`

if (process.argv.includes('--check')) {
  if (generated !== doc) {
    console.error('docs/ops/deployment.md is out of date. Run: node ops/gen-env-docs.mjs')
    process.exit(1)
  }
  console.log('Environment table is up to date.')
} else {
  writeFileSync(DOC, generated)
  console.log(`Wrote ${VARS.length} variables into ${DOC}.`)
}
