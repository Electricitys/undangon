import type { Payload } from 'payload'
import type { Key, User } from '@/payload-types'
import { isDev, isTest } from '@/utils/helper'

/**
 * A service credential for the AI template generator, on the `keys` collection.
 *
 * `keys` rather than the built-in `users.apiKey`, because it is this platform's
 * own mechanism: a key is a *row* — named, owned, and independently revocable —
 * so the generator's credential can be withdrawn without touching the operator
 * account it acts as. `authNormalize` resolves the key back to its `owner`, which
 * is what makes `keys API-Key …` authenticate as that user.
 *
 * ## Why the owner is `sys-admin`
 *
 * A generated template is a **platform** template. Whoever owns this key owns
 * every template the generator writes, so pointing it at a designer account
 * would attribute machine-generated work to a person — the exact
 * misrepresentation `ai-template-seeding.md` §Provenance exists to prevent.
 *
 * ## Why nothing is seeded in tests
 *
 * Seeds run from `onInit`, and the integration suite boots one Payload per vitest
 * worker — so this races a dozen copies of itself. `keys` has no unique index to
 * arbitrate on (unlike `users.username`), so a race would quietly leave duplicate
 * live credentials rather than throw. Nothing in the suite authenticates with this
 * key, so the honest fix is not to create it there at all.
 */

const KEY_NAME = 'AI template generator'

/** Obviously a placeholder, and refused outside development — see below. */
const DEV_FALLBACK = 'dev-only-generator-key-change-me'

const findKey = async (payload: Payload, ownerId: number): Promise<Key | null> => {
  const found = await payload.find({
    collection: 'keys',
    where: { and: [{ name: { equals: KEY_NAME } }, { owner: { equals: ownerId } }] },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  return (found.docs[0] as Key) ?? null
}

export const seedKeys = async (payload: Payload) => {
  // See the note above: one Payload per worker, and no unique index to lose a
  // race against.
  if (isTest) return

  const configured = process.env.SEED_GENERATOR_API_KEY
  // A known, published credential is a total compromise wherever it is real, so
  // the same rule `seedFirstUser` applies to default passwords applies harder
  // here: outside development, provision this only when someone has explicitly
  // chosen the value.
  if (!configured && !isDev) {
    payload.logger.info(
      'Skipping the generator API key: set SEED_GENERATOR_API_KEY to provision one ' +
        'outside development.',
    )
    return
  }

  const username = process.env.SEED_SYSADMIN_USERNAME || 'sys-admin'
  const owner = await payload.find({
    collection: 'users',
    where: { username: { equals: username } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })

  const sysAdmin = owner.docs[0] as User | undefined
  if (!sysAdmin) {
    // Not an error: `seedFirstUser` declines to create a default-password
    // superuser outside development, so there is legitimately nothing to own it.
    payload.logger.info(
      `Skipping the generator API key: no \`${username}\` account to own it.`,
    )
    return
  }

  // Never updated, matching `ensureSeedUser`: rotating a live credential on
  // restart would break whatever is holding it, and an operator who changed this
  // deliberately must not have it changed back.
  if (await findKey(payload, sysAdmin.id)) return

  payload.logger.info(`No \`${KEY_NAME}\` key found, creating...`)

  await payload.create({
    collection: 'keys',
    data: {
      name: KEY_NAME,
      owner: sysAdmin.id,
      enableAPIKey: true,
      apiKey: configured || DEV_FALLBACK,
      meta: {
        purpose:
          'Owns templates written by `gen:template --persist`. Platform templates, never designer work.',
      },
    },
    overrideAccess: true,
  })

  payload.logger.info(
    configured
      ? `Key \`${KEY_NAME}\` created for \`${username}\`.`
      : `Key \`${KEY_NAME}\` created for \`${username}\` with the development ` +
          `fallback value. Set SEED_GENERATOR_API_KEY to choose your own.`,
  )
}
