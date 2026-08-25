#!/usr/bin/env node
/**
 * Deploy preflight — layer 1 of three.
 *
 * Validates `.env` before deploy.sh starts a single container. Catching a
 * problem here is worth far more than catching it later: nothing has been
 * pulled, no database has been touched, and the running stack is still the last
 * known-good one.
 *
 * It checks EVERY stage, not just `infra`. That used to be the right scope,
 * because the runtime variables arrived from separate secret files that this
 * script could not see. Now there is one `.env` beside the compose files and
 * every service's configuration comes from it, so a missing PAYLOAD_SECRET is
 * knowable here rather than at container boot — after the old version has
 * already been replaced.
 *
 * Lookup is by `composeKey`, the prefixed name in `.env`, not by the name the
 * service reads. Variables with no `composeKey` are skipped: they are derived by
 * compose (POSTGRES_URI) or development-only (SQLITE_*), and nobody should be
 * setting them here.
 *
 * Usage:  node ops/preflight.mjs [--stage <one stage>] [--node-env production]
 */
// Imported by relative path, not by package name. This runs from the checkout
// root, where `@repo/env` is not a declared dependency and so would not
// resolve — and the package is ESM-only, so `createRequire` would not help.
import { checkEnv, formatReport } from '../packages/env/src/index.mjs'
import { stderrColor } from '../packages/env/src/tty.mjs'

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`)
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback
}

const ALL_STAGES = ['infra', 'build', 'runtime-web', 'runtime-api']

const only = arg('stage', null)
const stages = only ? [only] : ALL_STAGES
const nodeEnv = arg('node-env', process.env.NODE_ENV || 'production')

const color = stderrColor()
// `stage` is passed only for the report's header label; the scope comes from
// `stages`.
const stage = only ?? undefined
const { problems, warnings } = checkEnv({ stages, nodeEnv, lookup: 'composeKey' })

if (warnings.length > 0) process.stderr.write(formatReport({ stage, warnings, color }))

if (problems.length > 0) {
  process.stderr.write(formatReport({ stage, problems, color }))
  process.exit(1)
}

console.log(`Preflight OK (${stages.join(', ')}; NODE_ENV: ${nodeEnv})`)
