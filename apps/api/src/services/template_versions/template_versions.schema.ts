// // For more information about this file see https://dove.feathersjs.com/guides/cli/service.schemas.html
import { resolve } from '@feathersjs/schema'
import { Type, getValidator, querySyntax } from '@feathersjs/typebox'
import type { Static } from '@feathersjs/typebox'

import type { HookContext } from '../../declarations'
import { dataValidator, queryValidator } from '../../validators'
import type { TemplateVersionService } from './template_versions.class'

// Main data model schema
export const templateVersionSchema = Type.Object(
  {
    id: Type.Number(),
    version_number: Type.Optional(Type.Integer()),
    changelog: Type.Optional(Type.String()),
    editor_state: Type.Any(),
    is_published: Type.Optional(Type.Boolean()),

    created_by: Type.String({ format: 'uuid' }),
    template_id: Type.String({ format: 'uuid' }),

    created_at: Type.Optional(Type.String({ format: 'date-time' }))
  },
  { $id: 'TemplateVersion', additionalProperties: false }
)
export type TemplateVersion = Static<typeof templateVersionSchema>
export const templateVersionValidator = getValidator(templateVersionSchema, dataValidator)
export const templateVersionResolver = resolve<TemplateVersion, HookContext<TemplateVersionService>>({})

export const templateVersionExternalResolver = resolve<TemplateVersion, HookContext<TemplateVersionService>>(
  {}
)

// Schema for creating new entries
export const templateVersionDataSchema = Type.Pick(
  templateVersionSchema,
  ['version_number', 'editor_state'],
  {
    $id: 'TemplateVersionData'
  }
)
export type TemplateVersionData = Static<typeof templateVersionDataSchema>
export const templateVersionDataValidator = getValidator(templateVersionDataSchema, dataValidator)
export const templateVersionDataResolver = resolve<TemplateVersion, HookContext<TemplateVersionService>>({})

// Schema for updating existing entries
export const templateVersionPatchSchema = Type.Partial(templateVersionSchema, {
  $id: 'TemplateVersionPatch'
})
export type TemplateVersionPatch = Static<typeof templateVersionPatchSchema>
export const templateVersionPatchValidator = getValidator(templateVersionPatchSchema, dataValidator)
export const templateVersionPatchResolver = resolve<TemplateVersion, HookContext<TemplateVersionService>>({})

// Schema for allowed query properties
export const templateVersionQueryProperties = Type.Pick(templateVersionSchema, [
  'id',
  'version_number',
  'editor_state'
])
export const templateVersionQuerySchema = Type.Intersect(
  [
    querySyntax(templateVersionQueryProperties),
    // Add additional query properties here
    Type.Object({}, { additionalProperties: false })
  ],
  { additionalProperties: false }
)
export type TemplateVersionQuery = Static<typeof templateVersionQuerySchema>
export const templateVersionQueryValidator = getValidator(templateVersionQuerySchema, queryValidator)
export const templateVersionQueryResolver = resolve<
  TemplateVersionQuery,
  HookContext<TemplateVersionService>
>({})
