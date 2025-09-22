// For more information about this file see https://dove.feathersjs.com/guides/cli/service.class.html#database-services
import type { Params } from '@feathersjs/feathers'
import { KnexService } from '@feathersjs/knex'
import type { KnexAdapterParams, KnexAdapterOptions } from '@feathersjs/knex'

import type { Application } from '../../declarations'
import type { Template, TemplateData, TemplatePatch, TemplateQuery } from './templates.schema'

export type { Template, TemplateData, TemplatePatch, TemplateQuery }

export interface TemplateParams extends KnexAdapterParams<TemplateQuery> {}

// By default calls the standard Knex adapter service methods but can be customized with your own functionality.
export class TemplateService<ServiceParams extends Params = TemplateParams> extends KnexService<
  Template,
  TemplateData,
  TemplateParams,
  TemplatePatch
> {}

export const getOptions = (app: Application): KnexAdapterOptions => {
  return {
    paginate: app.get('paginate'),
    Model: app.get('postgresqlClient'),
    name: 'templates'
  }
}
