import { User } from '@/payload-types'
import type { Payload } from 'payload'
import { ensureSeedUser } from './ensure-user'

const userTest: {
  name: string
  username: string
  roles: User['roles']
}[] = [
  {
    name: 'User',
    username: 'user-1',
    roles: ['user'],
  },
  {
    name: 'User Designer',
    username: 'designer-1',
    roles: ['designer'],
  },
]

/**
 * Fixture accounts for manual testing. Goes through `ensureSeedUser` for the
 * same reason the platform seed does: the integration suite boots one Payload
 * per vitest worker, so a bare find-then-create races itself into a unique
 * violation on `username` and takes `onInit` down with it.
 */
export const seedUserTest = async (payload: Payload) => {
  for (const u of userTest) {
    await ensureSeedUser(payload, {
      username: u.username,
      email: `${u.username}@example.com`,
      password: 'changeme', // Ensure you change this in production
      roles: u.roles,
      name: u.name,
    })
  }
}
