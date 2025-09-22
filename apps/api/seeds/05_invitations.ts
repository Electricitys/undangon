import { Knex } from 'knex'
import { userIds } from './01_users_role_team'
import { assetIds } from './02_assets'
import { templateIds } from './04_template_tags'

export const inviteIds = {
  invite1: '714c5fcc-e9fa-4ed0-80bf-6f6241fd1f51',
  invite2: '63ee713d-d0fd-4d63-b599-1a55d06f668b'
}

export async function seed(knex: Knex): Promise<void> {
  // Clean existing data (reverse FK order)
  await knex('invitations').del()

  // Invitations created by users
  const { bobId, carolId } = userIds
  const { invite1, invite2 } = inviteIds
  const { template1, template2 } = templateIds
  const { coverAsset1, coverAsset2 } = assetIds

  await knex('invitations').insert([
    {
      id: invite1,
      owner_id: bobId,
      template_id: template1,
      title: 'Bob & Ana Wedding',
      slug: 'bob-ana-wedding',
      data: JSON.stringify({ names: ['Bob', 'Ana'], date: '2026-02-20' }),
      meta: JSON.stringify({ font: 'Playfair' }),
      assets: [coverAsset1],
      is_public: true
    },
    {
      id: invite2,
      owner_id: carolId,
      template_id: template2,
      title: 'Company Meetup',
      slug: 'acme-meetup-2026',
      data: JSON.stringify({ company: 'Acme Inc', date: '2026-05-12' }),
      meta: JSON.stringify({ font: 'Inter' }),
      assets: [coverAsset2],
      is_public: true
    }
  ])

  // Done
  console.log('Seed completed: inserted sample invitations.')
}
