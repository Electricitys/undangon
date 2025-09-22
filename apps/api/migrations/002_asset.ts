// For more information about this file see https://dove.feathersjs.com/guides/cli/knexfile.html
import type { Knex } from 'knex'

export async function up(knex: Knex): Promise<void> {
  // Assets
  await knex.schema.createTable('assets', t => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'))
    t.uuid('owner_id').nullable()
    t.string('storage_key').notNullable() // s3 key
    t.string('url').nullable()
    t.string('filename').nullable()
    t.string('mime_type').nullable()
    t.bigInteger('size').nullable()
    t.jsonb('meta').defaultTo('{}')
    t.boolean('is_public').defaultTo(true)
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
    t.foreign('owner_id').references('users.id').onDelete('SET NULL')

    t.index(['storage_key'])
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('assets')
}
