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
    super(`Environment validation failed: ${problems.map((p) => p.variable.name).join(', ')}`)
    this.name = 'EnvValidationError'
    this.report = report
    this.problems = problems
  }
}

export const varsForStage = (stage) => VARS.filter((v) => v.stage === stage)

/** Treat empty strings as absent — `FOO=` in an env file means "not set", not "set to nothing". */
const isSet = (value) => value !== undefined && value !== null && value !== ''

/**
 * A variable is required either outright (`required: ["production"]`) or
 * conditionally on another variable's value (`requiredWhen`), which is how
 * POSTGRES_URI is mandatory under `DATABASE_TYPE=postgres` but irrelevant under
 * sqlite. The previous schema required both URIs at once and therefore lied.
 */
const isRequired = (variable, env, nodeEnv) => {
  if (Array.isArray(variable.required) && variable.required.includes(nodeEnv)) return true

  if (variable.requiredWhen) {
    for (const [otherName, expected] of Object.entries(variable.requiredWhen)) {
      const other = VARS.find((v) => v.name === otherName)
      const actual = isSet(env[otherName]) ? env[otherName] : other?.default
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
export const checkEnv = ({ stage, env = process.env, nodeEnv = env.NODE_ENV || 'development' }) => {
  const problems = []
  const warnings = []
  const values = {}

  for (const variable of varsForStage(stage)) {
    const raw = env[variable.name]
    const present = isSet(raw)
    const required = isRequired(variable, env, nodeEnv)

    if (!present) {
      if (required) {
        problems.push({ kind: 'MISSING', variable })
      } else if (variable.whenUnset) {
        // Only warn where we can say what breaks. A var with a plain default
        // and no stated consequence is not interesting enough to print.
        warnings.push({ variable })
      }
      if (variable.default !== undefined) values[variable.name] = variable.default
      continue
    }

    values[variable.name] = raw

    // Known dev defaults are rejected in production only — they are the correct
    // values locally, and `changeme` reaching a public box is the actual risk.
    if (nodeEnv === 'production' && Array.isArray(variable.reject) && variable.reject.includes(raw)) {
      problems.push({
        kind: 'REJECTED',
        variable,
        value: raw,
        detail: 'This is a known development default and must not be used in production.',
      })
      continue
    }

    if (Array.isArray(variable.enum) && !variable.enum.includes(raw)) {
      problems.push({
        kind: 'INVALID',
        variable,
        value: raw,
        detail: `Must be one of: ${variable.enum.join(', ')}`,
      })
      continue
    }

    if (variable.pattern && !new RegExp(variable.pattern).test(raw)) {
      problems.push({
        kind: 'INVALID',
        variable,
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
export const assertEnv = ({ stage, env = process.env, nodeEnv, log = console.error }) => {
  const result = checkEnv({ stage, env, nodeEnv })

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
export const summarise = ({ stage, env = process.env }) =>
  varsForStage(stage)
    .map((variable) => {
      const raw = env[variable.name]
      if (!isSet(raw)) return `  ${variable.name} = <unset>${variable.default ? ` (default: ${variable.default})` : ''}`
      return `  ${variable.name} = ${variable.secret ? '<set, hidden>' : raw}`
    })
    .join('\n')
