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

/** Colour only when stderr is a terminal; CI logs and `docker build` output stay clean. */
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
 *   MISSING   NEXT_PUBLIC_SERVER_URL
 *             API base URL the browser calls...
 *             Set in: CI build-arg (...)
 *             Example: https://undangon.com/api
 */
const renderProblem = (problem, c) => {
  const { kind, variable, value, detail } = problem
  const tag = { MISSING: 'MISSING ', REJECTED: 'REJECTED', INVALID: 'INVALID ' }[kind] ?? kind
  const lines = [`  ${c(ANSI.red, c(ANSI.bold, tag))}  ${c(ANSI.bold, variable.name)}`]

  if (kind !== 'MISSING') lines.push(`            ${showValue(variable, value)}`)
  if (detail) lines.push(`            ${indent(detail)}`)
  if (variable.description) lines.push(`            ${c(ANSI.dim, indent(variable.description))}`)
  if (variable.setIn) lines.push(`            Set in: ${c(ANSI.cyan, variable.setIn)}`)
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
  const consequence =
    variable.whenUnset ?? `no value set${variable.default ? `; defaults to ${variable.default}` : ''}`
  return `  ${c(ANSI.yellow, '! OPTIONAL')}  ${c(ANSI.bold, variable.name)} unset — ${indent(consequence, 14)}`
}

export const formatReport = ({ stage, problems = [], warnings = [], color }) => {
  // Optional chaining, not `process.stderr.isTTY` directly: Next traces this
  // module into the Edge runtime bundle, where `process.stderr` does not exist
  // and a bare property access is a build error rather than a runtime one.
  const enabled = color ?? (process.stderr?.isTTY === true && !process.env.NO_COLOR)
  const c = paint(enabled)
  const label = STAGE_LABELS[stage] ?? stage
  const out = []

  if (problems.length > 0) {
    const count = `${problems.length} problem${problems.length === 1 ? '' : 's'}`
    out.push('')
    out.push(
      `${c(ANSI.red, 'x')} ${c(ANSI.bold, 'Environment validation failed')} — ${count}   ${c(ANSI.dim, `[stage: ${label}]`)}`,
    )
    out.push('')
    for (const problem of problems) {
      out.push(renderProblem(problem, c))
      out.push('')
    }
  }

  if (warnings.length > 0) {
    if (problems.length === 0) {
      out.push('')
      out.push(
        `${c(ANSI.yellow, '!')} ${c(ANSI.bold, 'Environment warnings')}   ${c(ANSI.dim, `[stage: ${label}]`)}`,
      )
      out.push('')
    }
    for (const warning of warnings) out.push(renderWarning(warning, c))
    out.push('')
  }

  if (out.length > 0) {
    out.push(`  ${c(ANSI.dim, '-> docs/ops/deployment.md#environment-variables')}`)
    out.push('')
  }

  return out.join('\n')
}

export { STAGE_LABELS }
