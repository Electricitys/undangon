import { Payload } from 'payload'
import { seedFirstUser } from './first-users'
import { seedUserTest } from './user-test'

export async function seed(payload: Payload) {
  payload.logger.info('---- Seeding Database ----')

  await seedFirstUser(payload)
  await seedUserTest(payload)
  // await seedKeys(payload)

  payload.logger.info('---- Seeding Complete ----')
}
