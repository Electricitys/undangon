// For more information about this file see https://dove.feathersjs.com/guides/cli/service.class.html#database-services
import type { Params } from '@feathersjs/feathers'
import { KnexService } from '@feathersjs/knex'
import type { KnexAdapterParams, KnexAdapterOptions } from '@feathersjs/knex'

import type { Application } from '../../declarations'
import type {
  TemplateVersion,
  TemplateVersionData,
  TemplateVersionPatch,
  TemplateVersionQuery
} from './template_versions.schema'

export type { TemplateVersion, TemplateVersionData, TemplateVersionPatch, TemplateVersionQuery }

export interface TemplateVersionParams extends KnexAdapterParams<TemplateVersionQuery> {}

// By default calls the standard Knex adapter service methods but can be customized with your own functionality.
export class TemplateVersionService<ServiceParams extends Params = TemplateVersionParams> extends KnexService<
  TemplateVersion,
  TemplateVersionData,
  TemplateVersionParams,
  TemplateVersionPatch
> {}

export const getOptions = (app: Application): KnexAdapterOptions => {
  return {
    paginate: app.get('paginate'),
    Model: app.get('postgresqlClient'),
    name: 'template_versions'
  }
}
