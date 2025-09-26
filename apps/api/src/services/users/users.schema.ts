// // For more information about this file see https://dove.feathersjs.com/guides/cli/service.schemas.html
import { resolve } from '@feathersjs/schema'
import { Type, getValidator, querySyntax } from '@feathersjs/typebox'
import type { Static } from '@feathersjs/typebox'
import { passwordHash } from '@feathersjs/authentication-local'

import type { HookContext } from '../../declarations'
import { dataValidator, queryValidator } from '../../validators'
import type { UserService } from './users.class'
import { roleSchema } from '../roles/roles.schema'
import { includeSchema } from '../../hooks/populate-many-to-many-relation'

/**
 * User data model schema
 *
 * `users` — accounts, identity, roles, profile, stripe customer id
 */
export const userSchema = Type.Object(
  {
    id: Type.Optional(Type.String({ format: 'uuid' })),
    username: Type.String(),
    email: Type.String(),
    password: Type.Optional(Type.String()),
    name: Type.Optional(Type.String()),
    meta: Type.Optional(Type.Any()),

    avatar_asset_id: Type.Optional(Type.String({ format: 'uuid' })),
    stripe_customer_id: Type.Optional(Type.String()),

    auth0_id: Type.Optional(Type.String()),

    roles: Type.Optional(Type.Array(Type.Ref(roleSchema))),

    is_deleted: Type.Optional(Type.Boolean()),
    deleted_at: Type.Optional(Type.String({ format: 'date-time' })),

    email_verified_at: Type.Optional(Type.String({ format: 'date-time' })),
    created_at: Type.Optional(Type.String({ format: 'date-time' })),
    updated_at: Type.Optional(Type.String({ format: 'date-time' }))
  },
  { $id: 'User', additionalProperties: false }
)

export type User = Static<typeof userSchema>
export const userValidator = getValidator(userSchema, dataValidator)
export const userResolver = resolve<User, HookContext<UserService>>({})

export const userExternalResolver = resolve<User, HookContext<UserService>>({
  // The password should never be visible externally
  password: async () => undefined
})

// Create Method
// Schema for creating new entries
export const userDataSchema = Type.Pick(userSchema, ['email', 'username', 'password', 'auth0_id', 'roles'], {
  $id: 'UserData'
})
export type UserData = Static<typeof userDataSchema>
export const userDataValidator = getValidator(userDataSchema, dataValidator)
export const userDataResolver = resolve<User, HookContext<UserService>>({
  password: passwordHash({ strategy: 'local' })
})

// Patch Method
// Schema for updating existing entries
export const userPatchSchema = Type.Partial(userSchema, {
  $id: 'UserPatch'
})
export type UserPatch = Static<typeof userPatchSchema>
export const userPatchValidator = getValidator(userPatchSchema, dataValidator)
export const userPatchResolver = resolve<User, HookContext<UserService>>({
  password: passwordHash({ strategy: 'local' })
})

// Remove Method
export const userRemoveResolver = resolve<User, HookContext<UserService>>({
  password: passwordHash({ strategy: 'local' })
})

// All Method
// Schema for allowed query properties
export const userQueryProperties = Type.Pick(userSchema, ['id', 'email', 'username', 'auth0_id'])
export const userQuerySchema = Type.Intersect(
  [
    querySyntax(userQueryProperties),
    // Add additional query properties here
    Type.Object(
      {
        $include: Type.Optional(Type.Array(includeSchema))
      },
      { additionalProperties: false }
    )
  ],
  { additionalProperties: false }
)
export type UserQuery = Static<typeof userQuerySchema>
export const userQueryValidator = getValidator(userQuerySchema, queryValidator)
export const userQueryResolver = resolve<UserQuery, HookContext<UserService>>({
  // If there is a user (e.g. with authentication), they are only allowed to see their own data
  id: async (value, user, context) => {
    console.log(context.params.user)
    if (context.params.user) {
      return context.params.user.id
    }

    return value
  }
})
