import { Payload } from 'payload'
import { seedFirstUser } from './first-users'

export async function seed(payload: Payload) {
  payload.logger.info('---- Seeding Database ----')

  await seedFirstUser(payload)
  // await seedKeys(payload)

  payload.logger.info('---- Seeding Complete ----')
}
