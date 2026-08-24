#!/usr/bin/env node
/**
 * Deploy preflight — layer 1 of three.
 *
 * Validates the infrastructure variables (registry, database credentials,
 * tunnel token, restic/S3 config) before deploy.sh starts a single container.
 * These never reach the application, so there is no overlap with the runtime
 * schemas in apps/api and apps/web — but all three read the same manifest, so
 * required-ness cannot drift between them.
 *
 * Catching a problem here is worth far more than catching it later: nothing has
 * been pulled, no database has been touched, and the running stack is still the
 * last known-good one.
 *
 * Usage:  node ops/preflight.mjs [--stage infra] [--node-env production]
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

const stage = arg('stage', 'infra')
const nodeEnv = arg('node-env', process.env.NODE_ENV || 'production')

const color = stderrColor()
const { problems, warnings } = checkEnv({ stage, nodeEnv })

if (warnings.length > 0) process.stderr.write(formatReport({ stage, warnings, color }))

if (problems.length > 0) {
  process.stderr.write(formatReport({ stage, problems, color }))
  process.exit(1)
}

console.log(`Preflight OK (stage: ${stage}, NODE_ENV: ${nodeEnv})`)
