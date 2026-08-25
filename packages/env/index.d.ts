export type Stage = 'build' | 'runtime-web' | 'runtime-api' | 'infra'

export type Service = 'web' | 'api' | 'db' | 'font-source' | 'backup' | 'deploy'

export interface EnvVar {
  /** The name the running service reads — often not ours to choose. */
  name: string
  /** The prefixed key in `.env` that docker-compose maps from. Absent when the
   *  value is derived by compose, or is development-only. */
  composeKey?: string
  service?: Service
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
  /** The name actually looked up — `composeKey` or `name`, per `lookup`. */
  key?: string
  value?: string
  detail?: string
}

export interface CheckResult {
  problems: Problem[]
  warnings: Array<{ variable: EnvVar; key?: string }>
  values: Record<string, string>
  ok: boolean
}

export interface CheckOptions {
  /** A single stage. Ignored when `stages` is given. */
  stage?: Stage
  /** Several stages at once — used by the deploy preflight. */
  stages?: Stage[]
  env?: Record<string, string | undefined>
  nodeEnv?: string
  /** Look variables up by their `.env` key or by the name the service reads.
   *  Defaults to `'name'`. */
  lookup?: 'name' | 'composeKey'
}

export declare const VARS: EnvVar[]
export declare function varsForStage(stage: Stage): EnvVar[]
export declare function checkEnv(options: CheckOptions): CheckResult
export declare function assertEnv(
  options: CheckOptions & { log?: (message: string) => void },
): Record<string, string>
export declare function summarise(options: {
  stage: Stage
  env?: Record<string, string | undefined>
  lookup?: 'name' | 'composeKey'
}): string
export declare function keyOf(variable: EnvVar, lookup?: 'name' | 'composeKey'): string
export declare function formatReport(options: {
  stage?: Stage
  problems?: Problem[]
  warnings?: Array<{ variable: EnvVar; key?: string }>
  /** ANSI colour. Defaults to `false` — a Node CLI opts in via `stderrColor()` from `@repo/env/tty`. */
  color?: boolean
}): string
export declare class EnvValidationError extends Error {
  report: string
  problems: Problem[]
}
