import type { Payload } from 'payload'
import type { User } from '@/payload-types'

export type SeedUserInput = {
  username: string
  email: string
  password: string
  roles: User['roles']
  name: string
}

const findByUsername = async (payload: Payload, username: string): Promise<User | null> => {
  const found = await payload.find({
    collection: 'users',
    where: { username: { equals: username } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  return (found.docs[0] as User) ?? null
}

/**
 * Find-or-create a seed user, safe to run concurrently.
 *
 * Seeds run from `onInit`, and the integration suite boots one Payload instance
 * per vitest worker — so every check-then-act here is racing a dozen copies of
 * itself. Losing that race hits the unique index on `username`, which would
 * throw straight out of `onInit` and fail every spec in that worker at
 * `beforeAll`. Same shape, and same recovery, as `ensurePersonalTeam`: let the
 * database arbitrate, then re-read the winner's row.
 *
 * Existing users are never modified — an operator's changed password or
 * adjusted roles must survive a restart.
 */
export const ensureSeedUser = async (
  payload: Payload,
  input: SeedUserInput,
): Promise<{ user: User; created: boolean }> => {
  const existing = await findByUsername(payload, input.username)
  if (existing) return { user: existing, created: false }

  payload.logger.info(`No user called \`${input.username}\` found, creating...`)

  try {
    const user = (await payload.create({
      collection: 'users',
      data: {
        email: input.email,
        username: input.username,
        password: input.password,
        roles: input.roles,
        name: input.name,
      },
      overrideAccess: true,
    })) as User
    payload.logger.info(`User \`${input.username}\` created successfully.`)
    return { user, created: true }
  } catch (err) {
    // Lost the race — another worker inserted first. Its row is the one we want.
    const winner = await findByUsername(payload, input.username)
    if (winner) return { user: winner, created: false }
    throw err
  }
}
