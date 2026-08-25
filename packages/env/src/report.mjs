/**
 * The error format is the whole point of this package.
 *
 * A misconfigured deploy used to surface as an opaque 403, a blank page, or a
 * page quietly pointing at localhost. Every failure here instead names the
 * variable, says what it is for, and — the part that actually saves time —
 * names *which file* the operator should edit.
 *
 * Plain .mjs rather than .ts on purpose: this same module is imported by raw
 * `node` scripts (the build gate, the deploy preflight, the docs generator)
 * and by the bundled Next apps. A .ts file would need a transpiler in the two
 * contexts that have none.
 */

const ANSI = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
}

/** Wraps text in an ANSI code, or does nothing — see `formatReport`'s `color`. */
const paint = (enabled) => (code, text) => (enabled ? `${code}${text}${ANSI.reset}` : text)

const STAGE_LABELS = {
  build: 'web image build',
  'runtime-web': 'web container startup',
  'runtime-api': 'api container startup',
  infra: 'deploy preflight',
}

/**
 * A variable's value is only ever printed when it is safe to.
 *
 * For `secret: true` vars we report presence, never content — otherwise the
 * validator becomes the thing that leaks PAYLOAD_SECRET into CI logs, which is
 * exactly the bug this work fixes in apps/api/src/env.ts.
 */
const showValue = (variable, value) => {
  if (value === undefined || value === '') return '<unset>'
  if (variable.secret) return '<set, hidden>'
  return JSON.stringify(value)
}

const indent = (text, spaces = 12) =>
  String(text)
    .split('\n')
    .map((line, i) => (i === 0 ? line : ' '.repeat(spaces) + line))
    .join('\n')

/**
 * Renders one problem as a labelled block:
 *
 *   MISSING   WEB_SITE_URL
 *             Canonical public origin...
 *             Set in: .env
 *             Reaches the web service as: SITE_URL
 *             Example: https://undangon.com
 */
const renderProblem = (problem, c) => {
  const { kind, variable, value, detail } = problem
  const key = problem.key ?? variable.name
  const tag = { MISSING: 'MISSING ', REJECTED: 'REJECTED', INVALID: 'INVALID ' }[kind] ?? kind
  const lines = [`  ${c(ANSI.red, c(ANSI.bold, tag))}  ${c(ANSI.bold, key)}`]

  if (kind !== 'MISSING') lines.push(`            ${showValue(variable, value)}`)
  if (detail) lines.push(`            ${indent(detail)}`)
  if (variable.description) lines.push(`            ${c(ANSI.dim, indent(variable.description))}`)
  if (variable.setIn) lines.push(`            Set in: ${c(ANSI.cyan, variable.setIn)}`)
  // Only worth saying when the two names differ — otherwise it is noise. This is
  // the line that explains why .env says WEB_SERVER_URL but a container log says
  // SERVER_URL.
  if (key !== variable.name) {
    const as =
      variable.service === 'deploy'
        ? `Read by ops/deploy.sh as: ${variable.name}`
        : `Reaches the ${variable.service ?? 'service'} container as: ${variable.name}`
    lines.push(`            ${c(ANSI.dim, as)}`)
  }
  if (variable.example) lines.push(`            ${c(ANSI.dim, `Example: ${variable.example}`)}`)

  return lines.join('\n')
}

/**
 * Optional variables warn and never block, but they always say which feature
 * just turned itself off — the failure mode being guarded against is not
 * noticing that font previews or the backup alert are silently disabled.
 */
const renderWarning = (warning, c) => {
  const { variable } = warning
  const key = warning.key ?? variable.name
  const consequence =
    variable.whenUnset ?? `no value set${variable.default ? `; defaults to ${variable.default}` : ''}`
  return `  ${c(ANSI.yellow, '! OPTIONAL')}  ${c(ANSI.bold, key)} unset — ${indent(consequence, 14)}`
}

/**
 * Colour is the caller's decision, and off unless asked for.
 *
 * This module cannot detect a terminal for itself. Next traces it into apps/web's
 * *Edge* bundle — `apps/web/instrumentation.ts` imports `@repo/env`, and because
 * `apps/web/proxy.ts` exists, Next compiles instrumentation for the Edge runtime
 * as well as Node. There, any `process` property other than `process.env` is a
 * **build** error, not a runtime one: optional chaining does not help, and neither
 * does instrumentation's `NEXT_RUNTIME` guard, because the module graph is traced
 * and compiled either way.
 *
 * So TTY detection lives in `./tty.mjs`, which only the raw `node` CLIs import.
 */
export const formatReport = ({ stage, problems = [], warnings = [], color = false }) => {
  const c = paint(color === true)
  const label = STAGE_LABELS[stage] ?? stage ?? 'all services'
  const out = []

  /**
   * Grouped by service, because that is the question being answered: not "which
   * of forty variables is missing" but "what does `db` still need". Entries with
   * no `service` fall under `other` rather than being dropped.
   */
  const byService = (entries) => {
    const groups = new Map()
    for (const entry of entries) {
      const service = entry.variable.service ?? 'other'
      if (!groups.has(service)) groups.set(service, [])
      groups.get(service).push(entry)
    }
    return groups
  }

  if (problems.length > 0) {
    const count = `${problems.length} problem${problems.length === 1 ? '' : 's'}`
    out.push('')
    out.push(
      `${c(ANSI.red, 'x')} ${c(ANSI.bold, 'Environment validation failed')} — ${count}   ${c(ANSI.dim, `[stage: ${label}]`)}`,
    )
    for (const [service, entries] of byService(problems)) {
      out.push('')
      out.push(`  ${c(ANSI.bold, `[${service}]`)}`)
      out.push('')
      for (const problem of entries) {
        out.push(renderProblem(problem, c))
        out.push('')
      }
    }
  }

  if (warnings.length > 0) {
    if (problems.length === 0) {
      out.push('')
      out.push(
        `${c(ANSI.yellow, '!')} ${c(ANSI.bold, 'Environment warnings')}   ${c(ANSI.dim, `[stage: ${label}]`)}`,
      )
    }
    for (const [service, entries] of byService(warnings)) {
      out.push('')
      out.push(`  ${c(ANSI.bold, `[${service}]`)}`)
      for (const warning of entries) out.push(renderWarning(warning, c))
    }
    out.push('')
  }

  if (out.length > 0) {
    out.push(`  ${c(ANSI.dim, '-> docs/ops/deployment.md#environment-variables')}`)
    out.push('')
  }

  return out.join('\n')
}

export { STAGE_LABELS }
