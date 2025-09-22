// // For more information about this file see https://dove.feathersjs.com/guides/cli/service.schemas.html
import { resolve } from '@feathersjs/schema'
import { Type, getValidator, querySyntax } from '@feathersjs/typebox'
import type { Static } from '@feathersjs/typebox'

import type { HookContext } from '../../declarations'
import { dataValidator, queryValidator } from '../../validators'
import type { SubscriptionService } from './subscriptions.class'

// Main data model schema
export const subscriptionSchema = Type.Object(
  {
    id: Type.Optional(Type.String({ format: 'uuid' })),
    user_id: Type.String({ format: 'uuid' }),

    plan_id: Type.Optional(Type.String({ format: 'uuid' })),
    stripe_subscription_id: Type.Optional(Type.String()),
    status: Type.Optional(Type.String()),
    cancel_at_period_end: Type.Optional(Type.Boolean()),
    meta: Type.Optional(Type.Any()),

    current_period_start: Type.Optional(Type.String({ format: 'date-time' })),
    current_period_end: Type.Optional(Type.String({ format: 'date-time' }))
  },
  { $id: 'Subscription', additionalProperties: false }
)
export type Subscription = Static<typeof subscriptionSchema>
export const subscriptionValidator = getValidator(subscriptionSchema, dataValidator)
export const subscriptionResolver = resolve<Subscription, HookContext<SubscriptionService>>({})

export const subscriptionExternalResolver = resolve<Subscription, HookContext<SubscriptionService>>({})

// Schema for creating new entries
export const subscriptionDataSchema = Type.Pick(subscriptionSchema, ['user_id'], {
  $id: 'SubscriptionData'
})
export type SubscriptionData = Static<typeof subscriptionDataSchema>
export const subscriptionDataValidator = getValidator(subscriptionDataSchema, dataValidator)
export const subscriptionDataResolver = resolve<Subscription, HookContext<SubscriptionService>>({})

// Schema for updating existing entries
export const subscriptionPatchSchema = Type.Partial(subscriptionSchema, {
  $id: 'SubscriptionPatch'
})
export type SubscriptionPatch = Static<typeof subscriptionPatchSchema>
export const subscriptionPatchValidator = getValidator(subscriptionPatchSchema, dataValidator)
export const subscriptionPatchResolver = resolve<Subscription, HookContext<SubscriptionService>>({})

// Schema for allowed query properties
export const subscriptionQueryProperties = Type.Pick(subscriptionSchema, ['id', 'user_id'])
export const subscriptionQuerySchema = Type.Intersect(
  [
    querySyntax(subscriptionQueryProperties),
    // Add additional query properties here
    Type.Object({}, { additionalProperties: false })
  ],
  { additionalProperties: false }
)
export type SubscriptionQuery = Static<typeof subscriptionQuerySchema>
export const subscriptionQueryValidator = getValidator(subscriptionQuerySchema, queryValidator)
export const subscriptionQueryResolver = resolve<SubscriptionQuery, HookContext<SubscriptionService>>({})
