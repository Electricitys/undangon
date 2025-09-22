// For more information about this file see https://dove.feathersjs.com/guides/cli/service.shared.html
import type { Params } from '@feathersjs/feathers'
import type { ClientApplication } from '../../client'
import type {
  TemplateVersion,
  TemplateVersionData,
  TemplateVersionPatch,
  TemplateVersionQuery,
  TemplateVersionService
} from './template_versions.class'

export type { TemplateVersion, TemplateVersionData, TemplateVersionPatch, TemplateVersionQuery }

export type TemplateVersionClientService = Pick<
  TemplateVersionService<Params<TemplateVersionQuery>>,
  (typeof templateVersionMethods)[number]
>

export const templateVersionPath = 'template_versions'

export const templateVersionMethods: Array<keyof TemplateVersionService> = [
  'find',
  'get',
  'create',
  'patch',
  'remove'
]

export const templateVersionClient = (client: ClientApplication) => {
  const connection = client.get('connection')

  client.use(templateVersionPath, connection.service(templateVersionPath), {
    methods: templateVersionMethods
  })
}

// Add this service to the client service type index
declare module '../../client' {
  interface ServiceTypes {
    [templateVersionPath]: TemplateVersionClientService
  }
}
