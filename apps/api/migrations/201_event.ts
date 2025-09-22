// For more information about this file see https://dove.feathersjs.com/guides/cli/knexfile.html
import type { Knex } from 'knex'

export async function up(knex: Knex): Promise<void> {
  // Events (activity logs)
  await knex.schema.createTable('events', t => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'))
    t.string('source').nullable() // e.g. web, worker
    t.string('type').notNullable() // e.g. template.published, invitation.created
    t.uuid('actor_id').nullable()
    t.uuid('subject_id').nullable() // e.g. template id or invitation id
    t.jsonb('payload').defaultTo('{}')
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())

    t.foreign('actor_id').references('users.id').onDelete('SET NULL')
  })
  // GIN index on templates.editor_state if you want jsonb search (optional)
  await knex.schema.raw(
    'CREATE INDEX IF NOT EXISTS idx_templates_editor_state_gin ON templates USING gin (editor_state jsonb_path_ops);'
  )
  await knex.schema.raw('CREATE INDEX IF NOT EXISTS idx_assets_storage_key ON assets(storage_key);')
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('events')
}
