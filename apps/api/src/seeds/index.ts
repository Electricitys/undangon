import { Payload } from 'payload'
import { seedUsers } from './users'

export function seed(payload: Payload) {
  payload.logger.info('---- Seeding Database ----')

  seedUsers(payload)

  payload.logger.info('---- Seeding Complete ----')
}
