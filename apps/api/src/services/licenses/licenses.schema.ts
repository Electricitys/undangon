// // For more information about this file see https://dove.feathersjs.com/guides/cli/service.schemas.html
import { resolve } from '@feathersjs/schema'
import { Type, getValidator, querySyntax } from '@feathersjs/typebox'
import type { Static } from '@feathersjs/typebox'

import type { HookContext } from '../../declarations'
import { dataValidator, queryValidator } from '../../validators'
import type { LicenseService } from './licenses.class'

// Main data model schema
export const licenseSchema = Type.Object(
  {
    id: Type.Optional(Type.String({ format: 'uuid' })),
    template_id: Type.String({ format: 'uuid' }),
    grantee_id: Type.String({ format: 'uuid' }),
    buyer_id: Type.Optional(Type.String({ format: 'uuid' })),
    meta: Type.Optional(Type.Any()),
    license_type: Type.Optional(Type.String()),
    currency: Type.Optional(Type.String()),
    price_cents: Type.Optional(Type.Integer()),
    issued_at: Type.Optional(Type.String({ format: 'date-time' })),
    expires_at: Type.Optional(Type.String({ format: 'date-time' }))
  },
  { $id: 'License', additionalProperties: false }
)
export type License = Static<typeof licenseSchema>
export const licenseValidator = getValidator(licenseSchema, dataValidator)
export const licenseResolver = resolve<License, HookContext<LicenseService>>({})

export const licenseExternalResolver = resolve<License, HookContext<LicenseService>>({})

// Schema for creating new entries
export const licenseDataSchema = Type.Pick(licenseSchema, ['template_id', 'grantee_id'], {
  $id: 'LicenseData'
})
export type LicenseData = Static<typeof licenseDataSchema>
export const licenseDataValidator = getValidator(licenseDataSchema, dataValidator)
export const licenseDataResolver = resolve<License, HookContext<LicenseService>>({})

// Schema for updating existing entries
export const licensePatchSchema = Type.Partial(licenseSchema, {
  $id: 'LicensePatch'
})
export type LicensePatch = Static<typeof licensePatchSchema>
export const licensePatchValidator = getValidator(licensePatchSchema, dataValidator)
export const licensePatchResolver = resolve<License, HookContext<LicenseService>>({})

// Schema for allowed query properties
export const licenseQueryProperties = Type.Pick(licenseSchema, ['id', 'template_id', 'grantee_id'])
export const licenseQuerySchema = Type.Intersect(
  [
    querySyntax(licenseQueryProperties),
    // Add additional query properties here
    Type.Object({}, { additionalProperties: false })
  ],
  { additionalProperties: false }
)
export type LicenseQuery = Static<typeof licenseQuerySchema>
export const licenseQueryValidator = getValidator(licenseQuerySchema, queryValidator)
export const licenseQueryResolver = resolve<LicenseQuery, HookContext<LicenseService>>({})
