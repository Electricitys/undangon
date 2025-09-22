// // For more information about this file see https://dove.feathersjs.com/guides/cli/service.schemas.html
import { resolve } from '@feathersjs/schema'
import { Type, getValidator, querySyntax } from '@feathersjs/typebox'
import type { Static } from '@feathersjs/typebox'

import type { HookContext } from '../../declarations'
import { dataValidator, queryValidator } from '../../validators'
import type { InvitationService } from './invitations.class'

/**
 * Invitation data model schema
 *
 * `invitations` — actual invitations created by users (based on templates)
 */
export const invitationSchema = Type.Object(
  {
    id: Type.Optional(Type.String({ format: 'uuid' })),
    title: Type.String(),
    slug: Type.String(),
    editor_state: Type.Optional(Type.Any()),
    meta: Type.Optional(Type.Any()),
    is_public: Type.Optional(Type.Boolean()),

    asset_ids: Type.Optional(Type.Array(Type.String({ format: 'uuid' }))),
    owner_id: Type.String({ format: 'uuid' }),
    template_id: Type.Optional(Type.String({ format: 'uuid' })),

    created_at: Type.Optional(Type.String({ format: 'date-time' })),
    updated_at: Type.Optional(Type.String({ format: 'date-time' }))
  },
  { $id: 'Invitation', additionalProperties: false }
)
export type Invitation = Static<typeof invitationSchema>
export const invitationValidator = getValidator(invitationSchema, dataValidator)
export const invitationResolver = resolve<Invitation, HookContext<InvitationService>>({})

export const invitationExternalResolver = resolve<Invitation, HookContext<InvitationService>>({})

// Schema for creating new entries
export const invitationDataSchema = Type.Pick(
  invitationSchema,
  ['title', 'slug', 'owner_id', 'editor_state'],
  {
    $id: 'InvitationData'
  }
)
export type InvitationData = Static<typeof invitationDataSchema>
export const invitationDataValidator = getValidator(invitationDataSchema, dataValidator)
export const invitationDataResolver = resolve<Invitation, HookContext<InvitationService>>({})

// Schema for updating existing entries
export const invitationPatchSchema = Type.Partial(invitationSchema, {
  $id: 'InvitationPatch'
})
export type InvitationPatch = Static<typeof invitationPatchSchema>
export const invitationPatchValidator = getValidator(invitationPatchSchema, dataValidator)
export const invitationPatchResolver = resolve<Invitation, HookContext<InvitationService>>({})

// Schema for allowed query properties
export const invitationQueryProperties = Type.Pick(invitationSchema, [
  'id',
  'title',
  'slug',
  'owner_id',
  'editor_state'
])
export const invitationQuerySchema = Type.Intersect(
  [
    querySyntax(invitationQueryProperties),
    // Add additional query properties here
    Type.Object({}, { additionalProperties: false })
  ],
  { additionalProperties: false }
)
export type InvitationQuery = Static<typeof invitationQuerySchema>
export const invitationQueryValidator = getValidator(invitationQuerySchema, queryValidator)
export const invitationQueryResolver = resolve<InvitationQuery, HookContext<InvitationService>>({})
