import { User } from '@/payload-types'
import type { Payload } from 'payload'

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

export const seedUserTest = async (payload: Payload) => {
  // Check if any users exist
  const users = await payload.find({
    collection: 'users',
    where: {
      username: {
        in: userTest.map(({ username }) => username),
      },
    },
    depth: 0,
  })

  for (const u of userTest) {
    const user = users.docs.find(({ username }) => username === u.username)
    if (!user) {
      payload.logger.info(`No user called \`${u.username}\` found, creating test user...`)
      await payload.create({
        collection: 'users',
        data: {
          email: `${u.username}@example.com`,
          username: u.username,
          password: 'changeme', // Ensure you change this in production
          roles: u.roles,
          name: u.name,
        },
      })
      payload.logger.info(`User \`${u.username}\` created successfully.`)
    }
  }
}
