// // For more information about this file see https://dove.feathersjs.com/guides/cli/service.schemas.html
import { resolve } from '@feathersjs/schema'
import { Type, getValidator, querySyntax } from '@feathersjs/typebox'
import type { Static } from '@feathersjs/typebox'

import type { HookContext } from '../../declarations'
import { dataValidator, queryValidator } from '../../validators'
import type { PurchaseService } from './purchases.class'

/**
 * Purchase data model schema
 *
 * `purchases` / `orders` — single purchases of a template (marketplace)
 */
export const purchaseSchema = Type.Object(
  {
    id: Type.Optional(Type.String({ format: 'uuid' })),

    buyer_id: Type.String({ format: 'uuid' }),
    price_cents: Type.Integer(),

    currency: Type.Optional(Type.String()),
    tempalte_id: Type.Optional(Type.String({ format: 'uuid' })),
    license_id: Type.Optional(Type.String({ format: 'uuid' })),
    stripe_payment_intent_id: Type.Optional(Type.String()),
    stripe_charge_id: Type.Optional(Type.String()),
    status: Type.Optional(Type.String()),
    meta: Type.Optional(Type.Any()),
    created_at: Type.Optional(Type.String({ format: 'date-time' }))
  },
  { $id: 'Purchase', additionalProperties: false }
)
export type Purchase = Static<typeof purchaseSchema>
export const purchaseValidator = getValidator(purchaseSchema, dataValidator)
export const purchaseResolver = resolve<Purchase, HookContext<PurchaseService>>({})

export const purchaseExternalResolver = resolve<Purchase, HookContext<PurchaseService>>({})

// Schema for creating new entries
export const purchaseDataSchema = Type.Pick(purchaseSchema, ['buyer_id', 'price_cents'], {
  $id: 'PurchaseData'
})
export type PurchaseData = Static<typeof purchaseDataSchema>
export const purchaseDataValidator = getValidator(purchaseDataSchema, dataValidator)
export const purchaseDataResolver = resolve<Purchase, HookContext<PurchaseService>>({})

// Schema for updating existing entries
export const purchasePatchSchema = Type.Partial(purchaseSchema, {
  $id: 'PurchasePatch'
})
export type PurchasePatch = Static<typeof purchasePatchSchema>
export const purchasePatchValidator = getValidator(purchasePatchSchema, dataValidator)
export const purchasePatchResolver = resolve<Purchase, HookContext<PurchaseService>>({})

// Schema for allowed query properties
export const purchaseQueryProperties = Type.Pick(purchaseSchema, ['id', 'buyer_id', 'price_cents'])
export const purchaseQuerySchema = Type.Intersect(
  [
    querySyntax(purchaseQueryProperties),
    // Add additional query properties here
    Type.Object({}, { additionalProperties: false })
  ],
  { additionalProperties: false }
)
export type PurchaseQuery = Static<typeof purchaseQuerySchema>
export const purchaseQueryValidator = getValidator(purchaseQuerySchema, queryValidator)
export const purchaseQueryResolver = resolve<PurchaseQuery, HookContext<PurchaseService>>({})
