import type { Payload } from 'payload'

export const seedUsers = async (payload: Payload) => {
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
        password: 'password', // Ensure you change this in production
        roles: ['admin'],
        name: 'Admin User',
      },
    })
    payload.logger.info('Admin user created successfully.')
  } else {
    payload.logger.info('Users already exist, skipping initial seed.')
  }
}
