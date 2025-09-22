import { Knex } from 'knex'
import { v4 as uuid } from 'uuid'
import { teamIds, userIds } from './01_users_role_team'
import { assetIds } from './02_assets'

export const templateIds = {
  template1: '9834fa09-ced1-4347-9ee8-3edce3a49cf8',
  template2: '817672e5-5e54-47a2-8388-aaae971e3446'
}

export async function seed(knex: Knex): Promise<void> {
  // Clean existing data (reverse FK order)
  await knex('template_tags').del()
  await knex('template_versions').del()
  await knex('templates').del()
  await knex('tags').del()

  // Tags
  await knex('tags').insert([
    { id: 1, name: 'wedding', slug: 'wedding' },
    { id: 2, name: 'birthday', slug: 'birthday' },
    { id: 3, name: 'corporate', slug: 'corporate' }
  ])

  // Templates
  const { aliceId, carolId } = userIds
  const { coverAsset1, coverAsset2 } = assetIds

  const { template1, template2 } = templateIds

  await knex('templates').insert([
    {
      id: template1,
      owner_id: aliceId,
      team_id: null,
      title: 'Rustic Rose Wedding',
      description: 'A soft, floral wedding template for rustic-style weddings.',
      visibility: 'public',
      is_premium: false,
      price_cents: null,
      currency: 'USD',
      cover_asset_id: coverAsset1,
      thumbnail_asset_id: coverAsset1,
      meta: JSON.stringify({ theme: 'rose', colors: ['#f7e6e6', '#d9b8b8'] }),
      editor_state: JSON.stringify({ blocks: [{ type: 'header', text: 'You are invited' }] }),
      published_at: new Date().toISOString()
    },
    {
      id: template2,
      owner_id: carolId,
      team_id: teamIds.teamId,
      title: 'Modern Minimal Invitation',
      description: 'Clean minimal design, premium template.',
      visibility: 'marketplace',
      is_premium: true,
      price_cents: 500,
      currency: 'USD',
      cover_asset_id: coverAsset2,
      thumbnail_asset_id: coverAsset2,
      meta: JSON.stringify({ theme: 'minimal', colors: ['#111', 'white'] }),
      editor_state: JSON.stringify({ blocks: [{ type: 'header', text: 'Join us' }] }),
      published_at: new Date().toISOString()
    }
  ])

  // Template versions
  await knex('template_versions').insert([
    {
      id: uuid(),
      template_id: template1,
      owner_id: aliceId,
      version_number: 1,
      changelog: 'Initial publish',
      editor_state: JSON.stringify({ blocks: [{ type: 'header', text: 'You are invited' }] }),
      is_published: true
    },
    {
      id: uuid(),
      template_id: template2,
      owner_id: carolId,
      version_number: 1,
      changelog: 'Initial premium publish',
      editor_state: JSON.stringify({ blocks: [{ type: 'header', text: 'Join us' }] }),
      is_published: true
    }
  ])

  // template_tags associations
  await knex('template_tags').insert([
    { template_id: template1, tag_id: 1 }, // wedding
    { template_id: template2, tag_id: 3 } // corporate
  ])

  // Done
  console.log('Seed completed: inserted sample templates and tags.')
}
