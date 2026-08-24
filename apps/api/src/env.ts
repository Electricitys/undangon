import { assertEnv, EnvValidationError, summarise } from '@repo/env'
import z from 'zod'

/**
 * Boot-time environment validation for the API.
 *
 * Two jobs, split deliberately:
 *
 * - **Presence and legality** come from `@repo/env`'s manifest, which the deploy
 *   preflight and the web build gate also read. Keeping required-ness in one
 *   place is what stops the three layers drifting apart, and it is where the
 *   operator-facing error message lives (which var, what for, which file).
 * - **Shape and types** stay in the zod schema below, because that is what the
 *   rest of the app wants to consume.
 *
 * Previously this file parsed a schema that did not match reality and then
 * printed the result — secrets included — to stdout on every boot.
 */

/**
 * `POSTGRES_PUSH` / `SQLITE_PUSH` are strings, and the consumers in
 * payload.config.ts compare them against the literal `'true'`. The old schema
 * used `z.coerce.boolean()`, which is not a string parser: it applies JS
 * truthiness, so the string `'false'` coerces to `true`. Anything not exactly
 * `'true'` is false.
 */
const booleanish = z
  .string()
  .optional()
  .transform((value) => value === 'true')

/**
 * Only the active adapter's connection string is required. The old schema
 * demanded both `POSTGRES_URI` and `SQLITE_URI` at once even though
 * `dbAdapter()` uses exactly one, so a correct production config failed it.
 */
const schema = z
  .object({
    PAYLOAD_SECRET: z.string().min(1),
    SERVER_URL: z.string().min(1),
    DATABASE_TYPE: z.union([z.literal('postgres'), z.literal('sqlite')]).default('postgres'),
    POSTGRES_URI: z.string().optional(),
    POSTGRES_PUSH: booleanish,
    SQLITE_URI: z.string().optional(),
    SQLITE_PUSH: booleanish,
    ALLOWED_ORIGINS: z.string().optional(),
    MARKETPLACE_PAID_ITEMS: z.union([z.literal('on'), z.literal('off')]).default('off'),
    SEED_ADMIN_USERNAME: z.string().optional(),
    SEED_ADMIN_EMAIL: z.string().optional(),
    SEED_ADMIN_PASSWORD: z.string().optional(),
    SEED_SYSADMIN_USERNAME: z.string().optional(),
    SEED_SYSADMIN_EMAIL: z.string().optional(),
    SEED_SYSADMIN_PASSWORD: z.string().optional(),
    SEED_GENERATOR_API_KEY: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    const uri = env.DATABASE_TYPE === 'postgres' ? 'POSTGRES_URI' : 'SQLITE_URI'
    if (!env[uri]) {
      ctx.addIssue({
        code: 'custom',
        path: [uri],
        message: `${uri} is required when DATABASE_TYPE is \`${env.DATABASE_TYPE}\`.`,
      })
    }
  })

export type EnvType = z.infer<typeof schema>

export { schema as envSchema }

/**
 * Validates the environment and returns it typed. Throws on anything missing,
 * rejected or malformed — a container that cannot be configured correctly
 * should fail loudly at boot rather than serve wrong behaviour.
 */
export function envConfigure(): EnvType {
  try {
    // Manifest first: it produces the readable, actionable report. The zod parse
    // below would only ever say "Required" against a path.
    assertEnv({ stage: 'runtime-api' })
  } catch (error) {
    if (error instanceof EnvValidationError) {
      console.error(error.report)
      throw new Error('Environment validation failed — see the report above.')
    }
    throw error
  }

  const parsed = schema.safeParse(process.env)
  if (!parsed.success) {
    console.error(`\n[APP] Environment did not match the expected shape:\n${z.prettifyError(parsed.error)}\n`)
    throw new Error('Environment validation failed — see the report above.')
  }

  // Never log the values themselves. `summarise` prints `<set, hidden>` for
  // anything the manifest marks secret, so PAYLOAD_SECRET and POSTGRES_URI stay
  // out of container logs.
  console.log(`[APP] Environment verified:\n${summarise({ stage: 'runtime-api' })}`)

  return parsed.data
}
