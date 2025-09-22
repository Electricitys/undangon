import { Knex } from 'knex'
import { v4 as uuid } from 'uuid'
import { userIds } from './01_users_role_team'
import { templateIds } from './04_template_tags'
import { planIds } from './03_plan'

export const licenseIds = {
  license1: '714c5fcc-e9fa-4ed0-80bf-6f6241fd1f51',
  purchase1: '63ee713d-d0fd-4d63-b599-1a55d06f668b',
  transaction1: '8309baec-0a23-4649-b535-3418b2d97f42'
}

export async function seed(knex: Knex): Promise<void> {
  // Clean existing data (reverse FK order)
  await knex('subscriptions').del()
  await knex('transactions').del()
  await knex('purchases').del()
  await knex('licenses').del()

  // Licenses, purchases, transactions (bob buys carol's premium template)
  const { license1, purchase1, transaction1 } = licenseIds
  const { template2 } = templateIds
  const { bobId, carolId } = userIds
  const { pro: proPlanId } = planIds

  await knex('licenses').insert([
    {
      id: license1,
      template_id: template2,
      grantee_id: bobId,
      buyer_id: bobId,
      license_type: 'single_use',
      currency: 'USD',
      price_cents: 500,
      meta: JSON.stringify({ note: 'Test purchase' })
    }
  ])

  await knex('purchases').insert([
    {
      id: purchase1,
      buyer_id: bobId,
      template_id: template2,
      license_id: license1,
      price_cents: 500,
      currency: 'USD',
      stripe_payment_intent_id: 'pi_test_123',
      stripe_charge_id: 'ch_test_123',
      status: 'succeeded'
    }
  ])

  await knex('transactions').insert([
    {
      id: transaction1,
      purchase_id: purchase1,
      from_user_id: bobId,
      to_user_id: carolId,
      type: 'purchase',
      amount_cents: 400, // assume platform fee 100
      currency: 'USD',
      meta: JSON.stringify({ platform_fee_cents: 100 })
    }
  ])

  // Subscriptions (Carol is on Pro plan)
  await knex('subscriptions').insert([
    {
      id: uuid(),
      user_id: carolId,
      plan_id: proPlanId,
      stripe_subscription_id: 'sub_test_carol',
      status: 'active',
      current_period_start: new Date().toISOString(),
      current_period_end: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
      cancel_at_period_end: false
    }
  ])

  // Done
  console.log('Seed completed: inserted sample licenses, purchases, transactions and subscriptions.')
}
