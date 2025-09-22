// For more information about this file see https://dove.feathersjs.com/guides/cli/knexfile.html
import type { Knex } from 'knex'

export async function up(knex: Knex): Promise<void> {
  // Templates
  await knex.schema.createTable('templates', t => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'))
    t.uuid('owner_id').notNullable()
    t.uuid('team_id').nullable()
    t.string('title').notNullable()
    t.text('description').nullable()
    t.enum('visibility', ['private', 'public', 'unlisted', 'marketplace']).notNullable().defaultTo('private')
    t.boolean('is_premium').notNullable().defaultTo(false)
    t.integer('price_cents').nullable()
    t.string('currency', 8).defaultTo('USD')
    t.uuid('cover_asset_id').nullable()
    t.uuid('thumbnail_asset_id').nullable()
    t.uuid('published_version_id').nullable()
    t.integer('sold_count').notNullable().defaultTo(0)
    t.jsonb('meta').defaultTo('{}') // arbitrary metadata, e.g. theme, colors
    t.jsonb('editor_state').nullable() // editor JSON (component tree)
    t.timestamp('published_at').nullable()
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
    t.timestamp('updated_at').notNullable().defaultTo(knex.fn.now())

    t.foreign('owner_id').references('users.id').onDelete('CASCADE')
    t.foreign('team_id').references('teams.id').onDelete('SET NULL')
    t.foreign('cover_asset_id').references('assets.id').onDelete('SET NULL')
    t.foreign('thumbnail_asset_id').references('assets.id').onDelete('SET NULL')
    // published_version_id will reference template_versions (create later)
  })

  // Template versions
  await knex.schema.createTable('template_versions', t => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'))
    t.uuid('template_id').notNullable()
    t.uuid('owner_id').nullable()
    t.integer('version_number').notNullable().defaultTo(1)
    t.text('changelog').nullable()
    t.jsonb('editor_state').notNullable()
    t.boolean('is_published').defaultTo(false)
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())

    t.foreign('template_id').references('templates.id').onDelete('CASCADE')
    t.foreign('owner_id').references('users.id').onDelete('SET NULL')
  })

  // Now that template_versions exists, add FK from templates.published_version_id
  await knex.schema.alterTable('templates', t => {
    t.foreign('published_version_id').references('template_versions.id').onDelete('SET NULL')
  })

  // Tags
  await knex.schema.createTable('tags', t => {
    t.increments('id').primary()
    t.string('name').notNullable().unique()
    t.string('slug').notNullable().unique()
    t.integer('usage_count').notNullable().defaultTo(0)
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
  })

  // template_tags (many-to-many)
  await knex.schema.createTable('template_tags', t => {
    t.uuid('template_id').notNullable()
    t.integer('tag_id').notNullable()
    t.primary(['template_id', 'tag_id'])
    t.foreign('template_id').references('templates.id').onDelete('CASCADE')
    t.foreign('tag_id').references('tags.id').onDelete('CASCADE')
  })

  // Invitations (instances created by users from templates)
  await knex.schema.createTable('invitations', t => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'))
    t.uuid('owner_id').notNullable()
    t.uuid('template_id').nullable()
    t.string('title').notNullable()
    t.string('slug').notNullable().unique()
    t.jsonb('data').defaultTo('{}') // merged template + custom fields
    t.jsonb('meta').defaultTo('{}') // e.g. theme, color choices
    t.specificType('assets', 'uuid[]').defaultTo('{}') // array of asset ids
    t.boolean('is_public').defaultTo(true)
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())
    t.timestamp('updated_at').notNullable().defaultTo(knex.fn.now())

    t.foreign('owner_id').references('users.id').onDelete('CASCADE')
    t.foreign('template_id').references('templates.id').onDelete('SET NULL')
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('invitations')
  await knex.schema.dropTableIfExists('template_tags')
  await knex.schema.dropTableIfExists('tags')

  // Remove the FK from templates to template_versions before dropping
  await knex.schema.alterTable('templates', t => {
    t.dropForeign(['published_version_id'])
  })

  await knex.schema.dropTableIfExists('template_versions')
  await knex.schema.dropTableIfExists('templates')
}
