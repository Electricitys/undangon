// For more information about this file see https://dove.feathersjs.com/guides/cli/knexfile.html
import type { Knex } from 'knex'

export async function up(knex: Knex): Promise<void> {
  // Licenses (template license records)
  await knex.schema.createTable('licenses', t => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'))
    t.uuid('template_id').notNullable()
    t.uuid('grantee_id').notNullable() // user who got the license
    t.uuid('buyer_id').nullable() // user who purchased (can be same as grantee)
    t.string('license_type').notNullable().defaultTo('single_use') // e.g. single_use, commercial, extended
    t.string('currency', 8).nullable()
    t.integer('price_cents').nullable()
    t.timestamp('issued_at').notNullable().defaultTo(knex.fn.now())
    t.timestamp('expires_at').nullable()
    t.jsonb('meta').defaultTo('{}')

    t.foreign('template_id').references('templates.id').onDelete('CASCADE')
    t.foreign('grantee_id').references('users.id').onDelete('CASCADE')
    t.foreign('buyer_id').references('users.id').onDelete('SET NULL')
  })

  // Purchases / Orders
  await knex.schema.createTable('purchases', t => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'))
    t.uuid('buyer_id').notNullable()
    t.uuid('template_id').nullable()
    t.uuid('license_id').nullable()
    t.integer('price_cents').notNullable()
    t.string('currency', 8).defaultTo('USD')
    t.string('stripe_payment_intent_id').nullable()
    t.string('stripe_charge_id').nullable()
    t.string('status').notNullable().defaultTo('pending') // pending, succeeded, failed, refunded
    t.jsonb('meta').defaultTo('{}')
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())

    t.foreign('buyer_id').references('users.id').onDelete('CASCADE')
    t.foreign('template_id').references('templates.id').onDelete('SET NULL')
    t.foreign('license_id').references('licenses.id').onDelete('SET NULL')
  })

  // Transactions (ledger for payouts / commissions)
  await knex.schema.createTable('transactions', t => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'))
    t.uuid('purchase_id').nullable()
    t.uuid('from_user_id').nullable() // buyer
    t.uuid('to_user_id').nullable() // recipient (creator / platform)
    t.string('type').notNullable() // e.g. purchase, payout, commission, refund
    t.integer('amount_cents').notNullable()
    t.string('currency', 8).defaultTo('USD')
    t.jsonb('meta').defaultTo('{}')
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now())

    t.foreign('purchase_id').references('purchases.id').onDelete('SET NULL')
    t.foreign('from_user_id').references('users.id').onDelete('SET NULL')
    t.foreign('to_user_id').references('users.id').onDelete('SET NULL')
  })

  // Subscriptions
  await knex.schema.createTable('subscriptions', t => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'))
    t.uuid('user_id').notNullable()
    t.uuid('plan_id').nullable()
    t.string('stripe_subscription_id').nullable()
    t.string('status').notNullable().defaultTo('active') // active, past_due, canceled, trialing, unpaid
    t.timestamp('current_period_start').nullable()
    t.timestamp('current_period_end').nullable()
    t.boolean('cancel_at_period_end').defaultTo(false)
    t.jsonb('meta').defaultTo('{}')

    t.foreign('user_id').references('users.id').onDelete('CASCADE')
    t.foreign('plan_id').references('plans.id').onDelete('SET NULL')
  })
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('subscriptions')
  await knex.schema.dropTableIfExists('transactions')
  await knex.schema.dropTableIfExists('purchases')
  await knex.schema.dropTableIfExists('licenses')
}
