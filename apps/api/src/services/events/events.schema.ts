// // For more information about this file see https://dove.feathersjs.com/guides/cli/service.schemas.html
import { resolve } from '@feathersjs/schema'
import { Type, getValidator, querySyntax } from '@feathersjs/typebox'
import type { Static } from '@feathersjs/typebox'

import type { HookContext } from '../../declarations'
import { dataValidator, queryValidator } from '../../validators'
import type { EventService } from './events.class'

/**
 * Event data model schema
 *
 * `events` — activity log / audit trail (optional)
 */
export const eventSchema = Type.Object(
  {
    id: Type.Optional(Type.String({ format: 'uuid' })),
    source: Type.Optional(Type.String()),
    type: Type.String(),
    actor_id: Type.Optional(Type.String({ format: 'uuid' })),
    subject_id: Type.Optional(Type.String({ format: 'uuid' })),
    payload: Type.Optional(Type.Any()),
    created_at: Type.Optional(Type.String({ format: 'date-time' }))
  },
  { $id: 'Event', additionalProperties: false }
)
export type Event = Static<typeof eventSchema>
export const eventValidator = getValidator(eventSchema, dataValidator)
export const eventResolver = resolve<Event, HookContext<EventService>>({})

export const eventExternalResolver = resolve<Event, HookContext<EventService>>({})

// Schema for creating new entries
export const eventDataSchema = Type.Pick(
  eventSchema,
  ['source', 'type', 'actor_id', 'subject_id', 'payload'],
  {
    $id: 'EventData'
  }
)
export type EventData = Static<typeof eventDataSchema>
export const eventDataValidator = getValidator(eventDataSchema, dataValidator)
export const eventDataResolver = resolve<Event, HookContext<EventService>>({})

// Schema for updating existing entries
export const eventPatchSchema = Type.Partial(eventSchema, {
  $id: 'EventPatch'
})
export type EventPatch = Static<typeof eventPatchSchema>
export const eventPatchValidator = getValidator(eventPatchSchema, dataValidator)
export const eventPatchResolver = resolve<Event, HookContext<EventService>>({})

// Schema for allowed query properties
export const eventQueryProperties = Type.Pick(eventSchema, [
  'id',
  'source',
  'type',
  'actor_id',
  'subject_id',
  'payload'
])
export const eventQuerySchema = Type.Intersect(
  [
    querySyntax(eventQueryProperties),
    // Add additional query properties here
    Type.Object({}, { additionalProperties: false })
  ],
  { additionalProperties: false }
)
export type EventQuery = Static<typeof eventQuerySchema>
export const eventQueryValidator = getValidator(eventQuerySchema, queryValidator)
export const eventQueryResolver = resolve<EventQuery, HookContext<EventService>>({})
