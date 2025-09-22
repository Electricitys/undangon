// // For more information about this file see https://dove.feathersjs.com/guides/cli/service.schemas.html
import { resolve } from '@feathersjs/schema'
import { Type, getValidator, querySyntax } from '@feathersjs/typebox'
import type { Static } from '@feathersjs/typebox'

import type { HookContext } from '../../declarations'
import { dataValidator, queryValidator } from '../../validators'
import type { TeamService } from './teams.class'

/**
 * Team data model schema
 *
 * `teams` — multi-user teams/orgs (if you support team collaboration / billing)
 */
export const teamSchema = Type.Object(
  {
    id: Type.Optional(Type.String({ format: 'uuid' })),
    name: Type.String(),
    meta: Type.Optional(Type.Any()),

    owner_id: Type.String({ format: 'uuid' }),

    created_at: Type.Optional(Type.String({ format: 'date-time' })),
    updated_at: Type.Optional(Type.String({ format: 'date-time' }))
  },
  { $id: 'Team', additionalProperties: false }
)
export type Team = Static<typeof teamSchema>
export const teamValidator = getValidator(teamSchema, dataValidator)
export const teamResolver = resolve<Team, HookContext<TeamService>>({})

export const teamExternalResolver = resolve<Team, HookContext<TeamService>>({})

// Schema for creating new entries
export const teamDataSchema = Type.Pick(teamSchema, ['name', 'owner_id'], {
  $id: 'TeamData'
})
export type TeamData = Static<typeof teamDataSchema>
export const teamDataValidator = getValidator(teamDataSchema, dataValidator)
export const teamDataResolver = resolve<Team, HookContext<TeamService>>({})

// Schema for updating existing entries
export const teamPatchSchema = Type.Partial(teamSchema, {
  $id: 'TeamPatch'
})
export type TeamPatch = Static<typeof teamPatchSchema>
export const teamPatchValidator = getValidator(teamPatchSchema, dataValidator)
export const teamPatchResolver = resolve<Team, HookContext<TeamService>>({})

// Schema for allowed query properties
export const teamQueryProperties = Type.Pick(teamSchema, ['id', 'name', 'owner_id'])
export const teamQuerySchema = Type.Intersect(
  [
    querySyntax(teamQueryProperties),
    // Add additional query properties here
    Type.Object({}, { additionalProperties: false })
  ],
  { additionalProperties: false }
)
export type TeamQuery = Static<typeof teamQuerySchema>
export const teamQueryValidator = getValidator(teamQuerySchema, queryValidator)
export const teamQueryResolver = resolve<TeamQuery, HookContext<TeamService>>({})
