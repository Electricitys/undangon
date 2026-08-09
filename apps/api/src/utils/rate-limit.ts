import type { PayloadRequest } from 'payload'

/**
 * A small in-memory sliding-window limiter for the **anonymous** endpoints.
 *
 * ## What it is guarding, which is now two different things
 *
 * **Code-gated routes** — RSVP (`guests.code`, ~59 bits) and check-in
 * (`invitations.checkinCode`). Enumeration is not a practical attack on these, so
 * the limiter is a *backstop*: it stops somebody who already holds a real link
 * from turning it into a database write per millisecond. Nothing here is
 * protecting a secret.
 *
 * **The wishes wall** — `POST /invitations/public/:slug/wishes`. This one is
 * reached by the invitation URL itself, which is meant to be shared, so there is
 * no capability in front of it at all. Here the limiter is a **primary control**,
 * and it is a weak one; that is exactly why the handler carries a honeypot, a link
 * quarantine, duplicate suppression and a per-invitation ceiling rather than
 * leaning on this module. Do not add a third open write path on the assumption
 * that this file is doing more than it is.
 *
 * (This comment used to open "every anonymous route this guards is reached by an
 * unguessable code". That stopped being true the day the wall shipped, and a
 * stale security rationale is worse than none — it is the thing the next person
 * reasons from.)
 *
 * ## The limitation, stated plainly
 *
 * State lives in this process. Two API instances behind a load balancer means two
 * independent windows, so the effective limit is `limit × instances`, and a
 * restart clears everything. There is no Redis in this repo and no jobs or queue
 * infrastructure either (see the note in `entitlements.ts` about why expiry is
 * lazy) — introducing one for this would be a large piece of operational surface
 * bought for a small risk. If a real gateway-level limiter ever lands, delete
 * this and route through it; nothing else depends on the module.
 *
 * Memory is bounded by sweeping expired buckets on write, so a burst of distinct
 * IPs cannot grow the map indefinitely.
 */

type Bucket = { hits: number[]; expiresAt: number }

const buckets = new Map<string, Bucket>()

/** Sweep at most this often, so a hot endpoint does not walk the map per request. */
const SWEEP_INTERVAL_MS = 60_000
let lastSweep = 0

const sweep = (now: number): void => {
  if (now - lastSweep < SWEEP_INTERVAL_MS) return
  lastSweep = now
  for (const [key, bucket] of buckets) {
    if (bucket.expiresAt <= now) buckets.delete(key)
  }
}

export type RateLimitResult = {
  allowed: boolean
  /** Whole seconds until the caller may retry. `0` when allowed. */
  retryAfter: number
}

/**
 * Records a hit against `key` and reports whether it is within `limit` per
 * `windowMs`.
 *
 * Counts the *attempt*, not the success: a caller who trips the limit and keeps
 * trying keeps the window open, which is the behaviour you want from something
 * being hammered.
 */
export const rateLimit = (
  key: string,
  { limit, windowMs }: { limit: number; windowMs: number },
): RateLimitResult => {
  const now = Date.now()
  sweep(now)

  const bucket = buckets.get(key)
  const hits = (bucket?.hits ?? []).filter((at) => now - at < windowMs)

  hits.push(now)
  buckets.set(key, { hits, expiresAt: now + windowMs })

  if (hits.length <= limit) return { allowed: true, retryAfter: 0 }

  const oldest = hits[0]!
  return { allowed: false, retryAfter: Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000)) }
}

/**
 * Best-effort client address.
 *
 * Behind the web app's proxy (`apps/web/proxy.ts`) the socket address is the
 * proxy's, so the forwarded headers are the only signal — and they are
 * client-controlled, which is precisely why the code, not the IP, is the security
 * boundary. Falls back to a shared bucket rather than to *no* limit, so a request
 * with no usable address is still counted.
 */
export const clientKey = (req: PayloadRequest): string => {
  const forwarded = req.headers?.get?.('x-forwarded-for')
  const first = forwarded?.split(',')[0]?.trim()
  return first || req.headers?.get?.('x-real-ip') || 'unknown'
}

/** Turns a tripped limit into the response every caller should return. */
export const tooManyRequests = (retryAfter: number): Response =>
  Response.json(
    { errors: [{ message: 'Too many requests. Please try again in a moment.' }] },
    { status: 429, headers: { 'Retry-After': String(retryAfter) } },
  )

/** Test seam: drops all recorded windows. Never called in application code. */
export const __resetRateLimits = (): void => {
  buckets.clear()
  lastSweep = 0
}
