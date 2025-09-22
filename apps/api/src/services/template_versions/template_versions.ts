// For more information about this file see https://dove.feathersjs.com/guides/cli/service.html
import { authenticate } from '@feathersjs/authentication'

import { hooks as schemaHooks } from '@feathersjs/schema'

import {
  templateVersionDataValidator,
  templateVersionPatchValidator,
  templateVersionQueryValidator,
  templateVersionResolver,
  templateVersionExternalResolver,
  templateVersionDataResolver,
  templateVersionPatchResolver,
  templateVersionQueryResolver
} from './template_versions.schema'

import type { Application } from '../../declarations'
import { TemplateVersionService, getOptions } from './template_versions.class'
import { templateVersionPath, templateVersionMethods } from './template_versions.shared'

export * from './template_versions.class'
export * from './template_versions.schema'

// A configure function that registers the service and its hooks via `app.configure`
export const templateVersion = (app: Application) => {
  // Register our service on the Feathers application
  app.use(templateVersionPath, new TemplateVersionService(getOptions(app)), {
    // A list of all methods this service exposes externally
    methods: templateVersionMethods,
    // You can add additional custom events to be sent to clients here
    events: []
  })
  // Initialize hooks
  app.service(templateVersionPath).hooks({
    around: {
      all: [
        authenticate('jwt'),
        schemaHooks.resolveExternal(templateVersionExternalResolver),
        schemaHooks.resolveResult(templateVersionResolver)
      ]
    },
    before: {
      all: [
        schemaHooks.validateQuery(templateVersionQueryValidator),
        schemaHooks.resolveQuery(templateVersionQueryResolver)
      ],
      find: [],
      get: [],
      create: [
        schemaHooks.validateData(templateVersionDataValidator),
        schemaHooks.resolveData(templateVersionDataResolver)
      ],
      patch: [
        schemaHooks.validateData(templateVersionPatchValidator),
        schemaHooks.resolveData(templateVersionPatchResolver)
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
    [templateVersionPath]: TemplateVersionService
  }
}
