import { Payload } from 'payload'
import { seedFirstUser } from './first-users'
import { seedUserTest } from './user-test'
import { seedPlansCollection } from './plans'
import { seedKeys } from './keys'
import { seedBlocks } from './blocks'

export async function seed(payload: Payload) {
  payload.logger.info('---- Seeding Database ----')

  await seedFirstUser(payload)
  await seedUserTest(payload)
  // The free tier must exist before anyone creates content: with no plan flagged
  // `isDefault`, every team falls back to `FREE_FALLBACK` in code, which works
  // but is not tunable by an operator.
  await seedPlansCollection(payload)
  // After the users: it is owned by `sys-admin`, and declines to run if that
  // account does not exist.
  await seedKeys(payload)
  // Also after the users, and for the same reason: the starter fragments are owned by
  // `sys-admin`'s personal team, and they are what make the editor's Library panel
  // non-empty on a fresh install.
  await seedBlocks(payload)

  payload.logger.info('---- Seeding Complete ----')
}
