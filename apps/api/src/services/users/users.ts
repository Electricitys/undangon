// For more information about this file see https://dove.feathersjs.com/guides/cli/service.html
import { authenticate } from '@feathersjs/authentication'

import { hooks as schemaHooks } from '@feathersjs/schema'

import {
  userDataValidator,
  userPatchValidator,
  userQueryValidator,
  userResolver,
  userExternalResolver,
  userDataResolver,
  userPatchResolver,
  userQueryResolver
} from './users.schema'

import type { Application } from '../../declarations'
import { UserService, getOptions } from './users.class'
import { userPath, userMethods } from './users.shared'
import { debug, softDelete } from 'feathers-hooks-common'
import { manyToManyHookFactory, RelationConfig } from '../../hooks/many-to-many'
import { populateManyToManyRelations } from '../../hooks/populate-many-to-many-relation'

export * from './users.class'
export * from './users.schema'

const doSoftDelete = softDelete({
  deletedQuery: async context => {
    return {
      is_deleted: null,
      deleted_at: null
    }
  },
  removeData: async context => {
    return {
      is_deleted: true,
      deleted_at: new Date()
    }
  }
})

const userRelations: RelationConfig[] = [
  {
    as: 'roles',
    joinTable: 'user_roles',
    sourceKey: 'user_id',
    targetKey: 'role_id',
    targetTable: 'roles',
    targetLookupField: 'name',
    allowLookupByName: true
  }
]

const handleManyToMany = manyToManyHookFactory({
  relations: userRelations,
  knexGetter: ctx => ctx.app.get('postgresqlClient'),
  cleanupOnRemove: true,
  throwOnMissingTarget: true
})

const populateManyToMany = populateManyToManyRelations(userRelations)

// A configure function that registers the service and its hooks via `app.configure`
export const user = (app: Application) => {
  // Register our service on the Feathers application
  app.use(userPath, new UserService(getOptions(app)), {
    // A list of all methods this service exposes externally
    methods: userMethods,
    // You can add additional custom events to be sent to clients here
    events: []
  })
  // Initialize hooks
  app.service(userPath).hooks({
    around: {
      all: [schemaHooks.resolveExternal(userExternalResolver), schemaHooks.resolveResult(userResolver)],
      find: [authenticate('jwt')],
      get: [authenticate('jwt')],
      create: [],
      update: [authenticate('jwt')],
      patch: [authenticate('jwt')],
      remove: [authenticate('jwt')]
    },
    before: {
      all: [
        schemaHooks.validateQuery(userQueryValidator),
        schemaHooks.resolveQuery(userQueryResolver),
        doSoftDelete,
        handleManyToMany.before
      ],
      find: [],
      get: [],
      create: [schemaHooks.validateData(userDataValidator), schemaHooks.resolveData(userDataResolver)],
      patch: [schemaHooks.validateData(userPatchValidator), schemaHooks.resolveData(userPatchResolver)],
      remove: []
    },
    after: {
      all: [],
      create: [handleManyToMany.after, populateManyToMany],
      patch: [handleManyToMany.after, populateManyToMany],
      update: [handleManyToMany.after, populateManyToMany],
      find: [populateManyToMany],
      get: [populateManyToMany]
    },
    error: {
      all: []
    }
  })
}

// Add this service to the service type index
declare module '../../declarations' {
  interface ServiceTypes {
    [userPath]: UserService
  }
}
