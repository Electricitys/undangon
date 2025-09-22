// For more information about this file see https://dove.feathersjs.com/guides/cli/service.html
import { authenticate } from '@feathersjs/authentication'

import { hooks as schemaHooks } from '@feathersjs/schema'

import {
  jobDataValidator,
  jobPatchValidator,
  jobQueryValidator,
  jobResolver,
  jobExternalResolver,
  jobDataResolver,
  jobPatchResolver,
  jobQueryResolver
} from './jobs.schema'

import type { Application } from '../../declarations'
import { JobService, getOptions } from './jobs.class'
import { jobPath, jobMethods } from './jobs.shared'

export * from './jobs.class'
export * from './jobs.schema'

// A configure function that registers the service and its hooks via `app.configure`
export const job = (app: Application) => {
  // Register our service on the Feathers application
  app.use(jobPath, new JobService(getOptions(app)), {
    // A list of all methods this service exposes externally
    methods: jobMethods,
    // You can add additional custom events to be sent to clients here
    events: []
  })
  // Initialize hooks
  app.service(jobPath).hooks({
    around: {
      all: [
        authenticate('jwt'),
        schemaHooks.resolveExternal(jobExternalResolver),
        schemaHooks.resolveResult(jobResolver)
      ]
    },
    before: {
      all: [schemaHooks.validateQuery(jobQueryValidator), schemaHooks.resolveQuery(jobQueryResolver)],
      find: [],
      get: [],
      create: [schemaHooks.validateData(jobDataValidator), schemaHooks.resolveData(jobDataResolver)],
      patch: [schemaHooks.validateData(jobPatchValidator), schemaHooks.resolveData(jobPatchResolver)],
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
    [jobPath]: JobService
  }
}
