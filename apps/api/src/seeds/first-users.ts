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
    payload.logger.info('Admin user created successfully.')

    // NOTE: this used to also create a `public` user with `roles: ['admin']` plus
    // a "Public Access" API key, which the web app used to render public pages.
    // Public pages now authenticate with nothing — they read published content
    // through the `/{invitations,templates}/public/:slug` endpoints — so that
    // admin-privileged key no longer exists. If you need a service credential
    // for a script, create a dedicated least-privilege user for it.
  } else {
    payload.logger.info('Users already exist, skipping initial seed.')
  }
}
