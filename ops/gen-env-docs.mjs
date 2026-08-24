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

const STAGES = [
  ['infra', 'Infrastructure', 'Read by `ops/deploy.sh` and the compose files. Never reaches the application.'],
  [
    'build',
    'Build-time (baked into the web image)',
    'Next inlines these into the JavaScript bundle during `next build`. They are properties of the **image**, not the container — setting them at run time does nothing, and changing one requires a rebuild.',
  ],
  ['runtime-web', 'Web container', 'Read at boot or per request by the web server.'],
  ['runtime-api', 'API container', 'Read at boot by `apps/api/src/env.ts`.'],
]

const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ')

const requiredLabel = (v) => {
  if (Array.isArray(v.required) && v.required.length > 0) {
    return v.required.includes('development') ? '**always**' : `**${v.required.join(', ')}**`
  }
  if (v.requiredWhen) {
    const [[k, val]] = Object.entries(v.requiredWhen)
    return `when \`${k}=${val}\``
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
for (const [stage, heading, blurb] of STAGES) {
  const rows = VARS.filter((v) => v.stage === stage)
  if (rows.length === 0) continue

  lines.push(`### ${heading}`, '', blurb, '')
  lines.push('| Variable | Required | Set in | Description | Notes |')
  lines.push('| --- | --- | --- | --- | --- |')
  for (const v of rows) {
    lines.push(
      `| \`${v.name}\` | ${requiredLabel(v)} | ${cell(v.setIn ? `\`${v.setIn}\`` : '—')} | ${cell(v.description)} | ${cell(notes(v))} |`,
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
