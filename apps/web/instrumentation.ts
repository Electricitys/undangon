import { assertEnv, EnvValidationError, summarise } from '@repo/env'

/**
 * Boot-time environment validation for the web server, mirroring
 * `apps/api/src/instrumentation.ts`.
 *
 * Only the *runtime* variables are checked here. The `NEXT_PUBLIC_*` set was
 * already inlined into the bundle when the image was built, so by the time this
 * runs it is far too late to complain about them — that gate lives in
 * `scripts/check-env.mjs` and runs during `next build`.
 *
 * `SERVER_URL` is the one that most needs this. `proxy.ts` handles its absence
 * softly (it logs and falls through to `NextResponse.next()`), which turns a
 * misconfiguration into every `/api/*` route quietly 404ing rather than an
 * error anyone would notice. Failing at boot makes it obvious instead.
 */
export function register() {
  // Next calls `register()` once per runtime, Edge included. These variables
  // are only meaningful to the Node server, and the Edge runtime has no
  // `process.stderr` — running there produced a build error on every request.
  if (process.env.NEXT_RUNTIME !== 'nodejs') return

  console.log(`[APP] Version: ${process.env.NEXT_PUBLIC_APP_VERSION}`)

  try {
    assertEnv({ stage: 'runtime-web' })
  } catch (error) {
    if (error instanceof EnvValidationError) {
      // console.error, not process.stderr.write: same destination, no Node-only
      // API in a file the Edge bundler still parses.
      console.error(error.report)
      throw new Error('Environment validation failed — see the report above.')
    }
    throw error
  }

  console.log(`[APP] Environment verified:\n${summarise({ stage: 'runtime-web' })}`)
}
