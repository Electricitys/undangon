// For more information about this file see https://dove.feathersjs.com/guides/cli/knexfile.html
import type { Knex } from 'knex'

export async function up(knex: Knex): Promise<void> {
  // Webhooks (incoming webhook events from Stripe etc)
  await knex.schema.createTable('webhooks', t => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'))
    t.string('provider').notNullable() // e.g. stripe
    t.string('event_type').notNullable()
    t.jsonb('payload').notNullable()
    t.boolean('processed').defaultTo(false)
    t.text('processing_error').nullable()
    t.timestamp('received_at').notNullable().defaultTo(knex.fn.now())
    t.timestamp('processed_at').nullable()
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('webhooks')
}
