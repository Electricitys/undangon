import { Knex } from 'knex'
import { v4 as uuid } from 'uuid'
import { userIds } from './01_users_role_team'
import { inviteIds } from './05_invitations'

export async function seed(knex: Knex): Promise<void> {
  // Clean existing data (reverse FK order)
  await knex('events').del()
  await knex('webhooks').del()
  await knex('jobs').del()

  // Jobs (render job example)
  const { bobId, devId } = userIds
  const { invite1 } = inviteIds

  await knex('jobs').insert([
    {
      id: uuid(),
      type: 'render_pdf',
      owner_id: bobId,
      invitation_id: invite1,
      payload: JSON.stringify({ format: 'pdf', quality: 'high' }),
      status: 'queued',
      attempts: 0
    }
  ])

  // Webhooks sample (unprocessed stripe event)
  await knex('webhooks').insert([
    {
      id: uuid(),
      provider: 'stripe',
      event_type: 'invoice.payment_succeeded',
      payload: JSON.stringify({ example: 'payload' }),
      processed: false
    }
  ])

  // Events/activity log
  await knex('events').insert([
    {
      id: uuid(),
      source: 'seed',
      type: 'seed.initial',
      actor_id: devId,
      subject_id: null,
      payload: JSON.stringify({ seeded: true })
    }
  ])
}
