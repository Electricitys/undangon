// // For more information about this file see https://dove.feathersjs.com/guides/cli/service.schemas.html
import { resolve } from '@feathersjs/schema'
import { Type, getValidator, querySyntax } from '@feathersjs/typebox'
import type { Static } from '@feathersjs/typebox'

import type { HookContext } from '../../declarations'
import { dataValidator, queryValidator } from '../../validators'
import type { WebhookService } from './webhooks.class'

// Main data model schema
export const webhookSchema = Type.Object(
  {
    id: Type.Optional(Type.String({ format: 'uuid' })),
    provider: Type.String(),
    event_type: Type.String(),
    payload: Type.Any(),
    processed: Type.Optional(Type.Boolean()),
    processing_error: Type.Optional(Type.String()),

    received_at: Type.Optional(Type.String({ format: 'date-time' })),
    processed_at: Type.Optional(Type.String({ format: 'date-time' }))
  },
  { $id: 'Webhook', additionalProperties: false }
)
export type Webhook = Static<typeof webhookSchema>
export const webhookValidator = getValidator(webhookSchema, dataValidator)
export const webhookResolver = resolve<Webhook, HookContext<WebhookService>>({})

export const webhookExternalResolver = resolve<Webhook, HookContext<WebhookService>>({})

// Schema for creating new entries
export const webhookDataSchema = Type.Pick(webhookSchema, ['provider', 'event_type', 'payload'], {
  $id: 'WebhookData'
})
export type WebhookData = Static<typeof webhookDataSchema>
export const webhookDataValidator = getValidator(webhookDataSchema, dataValidator)
export const webhookDataResolver = resolve<Webhook, HookContext<WebhookService>>({})

// Schema for updating existing entries
export const webhookPatchSchema = Type.Partial(webhookSchema, {
  $id: 'WebhookPatch'
})
export type WebhookPatch = Static<typeof webhookPatchSchema>
export const webhookPatchValidator = getValidator(webhookPatchSchema, dataValidator)
export const webhookPatchResolver = resolve<Webhook, HookContext<WebhookService>>({})

// Schema for allowed query properties
export const webhookQueryProperties = Type.Pick(webhookSchema, ['id', 'provider', 'event_type', 'payload'])
export const webhookQuerySchema = Type.Intersect(
  [
    querySyntax(webhookQueryProperties),
    // Add additional query properties here
    Type.Object({}, { additionalProperties: false })
  ],
  { additionalProperties: false }
)
export type WebhookQuery = Static<typeof webhookQuerySchema>
export const webhookQueryValidator = getValidator(webhookQuerySchema, queryValidator)
export const webhookQueryResolver = resolve<WebhookQuery, HookContext<WebhookService>>({})
