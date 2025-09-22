// // For more information about this file see https://dove.feathersjs.com/guides/cli/service.schemas.html
import { resolve } from '@feathersjs/schema'
import { Type, getValidator, querySyntax } from '@feathersjs/typebox'
import type { Static } from '@feathersjs/typebox'

import type { HookContext } from '../../declarations'
import { dataValidator, queryValidator } from '../../validators'
import type { TransactionService } from './transactions.class'

// Main data model schema
export const transactionSchema = Type.Object(
  {
    id: Type.Optional(Type.String({ format: 'uuid' })),
    type: Type.String(),
    amount_cents: Type.Integer(),

    currency: Type.Optional(Type.String()),
    meta: Type.Optional(Type.Any()),
    purchase_id: Type.Optional(Type.String({ format: 'uuid' })),
    from_user_id: Type.Optional(Type.String({ format: 'uuid' })),
    to_user_id: Type.Optional(Type.String({ format: 'uuid' })),

    created_at: Type.Optional(Type.String({ format: 'date-time' }))
  },
  { $id: 'Transaction', additionalProperties: false }
)
export type Transaction = Static<typeof transactionSchema>
export const transactionValidator = getValidator(transactionSchema, dataValidator)
export const transactionResolver = resolve<Transaction, HookContext<TransactionService>>({})

export const transactionExternalResolver = resolve<Transaction, HookContext<TransactionService>>({})

// Schema for creating new entries
export const transactionDataSchema = Type.Pick(transactionSchema, ['type', 'amount_cents'], {
  $id: 'TransactionData'
})
export type TransactionData = Static<typeof transactionDataSchema>
export const transactionDataValidator = getValidator(transactionDataSchema, dataValidator)
export const transactionDataResolver = resolve<Transaction, HookContext<TransactionService>>({})

// Schema for updating existing entries
export const transactionPatchSchema = Type.Partial(transactionSchema, {
  $id: 'TransactionPatch'
})
export type TransactionPatch = Static<typeof transactionPatchSchema>
export const transactionPatchValidator = getValidator(transactionPatchSchema, dataValidator)
export const transactionPatchResolver = resolve<Transaction, HookContext<TransactionService>>({})

// Schema for allowed query properties
export const transactionQueryProperties = Type.Pick(transactionSchema, ['id', 'type', 'amount_cents'])
export const transactionQuerySchema = Type.Intersect(
  [
    querySyntax(transactionQueryProperties),
    // Add additional query properties here
    Type.Object({}, { additionalProperties: false })
  ],
  { additionalProperties: false }
)
export type TransactionQuery = Static<typeof transactionQuerySchema>
export const transactionQueryValidator = getValidator(transactionQuerySchema, queryValidator)
export const transactionQueryResolver = resolve<TransactionQuery, HookContext<TransactionService>>({})
