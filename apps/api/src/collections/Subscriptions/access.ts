import { adminOnly, teamScopedRead } from '@/utils/content-access'

/**
 * A team may see its own subscription; only an admin may write one.
 *
 * The write restriction is the whole "manually managed billing" design. There is
 * no gateway to verify a payment, so the only thing standing between a user and
 * a free upgrade is that they cannot create the row. Customers express intent
 * through `POST /orders/request`, which creates a *pending order* — an admin
 * marking that order paid is what provisions the subscription.
 */
export const canReadSubscription = teamScopedRead()

export const canManageSubscription = adminOnly
