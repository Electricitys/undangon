export type Stage = 'build' | 'runtime-web' | 'runtime-api' | 'infra'

export interface EnvVar {
  name: string
  stage: Stage
  required?: Array<'production' | 'development'>
  requiredWhen?: Record<string, string>
  setIn?: string
  description?: string
  example?: string
  default?: string
  whenUnset?: string
  secret?: boolean
  reject?: string[]
  pattern?: string
  enum?: string[]
}

export interface Problem {
  kind: 'MISSING' | 'REJECTED' | 'INVALID'
  variable: EnvVar
  value?: string
  detail?: string
}

export interface CheckResult {
  problems: Problem[]
  warnings: Array<{ variable: EnvVar }>
  values: Record<string, string>
  ok: boolean
}

export interface CheckOptions {
  stage: Stage
  env?: Record<string, string | undefined>
  nodeEnv?: string
}

export declare const VARS: EnvVar[]
export declare function varsForStage(stage: Stage): EnvVar[]
export declare function checkEnv(options: CheckOptions): CheckResult
export declare function assertEnv(
  options: CheckOptions & { log?: (message: string) => void },
): Record<string, string>
export declare function summarise(options: { stage: Stage; env?: Record<string, string | undefined> }): string
export declare function formatReport(options: {
  stage: Stage
  problems?: Problem[]
  warnings?: Array<{ variable: EnvVar }>
  /** ANSI colour. Defaults to `false` — a Node CLI opts in via `stderrColor()` from `@repo/env/tty`. */
  color?: boolean
}): string
export declare class EnvValidationError extends Error {
  report: string
  problems: Problem[]
}
