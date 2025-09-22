// // For more information about this file see https://dove.feathersjs.com/guides/cli/service.schemas.html
import { resolve } from '@feathersjs/schema'
import { Type, getValidator, querySyntax } from '@feathersjs/typebox'
import type { Static } from '@feathersjs/typebox'

import type { HookContext } from '../../declarations'
import { dataValidator, queryValidator } from '../../validators'
import type { AssetService } from './assets.class'

/**
 * Asset data model schema
 *
 * `assets` — images/fonts/media uploaded (S3 keys, metadata)
 */
export const assetSchema = Type.Object(
  {
    id: Type.Optional(Type.String({ format: 'uuid' })),
    url: Type.String(),
    storage_key: Type.String(),
    filename: Type.Optional(Type.String()),
    mime_type: Type.Optional(Type.String()),
    size: Type.Optional(Type.Integer()),
    meta: Type.Optional(Type.Any()),
    is_public: Type.Optional(Type.Any()),

    owner_id: Type.Optional(Type.String({ format: 'uuid' })),

    created_at: Type.Optional(Type.String({ format: 'date-time' }))
  },
  { $id: 'Asset', additionalProperties: false }
)
export type Asset = Static<typeof assetSchema>
export const assetValidator = getValidator(assetSchema, dataValidator)
export const assetResolver = resolve<Asset, HookContext<AssetService>>({})

export const assetExternalResolver = resolve<Asset, HookContext<AssetService>>({})

// Schema for creating new entries
export const assetDataSchema = Type.Pick(assetSchema, ['url', 'storage_key', 'filename', 'mime_type'], {
  $id: 'AssetData'
})
export type AssetData = Static<typeof assetDataSchema>
export const assetDataValidator = getValidator(assetDataSchema, dataValidator)
export const assetDataResolver = resolve<Asset, HookContext<AssetService>>({})

// Schema for updating existing entries
export const assetPatchSchema = Type.Partial(assetSchema, {
  $id: 'AssetPatch'
})
export type AssetPatch = Static<typeof assetPatchSchema>
export const assetPatchValidator = getValidator(assetPatchSchema, dataValidator)
export const assetPatchResolver = resolve<Asset, HookContext<AssetService>>({})

// Schema for allowed query properties
export const assetQueryProperties = Type.Pick(assetSchema, [
  'id',
  'url',
  'storage_key',
  'filename',
  'mime_type'
])
export const assetQuerySchema = Type.Intersect(
  [
    querySyntax(assetQueryProperties),
    // Add additional query properties here
    Type.Object({}, { additionalProperties: false })
  ],
  { additionalProperties: false }
)
export type AssetQuery = Static<typeof assetQuerySchema>
export const assetQueryValidator = getValidator(assetQuerySchema, queryValidator)
export const assetQueryResolver = resolve<AssetQuery, HookContext<AssetService>>({})
