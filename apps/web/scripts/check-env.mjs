import { config as loadEnvFile } from 'dotenv'
import { checkEnv, formatReport } from '@repo/env'
// Separate entry point on purpose: it reads `process.stderr`, which only a raw
// `node` process like this one may do. See packages/env/src/tty.mjs.
import { stderrColor } from '@repo/env/tty'

/**
 * Build gate for the variables Next inlines into the bundle.
 *
 * This has to run at *build* time rather than at boot because `NEXT_PUBLIC_*`
 * values are substituted into the JavaScript during `next build` and baked into
 * the image. A wrong value cannot be corrected by a container env var, a
 * restart, or a compose change — only by rebuilding. Catching it here is the
 * difference between a failed build and a production site quietly calling
 * `http://localhost:3000/api`.
 *
 * Wired to `prebuild`/`predev` beside vendor-lottie.mjs, and invoked again
 * inside the Docker builder stage so a manual `docker build` is covered too.
 */

/**
 * Load the same files Next would, in the same precedence order.
 *
 * This runs as a plain Node process *before* Next starts, so `process.env`
 * holds only what the shell exported — none of the `.env` files Next reads for
 * itself. Without this the check fails on a perfectly good local checkout,
 * demanding variables that are sitting in `apps/web/.env`.
 *
 * dotenv does not overwrite an already-set variable, so first file wins and
 * real environment variables outrank every file — which is also what makes this
 * correct inside Docker, where `.dockerignore` excludes every `.env` and the
 * values arrive as build args instead.
 */
const mode = process.env.NODE_ENV || 'development'
for (const file of [`.env.${mode}.local`, '.env.local', `.env.${mode}`, '.env']) {
  loadEnvFile({ path: file, quiet: true })
}

const color = stderrColor()
const { problems, warnings } = checkEnv({ stage: 'build', nodeEnv: mode })

if (warnings.length > 0) {
  process.stderr.write(formatReport({ stage: 'build', warnings, color }))
}

if (problems.length > 0) {
  process.stderr.write(formatReport({ stage: 'build', problems, color }))
  process.stderr.write(
    'These are inlined into the bundle at build time. Set them as build args and rebuild —\n' +
      'setting them on the container later will not change the built output.\n\n',
  )
  process.exit(1)
}
