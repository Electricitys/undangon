import type { Payload } from 'payload'

/** Arbitrary but stable namespace ("undg") so our locks can't collide with others. */
const LOCK_NAMESPACE = 0x756e6467

const MAX_ATTEMPTS = 10
const RETRY_DELAY_MS = 100

type LockClient = {
  query: (text: string, values?: unknown[]) => Promise<{ rows?: Array<Record<string, unknown>> }>
  release: () => void
}

type PoolLike = { connect: () => Promise<LockClient> }

const getPool = (payload: Payload): PoolLike | null => {
  const pool = (payload.db as unknown as { pool?: PoolLike }).pool
  return typeof pool?.connect === 'function' ? pool : null
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Serializes `fn` per user across processes using a Postgres advisory lock, so
 * concurrent "find-or-create" callers can't interleave.
 *
 * Deliberately best-effort: on the SQLite fallback, or if the lock can't be
 * acquired promptly, `fn` still runs — correctness is guaranteed by the unique
 * constraint on `teams.personalKey` plus the catch-conflict-and-refetch in
 * `ensurePersonalTeam`. The lock is an optimization that turns a racing error
 * path into an orderly queue; it must never become a way to hang a request.
 */
export const withUserLock = async <T>(
  payload: Payload,
  userId: number,
  fn: () => Promise<T>,
): Promise<T> => {
  const pool = getPool(payload)
  if (!pool) return fn()

  let client: LockClient
  try {
    client = await pool.connect()
  } catch {
    return fn()
  }

  let acquired = false
  try {
    for (let attempt = 0; attempt < MAX_ATTEMPTS && !acquired; attempt++) {
      const res = await client.query('SELECT pg_try_advisory_lock($1, $2) AS locked', [
        LOCK_NAMESPACE,
        userId,
      ])
      acquired = res?.rows?.[0]?.locked === true
      if (!acquired) await sleep(RETRY_DELAY_MS)
    }

    if (!acquired) {
      payload.logger.warn(
        `withUserLock: could not acquire advisory lock for user ${userId}; proceeding (unique constraint still guards).`,
      )
    }

    return await fn()
  } finally {
    if (acquired) {
      // A dead connection releases session locks automatically, so failures here are non-fatal.
      await client
        .query('SELECT pg_advisory_unlock($1, $2)', [LOCK_NAMESPACE, userId])
        .catch(() => undefined)
    }
    client.release()
  }
}
