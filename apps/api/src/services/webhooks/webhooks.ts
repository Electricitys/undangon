// For more information about this file see https://dove.feathersjs.com/guides/cli/service.html
import { authenticate } from '@feathersjs/authentication'

import { hooks as schemaHooks } from '@feathersjs/schema'

import {
  webhookDataValidator,
  webhookPatchValidator,
  webhookQueryValidator,
  webhookResolver,
  webhookExternalResolver,
  webhookDataResolver,
  webhookPatchResolver,
  webhookQueryResolver
} from './webhooks.schema'

import type { Application } from '../../declarations'
import { WebhookService, getOptions } from './webhooks.class'
import { webhookPath, webhookMethods } from './webhooks.shared'

export * from './webhooks.class'
export * from './webhooks.schema'

// A configure function that registers the service and its hooks via `app.configure`
export const webhook = (app: Application) => {
  // Register our service on the Feathers application
  app.use(webhookPath, new WebhookService(getOptions(app)), {
    // A list of all methods this service exposes externally
    methods: webhookMethods,
    // You can add additional custom events to be sent to clients here
    events: []
  })
  // Initialize hooks
  app.service(webhookPath).hooks({
    around: {
      all: [
        authenticate('jwt'),
        schemaHooks.resolveExternal(webhookExternalResolver),
        schemaHooks.resolveResult(webhookResolver)
      ]
    },
    before: {
      all: [schemaHooks.validateQuery(webhookQueryValidator), schemaHooks.resolveQuery(webhookQueryResolver)],
      find: [],
      get: [],
      create: [schemaHooks.validateData(webhookDataValidator), schemaHooks.resolveData(webhookDataResolver)],
      patch: [schemaHooks.validateData(webhookPatchValidator), schemaHooks.resolveData(webhookPatchResolver)],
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
    [webhookPath]: WebhookService
  }
}
