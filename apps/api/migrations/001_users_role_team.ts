// For more information about this file see https://dove.feathersjs.com/guides/cli/knexfile.html
import type { Knex } from 'knex'

export async function up(knex: Knex): Promise<void> {
  // Users
  await knex.schema.createTable('users', t => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'))
    t.string('username').notNullable().unique()
    t.string('email').notNullable().unique()
    t.string('password').nullable() // nullable for OAuth-only accounts
    t.string('name').nullable()
    t.string('avatar_asset_id').nullable()
    t.string('stripe_customer_id').nullable()
    t.jsonb('meta').defaultTo('{}')
    t.boolean('is_deleted').nullable()
    t.timestamp('deleted_at').nullable()
    t.timestamp('email_verified_at').nullable()
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
    t.timestamp('updated_at').notNullable().defaultTo(knex.fn.now())
  })

  // Roles
  await knex.schema.createTable('roles', t => {
    t.increments('id').primary()
    t.string('name').notNullable().unique() // e.g. user, designer, admin
    t.string('description').nullable()
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
  })

  // user_roles (many-to-many)
  await knex.schema.createTable('user_roles', t => {
    t.uuid('user_id').notNullable()
    t.integer('role_id').notNullable()
    t.primary(['user_id', 'role_id'])
    t.foreign('user_id').references('users.id').onDelete('CASCADE')
    t.foreign('role_id').references('roles.id').onDelete('CASCADE')
  })

  // Teams (optional multi-user collab)
  await knex.schema.createTable('teams', t => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'))
    t.string('name').notNullable()
    t.uuid('owner_id').notNullable()
    t.jsonb('meta').defaultTo('{}')
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
    t.timestamp('updated_at').notNullable().defaultTo(knex.fn.now())
    t.foreign('owner_id').references('users.id').onDelete('RESTRICT')
  })

  // team_members
  await knex.schema.createTable('team_members', t => {
    t.uuid('team_id').notNullable()
    t.uuid('user_id').notNullable()
    t.string('role').nullable() // e.g. member, admin (team-level)
    t.primary(['team_id', 'user_id'])
    t.foreign('team_id').references('teams.id').onDelete('CASCADE')
    t.foreign('user_id').references('users.id').onDelete('CASCADE')
  })

  // Inserting default data
  const admin_id = 'c590983b-2065-40ea-a156-6d81e4e539cb'
  await knex('users').insert([
    {
      id: admin_id,
      username: 'admin',
      email: 'dev.admin@example.com',
      password: null,
      name: 'Dev Admin',
      stripe_customer_id: null,
      meta: JSON.stringify({ super: true })
    }
  ])

  await knex('roles').insert([
    { id: 1, name: 'user', description: 'Regular end user' },
    { id: 2, name: 'designer', description: 'Template creator / designer' },
    { id: 3, name: 'admin', description: 'Platform administrator' }
  ])

  await knex('user_roles').insert([{ user_id: admin_id, role_id: 3 }])
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('team_members')
  await knex.schema.dropTableIfExists('teams')
  await knex.schema.dropTableIfExists('user_roles')
  await knex.schema.dropTableIfExists('roles')
  await knex.schema.dropTableIfExists('users')
}
