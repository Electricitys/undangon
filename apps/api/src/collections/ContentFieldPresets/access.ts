import type { Access, Where } from 'payload'
import { adminOnly, isAdmin } from '@/utils/content-access'
import { authNormalize } from '@/utils/user-normalize'

/**
 * Presets are a platform vocabulary, not user content — the same shape as
 * `Plans/access.ts`, for the same reasons.
 *
 * Read is open to any signed-in user, narrowed by a `Where` to the rows actually
 * in use. Every designer needs it: the Content Fields panel offers presets, and
 * the Templates create hook resolves one on their behalf. Proxying that through a
 * bespoke endpoint would buy nothing — a starter field list is not a secret.
 *
 * Writes are admin-only. A preset is what a category's templates start out
 * declaring, so anyone who can edit one can change what every future template of
 * that kind ships with.
 */
export const canReadContentFieldPreset: Access = ({ req }) => {
  const user = authNormalize(req.user)?.user
  if (!user) return false
  if (isAdmin(user.roles)) return true
  const and: Where[] = [{ isActive: { equals: true } }]
  return { and }
}

export const canManageContentFieldPreset = adminOnly
