// // For more information about this file see https://dove.feathersjs.com/guides/cli/service.schemas.html
import { resolve } from '@feathersjs/schema'
import { Type, getValidator, querySyntax } from '@feathersjs/typebox'
import type { Static } from '@feathersjs/typebox'

import type { HookContext } from '../../declarations'
import { dataValidator, queryValidator } from '../../validators'
import type { JobService } from './jobs.class'

// Main data model schema
export const jobSchema = Type.Object(
  {
    id: Type.Optional(Type.String({ format: 'uuid' })),
    type: Type.String(),
    owner_id: Type.Optional(Type.String({ format: 'uuid' })),
    invitation_id: Type.Optional(Type.String({ format: 'uuid' })),
    payload: Type.Optional(Type.Any()),
    status: Type.Optional(Type.String()),
    attempts: Type.Optional(Type.Integer()),
    result: Type.Optional(Type.Any()),
    queued_at: Type.Optional(Type.String({ format: 'date-time' })),
    started_at: Type.Optional(Type.String({ format: 'date-time' })),
    completed_at: Type.Optional(Type.String({ format: 'date-time' }))
  },
  { $id: 'Job', additionalProperties: false }
)
export type Job = Static<typeof jobSchema>
export const jobValidator = getValidator(jobSchema, dataValidator)
export const jobResolver = resolve<Job, HookContext<JobService>>({})

export const jobExternalResolver = resolve<Job, HookContext<JobService>>({})

// Schema for creating new entries
export const jobDataSchema = Type.Pick(jobSchema, ['type'], {
  $id: 'JobData'
})
export type JobData = Static<typeof jobDataSchema>
export const jobDataValidator = getValidator(jobDataSchema, dataValidator)
export const jobDataResolver = resolve<Job, HookContext<JobService>>({})

// Schema for updating existing entries
export const jobPatchSchema = Type.Partial(jobSchema, {
  $id: 'JobPatch'
})
export type JobPatch = Static<typeof jobPatchSchema>
export const jobPatchValidator = getValidator(jobPatchSchema, dataValidator)
export const jobPatchResolver = resolve<Job, HookContext<JobService>>({})

// Schema for allowed query properties
export const jobQueryProperties = Type.Pick(jobSchema, ['id', 'type'])
export const jobQuerySchema = Type.Intersect(
  [
    querySyntax(jobQueryProperties),
    // Add additional query properties here
    Type.Object({}, { additionalProperties: false })
  ],
  { additionalProperties: false }
)
export type JobQuery = Static<typeof jobQuerySchema>
export const jobQueryValidator = getValidator(jobQuerySchema, queryValidator)
export const jobQueryResolver = resolve<JobQuery, HookContext<JobService>>({})
