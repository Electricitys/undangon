// For more information about this file see https://dove.feathersjs.com/guides/cli/service.html
import { authenticate } from '@feathersjs/authentication'

import { hooks as schemaHooks } from '@feathersjs/schema'

import {
  planDataValidator,
  planPatchValidator,
  planQueryValidator,
  planResolver,
  planExternalResolver,
  planDataResolver,
  planPatchResolver,
  planQueryResolver
} from './plans.schema'

import type { Application } from '../../declarations'
import { PlanService, getOptions } from './plans.class'
import { planPath, planMethods } from './plans.shared'

export * from './plans.class'
export * from './plans.schema'

// A configure function that registers the service and its hooks via `app.configure`
export const plan = (app: Application) => {
  // Register our service on the Feathers application
  app.use(planPath, new PlanService(getOptions(app)), {
    // A list of all methods this service exposes externally
    methods: planMethods,
    // You can add additional custom events to be sent to clients here
    events: []
  })
  // Initialize hooks
  app.service(planPath).hooks({
    around: {
      all: [
        authenticate('jwt'),
        schemaHooks.resolveExternal(planExternalResolver),
        schemaHooks.resolveResult(planResolver)
      ]
    },
    before: {
      all: [schemaHooks.validateQuery(planQueryValidator), schemaHooks.resolveQuery(planQueryResolver)],
      find: [],
      get: [],
      create: [schemaHooks.validateData(planDataValidator), schemaHooks.resolveData(planDataResolver)],
      patch: [schemaHooks.validateData(planPatchValidator), schemaHooks.resolveData(planPatchResolver)],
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
    [planPath]: PlanService
  }
}
