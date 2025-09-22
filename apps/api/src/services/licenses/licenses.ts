// For more information about this file see https://dove.feathersjs.com/guides/cli/service.html
import { authenticate } from '@feathersjs/authentication'

import { hooks as schemaHooks } from '@feathersjs/schema'

import {
  licenseDataValidator,
  licensePatchValidator,
  licenseQueryValidator,
  licenseResolver,
  licenseExternalResolver,
  licenseDataResolver,
  licensePatchResolver,
  licenseQueryResolver
} from './licenses.schema'

import type { Application } from '../../declarations'
import { LicenseService, getOptions } from './licenses.class'
import { licensePath, licenseMethods } from './licenses.shared'

export * from './licenses.class'
export * from './licenses.schema'

// A configure function that registers the service and its hooks via `app.configure`
export const license = (app: Application) => {
  // Register our service on the Feathers application
  app.use(licensePath, new LicenseService(getOptions(app)), {
    // A list of all methods this service exposes externally
    methods: licenseMethods,
    // You can add additional custom events to be sent to clients here
    events: []
  })
  // Initialize hooks
  app.service(licensePath).hooks({
    around: {
      all: [
        authenticate('jwt'),
        schemaHooks.resolveExternal(licenseExternalResolver),
        schemaHooks.resolveResult(licenseResolver)
      ]
    },
    before: {
      all: [schemaHooks.validateQuery(licenseQueryValidator), schemaHooks.resolveQuery(licenseQueryResolver)],
      find: [],
      get: [],
      create: [schemaHooks.validateData(licenseDataValidator), schemaHooks.resolveData(licenseDataResolver)],
      patch: [schemaHooks.validateData(licensePatchValidator), schemaHooks.resolveData(licensePatchResolver)],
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
    [licensePath]: LicenseService
  }
}
