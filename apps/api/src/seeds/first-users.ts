import crypto from 'node:crypto'
import type { Payload } from 'payload'

export const seedFirstUser = async (payload: Payload) => {
  // Check if any users exist
  const users = await payload.find({
    collection: 'users',
    limit: 1,
  })

  if (users.totalDocs === 0) {
    payload.logger.info('No users found, creating default admin user...')
    await payload.create({
      collection: 'users',
      data: {
        email: 'admin@undangon.com',
        username: 'admin',
        password: 'changeme', // Ensure you change this in production
        roles: ['admin'],
        name: 'Admin User',
      },
    })
    const apiKey = crypto.randomUUID()
    const publicUser = await payload.create({
      collection: 'users',
      data: {
        email: 'public@undangon.local',
        username: 'public',
        password: 'changeme', // Ensure you change this in production
        roles: ['admin'],
        name: 'Public User',
        enableAPIKey: true,
        apiKey: apiKey,
      },
    })
    payload.logger.info('Admin and Public user created successfully.')

    await payload.create({
      collection: 'keys',
      data: {
        apiKey: apiKey,
        enableAPIKey: true,
        name: 'Public Access',
        owner: publicUser.id,
      },
    })
    payload.logger.info('Key for public access was created successfully.')
  } else {
    payload.logger.info('Users already exist, skipping initial seed.')
  }
}
