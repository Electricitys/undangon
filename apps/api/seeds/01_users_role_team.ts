import { Knex } from 'knex'
import { v4 as uuid } from 'uuid'

export const userIds = {
  aliceId: 'ec69ba53-0b14-49c6-9233-d78b732551a2', // designer
  bobId: '8368567f-c160-4396-b789-30e7e091cbd1', // end user
  carolId: '7c2e736b-529c-4c4c-8fea-aa674a4048d7', // designer + seller
  devId: 'd9c43194-c207-4dc3-8512-3919ec5b4a24' // admin
}

export const teamIds = {
  teamId: 'c590983b-2065-40ea-a156-6d81e4e539cb'
}

export async function seed(knex: Knex): Promise<void> {
  // Clean existing data (reverse FK order)
  await knex('team_members').del()
  await knex('teams').del()
  await knex('user_roles').del()
  await knex('roles').del()
  await knex('users').del()

  // Roles
  await knex('roles').insert([
    { id: 1, name: 'user', description: 'Regular end user' },
    { id: 2, name: 'designer', description: 'Template creator / designer' },
    { id: 3, name: 'admin', description: 'Platform administrator' }
  ])

  // Users
  const aliceId = userIds.aliceId // designer
  const bobId = userIds.bobId // end user
  const carolId = userIds.carolId // designer + seller
  const devId = userIds.devId // admin

  await knex('users').insert([
    {
      id: aliceId,
      username: 'alice.des',
      email: 'alice+designer@example.com',
      password: null,
      name: 'Alice Designer',
      stripe_customer_id: null,
      meta: JSON.stringify({ bio: 'Illustrator' })
    },
    {
      id: bobId,
      username: 'bob.end',
      email: 'bob.enduser@example.com',
      password: null,
      name: 'Bob Enduser',
      stripe_customer_id: null,
      meta: JSON.stringify({ invited_count: 0 })
    },
    {
      id: carolId,
      username: 'carol.creator',
      email: 'carol.creator@example.com',
      password: null,
      name: 'Carol Creator',
      stripe_customer_id: null,
      meta: JSON.stringify({ shop: 'Carol Templates' })
    },
    {
      id: devId,
      username: 'admin',
      email: 'dev.admin@example.com',
      password: null,
      name: 'Dev Admin',
      stripe_customer_id: null,
      meta: JSON.stringify({ super: true })
    }
  ])

  // user_roles
  await knex('user_roles').insert([
    { user_id: aliceId, role_id: 2 }, // alice is designer
    { user_id: bobId, role_id: 1 }, // bob is user
    { user_id: carolId, role_id: 2 }, // carol designer
    { user_id: carolId, role_id: 1 }, // carol also user
    { user_id: devId, role_id: 3 } // dev admin
  ])

  // Teams
  const teamId = teamIds.teamId
  await knex('teams').insert([
    { id: teamId, name: 'Team Awesome', owner_id: carolId, meta: JSON.stringify({ plan: 'pro' }) }
  ])

  // team_members
  await knex('team_members').insert([{ team_id: teamId, user_id: carolId, role: 'owner' }])

  // Done
  console.log('Seed completed: inserted sample users and teams.')
}
