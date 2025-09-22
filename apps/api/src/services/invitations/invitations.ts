// For more information about this file see https://dove.feathersjs.com/guides/cli/service.html
import { authenticate } from '@feathersjs/authentication'

import { hooks as schemaHooks } from '@feathersjs/schema'

import {
  invitationDataValidator,
  invitationPatchValidator,
  invitationQueryValidator,
  invitationResolver,
  invitationExternalResolver,
  invitationDataResolver,
  invitationPatchResolver,
  invitationQueryResolver
} from './invitations.schema'

import type { Application } from '../../declarations'
import { InvitationService, getOptions } from './invitations.class'
import { invitationPath, invitationMethods } from './invitations.shared'

export * from './invitations.class'
export * from './invitations.schema'

// A configure function that registers the service and its hooks via `app.configure`
export const invitation = (app: Application) => {
  // Register our service on the Feathers application
  app.use(invitationPath, new InvitationService(getOptions(app)), {
    // A list of all methods this service exposes externally
    methods: invitationMethods,
    // You can add additional custom events to be sent to clients here
    events: []
  })
  // Initialize hooks
  app.service(invitationPath).hooks({
    around: {
      all: [
        authenticate('jwt'),
        schemaHooks.resolveExternal(invitationExternalResolver),
        schemaHooks.resolveResult(invitationResolver)
      ]
    },
    before: {
      all: [
        schemaHooks.validateQuery(invitationQueryValidator),
        schemaHooks.resolveQuery(invitationQueryResolver)
      ],
      find: [],
      get: [],
      create: [
        schemaHooks.validateData(invitationDataValidator),
        schemaHooks.resolveData(invitationDataResolver)
      ],
      patch: [
        schemaHooks.validateData(invitationPatchValidator),
        schemaHooks.resolveData(invitationPatchResolver)
      ],
      remove: []
    },
    after: {
      all: []
    },
    error: {
      all: []
    }
  })
}

// Add this service to the service type index
declare module '../../declarations' {
  interface ServiceTypes {
    [invitationPath]: InvitationService
  }
}
