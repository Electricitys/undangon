// For more information about this file see https://dove.feathersjs.com/guides/cli/service.html
import { authenticate } from '@feathersjs/authentication'

import { hooks as schemaHooks } from '@feathersjs/schema'

import {
  purchaseDataValidator,
  purchasePatchValidator,
  purchaseQueryValidator,
  purchaseResolver,
  purchaseExternalResolver,
  purchaseDataResolver,
  purchasePatchResolver,
  purchaseQueryResolver
} from './purchases.schema'

import type { Application } from '../../declarations'
import { PurchaseService, getOptions } from './purchases.class'
import { purchasePath, purchaseMethods } from './purchases.shared'

export * from './purchases.class'
export * from './purchases.schema'

// A configure function that registers the service and its hooks via `app.configure`
export const purchase = (app: Application) => {
  // Register our service on the Feathers application
  app.use(purchasePath, new PurchaseService(getOptions(app)), {
    // A list of all methods this service exposes externally
    methods: purchaseMethods,
    // You can add additional custom events to be sent to clients here
    events: []
  })
  // Initialize hooks
  app.service(purchasePath).hooks({
    around: {
      all: [
        authenticate('jwt'),
        schemaHooks.resolveExternal(purchaseExternalResolver),
        schemaHooks.resolveResult(purchaseResolver)
      ]
    },
    before: {
      all: [
        schemaHooks.validateQuery(purchaseQueryValidator),
        schemaHooks.resolveQuery(purchaseQueryResolver)
      ],
      find: [],
      get: [],
      create: [
        schemaHooks.validateData(purchaseDataValidator),
        schemaHooks.resolveData(purchaseDataResolver)
      ],
      patch: [
        schemaHooks.validateData(purchasePatchValidator),
        schemaHooks.resolveData(purchasePatchResolver)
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
    [purchasePath]: PurchaseService
  }
}
