// For more information about this file see https://dove.feathersjs.com/guides/cli/service.html
import { authenticate } from '@feathersjs/authentication'

import { hooks as schemaHooks } from '@feathersjs/schema'

import {
  subscriptionDataValidator,
  subscriptionPatchValidator,
  subscriptionQueryValidator,
  subscriptionResolver,
  subscriptionExternalResolver,
  subscriptionDataResolver,
  subscriptionPatchResolver,
  subscriptionQueryResolver
} from './subscriptions.schema'

import type { Application } from '../../declarations'
import { SubscriptionService, getOptions } from './subscriptions.class'
import { subscriptionPath, subscriptionMethods } from './subscriptions.shared'

export * from './subscriptions.class'
export * from './subscriptions.schema'

// A configure function that registers the service and its hooks via `app.configure`
export const subscription = (app: Application) => {
  // Register our service on the Feathers application
  app.use(subscriptionPath, new SubscriptionService(getOptions(app)), {
    // A list of all methods this service exposes externally
    methods: subscriptionMethods,
    // You can add additional custom events to be sent to clients here
    events: []
  })
  // Initialize hooks
  app.service(subscriptionPath).hooks({
    around: {
      all: [
        authenticate('jwt'),
        schemaHooks.resolveExternal(subscriptionExternalResolver),
        schemaHooks.resolveResult(subscriptionResolver)
      ]
    },
    before: {
      all: [
        schemaHooks.validateQuery(subscriptionQueryValidator),
        schemaHooks.resolveQuery(subscriptionQueryResolver)
      ],
      find: [],
      get: [],
      create: [
        schemaHooks.validateData(subscriptionDataValidator),
        schemaHooks.resolveData(subscriptionDataResolver)
      ],
      patch: [
        schemaHooks.validateData(subscriptionPatchValidator),
        schemaHooks.resolveData(subscriptionPatchResolver)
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
    [subscriptionPath]: SubscriptionService
  }
}
