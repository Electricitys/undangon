// // For more information about this file see https://dove.feathersjs.com/guides/cli/service.schemas.html
import { resolve } from '@feathersjs/schema'
import { Type, getValidator, querySyntax } from '@feathersjs/typebox'
import type { Static } from '@feathersjs/typebox'

import type { HookContext } from '../../declarations'
import { dataValidator, queryValidator } from '../../validators'
import type { PlanService } from './plans.class'

// Main data model schema
export const planSchema = Type.Object(
  {
    id: Type.Optional(Type.String({ format: 'uuid' })),
    slug: Type.String(),
    name: Type.String(),
    price_cents: Type.Optional(Type.Integer()),
    currency: Type.Optional(Type.String()),
    features: Type.Optional(Type.Any()),
    is_public: Type.Optional(Type.Boolean()),

    stripe_price_id: Type.Optional(Type.String()),

    created_at: Type.Optional(Type.String({ format: 'date-time' })),
    updated_at: Type.Optional(Type.String({ format: 'date-time' }))
  },
  { $id: 'Plan', additionalProperties: false }
)
export type Plan = Static<typeof planSchema>
export const planValidator = getValidator(planSchema, dataValidator)
export const planResolver = resolve<Plan, HookContext<PlanService>>({})

export const planExternalResolver = resolve<Plan, HookContext<PlanService>>({})

// Schema for creating new entries
export const planDataSchema = Type.Pick(planSchema, ['name', 'slug'], {
  $id: 'PlanData'
})
export type PlanData = Static<typeof planDataSchema>
export const planDataValidator = getValidator(planDataSchema, dataValidator)
export const planDataResolver = resolve<Plan, HookContext<PlanService>>({})

// Schema for updating existing entries
export const planPatchSchema = Type.Partial(planSchema, {
  $id: 'PlanPatch'
})
export type PlanPatch = Static<typeof planPatchSchema>
export const planPatchValidator = getValidator(planPatchSchema, dataValidator)
export const planPatchResolver = resolve<Plan, HookContext<PlanService>>({})

// Schema for allowed query properties
export const planQueryProperties = Type.Pick(planSchema, ['id', 'name', 'slug'])
export const planQuerySchema = Type.Intersect(
  [
    querySyntax(planQueryProperties),
    // Add additional query properties here
    Type.Object({}, { additionalProperties: false })
  ],
  { additionalProperties: false }
)
export type PlanQuery = Static<typeof planQuerySchema>
export const planQueryValidator = getValidator(planQuerySchema, queryValidator)
export const planQueryResolver = resolve<PlanQuery, HookContext<PlanService>>({})
