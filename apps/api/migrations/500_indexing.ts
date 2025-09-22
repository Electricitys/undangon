// For more information about this file see https://dove.feathersjs.com/guides/cli/knexfile.html
import type { Knex } from 'knex'

export async function up(knex: Knex): Promise<void> {
  // return
  // // Useful indexes for performance (modify later by query patterns)
  // await knex.schema.raw('CREATE INDEX IF NOT EXISTS idx_templates_owner ON templates(owner_id);')
  // await knex.schema.raw('CREATE INDEX IF NOT EXISTS idx_templates_visibility ON templates(visibility);')
  // await knex.schema.raw('CREATE INDEX IF NOT EXISTS idx_templates_is_premium ON templates(is_premium);')
  // await knex.schema.raw('CREATE INDEX IF NOT EXISTS idx_invitations_owner ON invitations(owner_id);')
  // await knex.schema.raw('CREATE INDEX IF NOT EXISTS idx_assets_owner ON assets(owner_id);')
  // // GIN index on templates.editor_state if you want jsonb search (optional)
  // await knex.schema.raw(
  //   'CREATE INDEX IF NOT EXISTS idx_templates_editor_state_gin ON templates USING gin (editor_state jsonb_path_ops);'
  // )
  // await knex.schema.raw('CREATE INDEX IF NOT EXISTS idx_assets_storage_key ON assets(storage_key);')
}

export async function down(knex: Knex): Promise<void> {
  // return
  // await knex.schema.dropIndex([], 'idx_assets_storage_key').catch(() => {})
  // await knex.schema.dropIndex([], 'idx_templates_editor_state_gin').catch(() => {})
  // await knex.schema.raw('DROP INDEX IF EXISTS idx_templates_owner;').catch(() => {})
  // await knex.schema.raw('DROP INDEX IF EXISTS idx_templates_visibility;').catch(() => {})
  // await knex.schema.raw('DROP INDEX IF EXISTS idx_templates_is_premium;').catch(() => {})
  // await knex.schema.raw('DROP INDEX IF EXISTS idx_invitations_owner;').catch(() => {})
}
