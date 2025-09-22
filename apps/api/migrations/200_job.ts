// For more information about this file see https://dove.feathersjs.com/guides/cli/knexfile.html
import type { Knex } from 'knex'

export async function up(knex: Knex): Promise<void> {
  // Jobs (background job refs for rendering, thumbnails)
  await knex.schema.createTable('jobs', t => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'))
    t.string('type').notNullable() // e.g. render_pdf, render_png, thumbnail
    t.uuid('owner_id').nullable()
    t.uuid('invitation_id').nullable()
    t.jsonb('payload').defaultTo('{}') // job args
    t.string('status').notNullable().defaultTo('queued') // queued, running, failed, completed
    t.integer('attempts').defaultTo(0)
    t.jsonb('result').nullable() // e.g. { asset_id, url }
    t.timestamp('queued_at').notNullable().defaultTo(knex.fn.now())
    t.timestamp('started_at').nullable()
    t.timestamp('completed_at').nullable()

    t.foreign('owner_id').references('users.id').onDelete('SET NULL')
    t.foreign('invitation_id').references('invitations.id').onDelete('SET NULL')
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('jobs')
}
