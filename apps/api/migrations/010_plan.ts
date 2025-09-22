// For more information about this file see https://dove.feathersjs.com/guides/cli/knexfile.html
import type { Knex } from 'knex'

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('plans', t => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'))
    t.string('slug').notNullable().unique() // e.g. pro-monthly
    t.string('name').notNullable()
    t.string('stripe_price_id').nullable()
    t.integer('price_cents').nullable()
    t.string('currency', 8).defaultTo('USD')
    t.jsonb('features').defaultTo('[]') // features list / limits
    t.boolean('is_public').defaultTo(true)
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
    t.timestamp('updated_at').notNullable().defaultTo(knex.fn.now())
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('plans')
}
