import type { Access, Where } from 'payload'
import { adminOnly, isAdmin } from '@/utils/content-access'
import { authNormalize } from '@/utils/user-normalize'

/**
 * Plans are a price list, not user content.
 *
 * Read is open to any signed-in user, but narrowed to the tiers actually on
 * sale — the billing page needs the catalogue to render an upgrade grid, and
 * hiding a plan behind admin-only read would mean proxying every price through
 * a bespoke endpoint. Anonymous visitors read the same list through
 * `GET /plans/public`, which whitelists the response.
 *
 * Writes are admin-only, which *is* the "manually managed billing" requirement:
 * a plan's `features` are enforced limits, so anyone who can edit a plan can
 * grant themselves unlimited everything.
 *
 * Previously this checked `['admin']` only — so `system-admin`, the platform
 * operator role, could not read plans at all — and declared no create/update/
 * delete, which falls through to Payload's authenticated default (any logged-in
 * user could rewrite the price list).
 */
export const canReadPlan: Access = ({ req }) => {
  const user = authNormalize(req.user)?.user
  if (!user) return false
  if (isAdmin(user.roles)) return true
  const and: Where[] = [{ isActive: { equals: true } }, { isPublic: { equals: true } }]
  return { and }
}

export const canManagePlan = adminOnly
