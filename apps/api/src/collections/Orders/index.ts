import type { CollectionConfig } from 'payload'
import { randomBytes } from 'crypto'
import { authNormalize } from '@/utils/user-normalize'
import { canManageOrder, canReadOrder } from './access'
import { ORDER_STATUSES, ORDER_TYPES } from './statuses'
import { provisionOnPaid } from './provisioning'
import { notifyOnOrderCreated, notifyOnOrderSettled } from './notifications'
import { OrderRequestHandler } from './endpoints/order-request'
import { OrderCancelHandler } from './endpoints/order-cancel'

/** Human-quotable reference. Random suffix, because a sequence leaks volume. */
const generateOrderNumber = (): string => {
  const now = new Date()
  const stamp = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, '0'),
    String(now.getUTCDate()).padStart(2, '0'),
  ].join('')
  return `UDG-${stamp}-${randomBytes(3).toString('hex').toUpperCase()}`
}

/**
 * The money record — one row per thing a customer asked to buy.
 *
 * There is no payment gateway. An order is created `pending` by
 * `POST /orders/request`, the customer transfers out of band quoting
 * `orderNumber`, and an operator flips it to `paid` in `/admin/orders`. That
 * flip is the **only** thing in the system that grants a subscription or a
 * license (`provisioning.ts`), which is what keeps "who is entitled to what"
 * answerable from one place instead of scattered across admin buttons.
 *
 * Orders are kept for canceled and refunded requests too: with manual payment,
 * the audit trail *is* the reconciliation.
 */
export const Orders: CollectionConfig = {
  slug: 'orders',
  admin: {
    group: 'Billing',
    useAsTitle: 'orderNumber',
    defaultColumns: ['orderNumber', 'type', 'team', 'amountCents', 'status', 'createdAt'],
    description: 'Manual billing ledger. Marking an order paid provisions entitlements.',
  },
  access: {
    read: canReadOrder,
    create: canManageOrder,
    update: canManageOrder,
    delete: canManageOrder,
  },
  hooks: {
    beforeChange: [
      ({ data, req, operation, originalDoc }) => {
        if (operation === 'create' && !data.orderNumber) {
          data.orderNumber = generateOrderNumber()
        }

        // Stamp who settled it, and when — on the transition only, so editing a
        // paid order's note does not rewrite its payment date.
        if (data.status === 'paid' && originalDoc?.status !== 'paid') {
          if (!data.paidAt) data.paidAt = new Date().toISOString()
          const uid = authNormalize(req.user)?.user?.id
          if (uid && !data.recordedBy) data.recordedBy = uid
        }

        return data
      },
    ],
    // Provisioning first, then the alerts. Order matters: the customer is told
    // their access is active only after it actually is, and `notify` cannot throw,
    // so nothing here can cost a provisioning that already succeeded.
    afterChange: [provisionOnPaid, notifyOnOrderCreated, notifyOnOrderSettled],
  },
  fields: [
    {
      name: 'orderNumber',
      type: 'text',
      unique: true,
      index: true,
      admin: { readOnly: true, description: 'Quoted by the customer on their transfer.' },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'type',
          type: 'select',
          options: [...ORDER_TYPES],
          defaultValue: 'subscription',
          required: true,
          admin: { width: '50%' },
        },
        {
          name: 'status',
          type: 'select',
          options: [...ORDER_STATUSES],
          defaultValue: 'pending',
          required: true,
          index: true,
          admin: { width: '50%' },
        },
      ],
    },
    {
      // Deliberately **not** `required`. Payload emits `ON DELETE SET NULL` for every
      // relationship, so a required one makes the parent undeletable: the database
      // refuses to null a NOT NULL column and the delete fails with an opaque SQL
      // error. That is the wrong trade for a record of something that happened — a
      // ledger has to outlive what it points at, and the alternative is that a team
      // with one order can never be removed (which includes a user's personal team,
      // and therefore the user).
      name: 'team',
      type: 'relationship',
      relationTo: 'teams',
      index: true,
      admin: {
        description:
          'The buyer. On a `team_create` order this is the payer’s personal space — ' +
          'the team being bought does not exist until the order is paid.',
      },
    },
    { name: 'requestedBy', type: 'relationship', relationTo: 'users' },
    {
      /**
       * The name of the team a `team_create` order buys.
       *
       * Held here rather than on a placeholder `teams` row because an unpaid
       * order must not put a usable space in anyone's switcher — that is the
       * whole point of the gate. The row is created by `provisionTeam` on the
       * `→ paid` edge, and `teams.originOrder` points back at this order.
       */
      name: 'teamName',
      type: 'text',
      maxLength: 80,
      admin: {
        description: 'The team to create, on a `team_create` order. Empty on every other type.',
      },
    },
    {
      // Seat orders only. Kept off `amountCents` deliberately: the amount is what
      // was agreed and must never be recomputed, while the quantity is what gets
      // added to `subscriptions.seats` when the order is paid.
      name: 'quantity',
      type: 'number',
      min: 1,
      admin: {
        description: 'Seats bought, on a `seat_addon` order. Empty on every other type.',
      },
    },
    { name: 'plan', type: 'relationship', relationTo: 'plans', index: true },
    // The item bought, on a marketplace order. Exactly one is ever set, matching
    // the same pair on `licenses` — see `licensedItem` there for why these are
    // two nullable columns rather than one polymorphic relationship.
    { name: 'template', type: 'relationship', relationTo: 'templates', index: true },
    { name: 'block', type: 'relationship', relationTo: 'blocks', index: true },
    { name: 'blockPack', type: 'relationship', relationTo: 'block-packs', index: true },
    {
      name: 'sellerTeam',
      type: 'relationship',
      relationTo: 'teams',
      index: true,
      admin: { description: "The designer's team, on a marketplace purchase." },
    },
    {
      type: 'row',
      fields: [
        { name: 'amountCents', type: 'number', defaultValue: 0, min: 0, admin: { width: '33%' } },
        { name: 'currency', type: 'text', defaultValue: 'IDR', admin: { width: '33%' } },
        {
          name: 'paymentRef',
          type: 'text',
          admin: { width: '33%', description: 'Bank reference the operator matched.' },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'platformFeeCents',
          type: 'number',
          defaultValue: 0,
          min: 0,
          admin: { width: '50%', readOnly: true },
        },
        {
          name: 'sellerNetCents',
          type: 'number',
          defaultValue: 0,
          min: 0,
          admin: { width: '50%', readOnly: true },
        },
      ],
    },
    { name: 'paidAt', type: 'date', admin: { readOnly: true } },
    { name: 'recordedBy', type: 'relationship', relationTo: 'users', admin: { readOnly: true } },
    { name: 'note', type: 'textarea' },
  ],
  endpoints: [
    {
      // The only way a non-admin puts a row in this collection.
      path: '/request',
      method: 'post',
      handler: OrderRequestHandler,
    },
    {
      // ...and the only way a non-admin changes one: withdrawing their own
      // still-open request. See the handler for why it is this narrow.
      path: '/cancel/:id',
      method: 'patch',
      handler: OrderCancelHandler,
    },
  ],
}
