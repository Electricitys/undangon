/**
 * Liveness probe for the `web` container.
 *
 * Path is `/healthz`, not `/api/health`: `proxy.ts` matches `/api/:path*` and
 * rewrites it to the API, so a probe under `/api` would never be answered by
 * this app at all — it would silently measure the API's health instead.
 *
 * Deliberately shallow. The web app owns no data; if its process is answering,
 * it is doing its job. The API's own readiness is checked by the API's probe,
 * and compose already gates `web` behind `api` being healthy.
 */
export const dynamic = 'force-dynamic'

export const GET = async () =>
  Response.json({
    status: 'ok',
    version: process.env.NEXT_PUBLIC_APP_VERSION ?? null,
  })
