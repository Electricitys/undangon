import type { Field } from 'payload'
import { authNormalize } from '@/utils/user-normalize'

/**
 * The `owner` relationship, resolved through {@link authNormalize}.
 *
 * This existed as six hand-copied blocks — `templates`, `invitations`, `blocks`,
 * `block-packs`, `media`, `media-thumbnails` — each spelling the default as:
 *
 * ```ts
 * defaultValue: ({ user, req }) => req.user?.id || user?.id
 * ```
 *
 * which is wrong whenever the request is authenticated with an **API key**.
 * `req.user` is then a document from the `keys` collection, not a user, so
 * `req.user.id` is the *key's* id. The row gets an `owner` pointing at a user
 * that does not exist, and Postgres rejects it:
 *
 * ```
 * insert or update on table "templates" violates foreign key constraint
 * "templates_owner_id_users_id_fk"
 * ```
 *
 * A 500 is the lucky outcome — it only fails loudly because `keys.id` and
 * `users.id` are separate sequences. Where the numbers happened to collide it
 * would silently file content under an unrelated user.
 *
 * `authNormalize` is the one place that knows a credential may be a key whose
 * `owner` is the real user, and `attachTeamBeforeChange` already goes through it
 * — which is why `team` resolved correctly on the very request whose `owner` did
 * not. Expressing the field once is what stops the seventh copy getting it wrong
 * again.
 */
export const OwnerField = (overrides?: Partial<Field>): Field =>
  ({
    name: 'owner',
    type: 'relationship',
    relationTo: 'users',
    defaultValue: ({ user, req }) =>
      authNormalize(req?.user ?? null)?.user?.id ?? authNormalize(user ?? null)?.user?.id,
    ...overrides,
  }) as Field
