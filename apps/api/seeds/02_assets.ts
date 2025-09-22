import { Knex } from 'knex'
import { userIds } from './01_users_role_team'

export const assetIds = {
  coverAsset1: '459c8dc2-ca45-4497-a6b0-5a0646ef62f4',
  coverAsset2: '8e644591-c1d5-42b8-b7d1-bd75ac9902f5'
}

export async function seed(knex: Knex): Promise<void> {
  // Clean existing data (reverse FK order)
  await knex('assets').del()

  // Assets (sample)
  await knex('assets').insert([
    {
      id: assetIds.coverAsset1,
      owner_id: userIds.aliceId,
      storage_key: 'images/sample-rose.png',
      url: 'https://example-cdn.local/images/sample-rose.png',
      filename: 'sample-rose.png',
      mime_type: 'image/png',
      size: 10240,
      is_public: true
    },
    {
      id: assetIds.coverAsset2,
      owner_id: userIds.carolId,
      storage_key: 'images/sample-modern.png',
      url: 'https://example-cdn.local/images/sample-modern.png',
      filename: 'sample-modern.png',
      mime_type: 'image/png',
      size: 18432,
      is_public: true
    }
  ])

  // Done
  console.log('Seed completed: inserted sample assets.')
}
