// // For more information about this file see https://dove.feathersjs.com/guides/cli/service.schemas.html
import { resolve } from '@feathersjs/schema'
import { Type, getValidator, querySyntax } from '@feathersjs/typebox'
import type { Static } from '@feathersjs/typebox'

import type { HookContext } from '../../declarations'
import { dataValidator, queryValidator } from '../../validators'
import type { TemplateService } from './templates.class'

// Main data model schema
export const templateSchema = Type.Object(
  {
    id: Type.Number(),
    title: Type.String(),
    description: Type.Optional(Type.String()),
    visibility: Type.Optional(
      Type.Union([
        Type.Literal('private'),
        Type.Literal('public'),
        Type.Literal('unlisted'),
        Type.Literal('marketplace')
      ])
    ),
    is_premium: Type.Optional(Type.Boolean()),
    price_cents: Type.Optional(Type.Integer()),
    currency: Type.Optional(Type.String()),

    sold_count: Type.Optional(Type.Integer()),
    meta: Type.Optional(Type.Any()),
    editor_state: Type.Optional(Type.Any()),

    cover_asset_id: Type.Optional(Type.String({ format: 'uuid' })),
    thumbnail_asset_id: Type.Optional(Type.String({ format: 'uuid' })),
    published_version_id: Type.Optional(Type.String({ format: 'uuid' })),

    published_at: Type.Optional(Type.String({ format: 'date-time' })),
    created_at: Type.Optional(Type.String({ format: 'date-time' })),
    updated_at: Type.Optional(Type.String({ format: 'date-time' }))
  },
  { $id: 'Template', additionalProperties: false }
)
export type Template = Static<typeof templateSchema>
export const templateValidator = getValidator(templateSchema, dataValidator)
export const templateResolver = resolve<Template, HookContext<TemplateService>>({})

export const templateExternalResolver = resolve<Template, HookContext<TemplateService>>({})

// Schema for creating new entries
export const templateDataSchema = Type.Pick(templateSchema, ['title'], {
  $id: 'TemplateData'
})
export type TemplateData = Static<typeof templateDataSchema>
export const templateDataValidator = getValidator(templateDataSchema, dataValidator)
export const templateDataResolver = resolve<Template, HookContext<TemplateService>>({})

// Schema for updating existing entries
export const templatePatchSchema = Type.Partial(templateSchema, {
  $id: 'TemplatePatch'
})
export type TemplatePatch = Static<typeof templatePatchSchema>
export const templatePatchValidator = getValidator(templatePatchSchema, dataValidator)
export const templatePatchResolver = resolve<Template, HookContext<TemplateService>>({})

// Schema for allowed query properties
export const templateQueryProperties = Type.Pick(templateSchema, ['id', 'title'])
export const templateQuerySchema = Type.Intersect(
  [
    querySyntax(templateQueryProperties),
    // Add additional query properties here
    Type.Object({}, { additionalProperties: false })
  ],
  { additionalProperties: false }
)
export type TemplateQuery = Static<typeof templateQuerySchema>
export const templateQueryValidator = getValidator(templateQuerySchema, queryValidator)
export const templateQueryResolver = resolve<TemplateQuery, HookContext<TemplateService>>({})
