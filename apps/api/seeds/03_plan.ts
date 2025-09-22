import { Knex } from 'knex'

export const planIds = {
  free: '5f3e4cfb-0670-4cb5-96f5-f2dc66209d73',
  pro: '49b3ca0e-b052-42fa-87f2-a20c39344332'
}

export async function seed(knex: Knex): Promise<void> {
  // Clean existing data (reverse FK order)
  await knex('plans').del()

  // Plans
  const freePlanId = planIds.free
  const proPlanId = planIds.pro
  await knex('plans').insert([
    {
      id: freePlanId,
      slug: 'free',
      name: 'Free',
      stripe_price_id: null,
      price_cents: 0,
      currency: 'USD',
      features: JSON.stringify(['basic-templates'])
    },
    {
      id: proPlanId,
      slug: 'pro-monthly',
      name: 'Pro Monthly',
      stripe_price_id: 'price_12345',
      price_cents: 999,
      currency: 'USD',
      features: JSON.stringify(['premium-templates', 'export-pdf'])
    }
  ])

  // Done
  console.log('Seed completed: inserted sample plans.')
}
