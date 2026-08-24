import { getPayload } from 'payload'

import config from '@/payload.config'

/**
 * Readiness probe for the `api` container.
 *
 * This deliberately touches the database rather than just returning 200.
 * `payload.config.ts` runs the whole seed in `onInit`, so the HTTP port opens
 * well before the API can actually serve a request — a process-liveness check
 * would report healthy during that window and let compose start `web`, and a
 * deploy, against an API that is not ready.
 *
 * Served at `/health` rather than `/api/health`: everything under `/api` on
 * this app is Payload's `[...slug]` catch-all, and a probe has no business
 * sharing a namespace with it.
 *
 * Replaces the Payload starter's `my-route` example endpoint.
 */
export const dynamic = 'force-dynamic'

export const GET = async () => {
  const started = Date.now()

  try {
    const payload = await getPayload({ config: await config })

    // Cheapest query that proves the pool is live and the schema is present.
    await payload.count({ collection: 'users' })

    return Response.json({
      status: 'ok',
      database: 'reachable',
      version: process.env.NEXT_PUBLIC_APP_VERSION ?? null,
      durationMs: Date.now() - started,
    })
  } catch (error) {
    // The message is intentionally generic — a probe response should not
    // describe the database to whoever can reach it. The detail goes to logs.
    console.error('[health] readiness check failed:', error)

    return Response.json(
      { status: 'error', database: 'unreachable', durationMs: Date.now() - started },
      { status: 503 },
    )
  }
}
