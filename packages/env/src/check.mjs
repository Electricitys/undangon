import manifest from '../manifest.json' with { type: 'json' }
import { formatReport } from './report.mjs'

/**
 * Validation shared by all three layers (deploy preflight, image build,
 * container startup). Each layer differs only in which `stage` it asks for and
 * what it does with the result — the rules themselves live in manifest.json so
 * the layers cannot drift apart.
 */

export const VARS = manifest.vars

export class EnvValidationError extends Error {
  constructor(report, problems) {
    super(`Environment validation failed: ${problems.map((p) => p.key ?? p.variable.name).join(', ')}`)
    this.name = 'EnvValidationError'
    this.report = report
    this.problems = problems
  }
}

export const varsForStage = (stage) => VARS.filter((v) => v.stage === stage)

/**
 * Which name to look a variable up under.
 *
 * Every variable has two: `composeKey` is what the operator types into `.env`
 * (prefixed by service, so `WEB_SERVER_URL` and `API_SERVER_URL` are visibly
 * different things), and `name` is what the running service reads — often a name
 * we do not control, because Next only inlines `NEXT_PUBLIC_*`, the postgres
 * image insists on `POSTGRES_*`, and the restic binary reads `RESTIC_*`.
 * docker-compose does the translation between them.
 *
 * So the layer doing the checking decides: the deploy preflight runs on the host
 * and sees `.env`, so it looks up `composeKey`; the build gate and the
 * containers' own boot checks see the translated names, so they look up `name`.
 */
export const keyOf = (variable, lookup = 'name') =>
  lookup === 'composeKey' ? (variable.composeKey ?? variable.name) : variable.name

/** Treat empty strings as absent — `FOO=` in an env file means "not set", not "set to nothing". */
const isSet = (value) => value !== undefined && value !== null && value !== ''

/**
 * A variable is required either outright (`required: ["production"]`) or
 * conditionally on another variable's value (`requiredWhen`), which is how
 * POSTGRES_URI is mandatory under `DATABASE_TYPE=postgres` but irrelevant under
 * sqlite. The previous schema required both URIs at once and therefore lied.
 */
const isRequired = (variable, env, nodeEnv, lookup) => {
  if (Array.isArray(variable.required) && variable.required.includes(nodeEnv)) return true

  if (variable.requiredWhen) {
    for (const [otherName, expected] of Object.entries(variable.requiredWhen)) {
      const other = VARS.find((v) => v.name === otherName)
      // The condition names the *service-side* variable, so resolve it through
      // the same lookup — under `composeKey` the value lives at, say,
      // API_DATABASE_TYPE rather than DATABASE_TYPE.
      const otherKey = other ? keyOf(other, lookup) : otherName
      const actual = isSet(env[otherKey]) ? env[otherKey] : other?.default
      if (actual !== expected) return false
    }
    return true
  }

  return false
}

/**
 * Checks one stage's variables against an environment.
 *
 * Returns rather than throws so callers can choose: the build gate exits, the
 * docs generator ignores the result entirely, and the API's boot path wants to
 * log warnings even on success.
 */
export const checkEnv = ({
  stage,
  stages,
  env = process.env,
  nodeEnv = env.NODE_ENV || 'development',
  lookup = 'name',
}) => {
  const problems = []
  const warnings = []
  const values = {}

  const scope = stages ? VARS.filter((v) => stages.includes(v.stage)) : varsForStage(stage)

  for (const variable of scope) {
    // No composeKey means the value never travels through .env — it is derived
    // by compose (POSTGRES_URI) or is development-only (SQLITE_*). Checking the
    // host environment for it would report a missing variable nobody should set.
    if (lookup === 'composeKey' && !variable.composeKey) continue

    const key = keyOf(variable, lookup)
    const raw = env[key]
    const present = isSet(raw)
    const required = isRequired(variable, env, nodeEnv, lookup)

    if (!present) {
      if (required) {
        problems.push({ kind: 'MISSING', variable, key })
      } else if (variable.whenUnset) {
        // Only warn where we can say what breaks. A var with a plain default
        // and no stated consequence is not interesting enough to print.
        warnings.push({ variable, key })
      }
      if (variable.default !== undefined) values[key] = variable.default
      continue
    }

    values[key] = raw

    // Known dev defaults are rejected in production only — they are the correct
    // values locally, and `changeme` reaching a public box is the actual risk.
    if (nodeEnv === 'production' && Array.isArray(variable.reject) && variable.reject.includes(raw)) {
      problems.push({
        kind: 'REJECTED',
        variable,
        key,
        value: raw,
        detail: 'This is a known development default and must not be used in production.',
      })
      continue
    }

    if (Array.isArray(variable.enum) && !variable.enum.includes(raw)) {
      problems.push({
        kind: 'INVALID',
        variable,
        key,
        value: raw,
        detail: `Must be one of: ${variable.enum.join(', ')}`,
      })
      continue
    }

    if (variable.pattern && !new RegExp(variable.pattern).test(raw)) {
      problems.push({
        kind: 'INVALID',
        variable,
        key,
        value: raw,
        detail: `Must match ${variable.pattern}`,
      })
    }
  }

  return { problems, warnings, values, ok: problems.length === 0 }
}

/**
 * Validate or die. Warnings always print; problems throw an EnvValidationError
 * carrying the rendered report, so a caller can print it and exit without
 * re-formatting.
 */
export const assertEnv = ({ stage, stages, env = process.env, nodeEnv, lookup, log = console.error }) => {
  const result = checkEnv({ stage, stages, env, nodeEnv, lookup })

  if (result.problems.length > 0) {
    throw new EnvValidationError(
      formatReport({ stage, problems: result.problems, warnings: result.warnings }),
      result.problems,
    )
  }

  if (result.warnings.length > 0) log(formatReport({ stage, warnings: result.warnings }))

  return result.values
}

/**
 * A boot-time summary that is safe to put in container logs.
 *
 * The previous implementations in apps/api and apps/font-source printed the
 * whole parsed env, PAYLOAD_SECRET and POSTGRES_URI included, on every start.
 */
export const summarise = ({ stage, env = process.env, lookup = 'name' }) =>
  varsForStage(stage)
    .map((variable) => {
      const key = keyOf(variable, lookup)
      const raw = env[key]
      if (!isSet(raw)) return `  ${key} = <unset>${variable.default ? ` (default: ${variable.default})` : ''}`
      return `  ${key} = ${variable.secret ? '<set, hidden>' : raw}`
    })
    .join('\n')
