// For more information about this file see https://dove.feathersjs.com/guides/cli/service.class.html#database-services
import type { Params } from '@feathersjs/feathers'
import { KnexService } from '@feathersjs/knex'
import type { KnexAdapterParams, KnexAdapterOptions } from '@feathersjs/knex'

import type { Application } from '../../declarations'
import type { Webhook, WebhookData, WebhookPatch, WebhookQuery } from './webhooks.schema'

export type { Webhook, WebhookData, WebhookPatch, WebhookQuery }

export interface WebhookParams extends KnexAdapterParams<WebhookQuery> {}

// By default calls the standard Knex adapter service methods but can be customized with your own functionality.
export class WebhookService<ServiceParams extends Params = WebhookParams> extends KnexService<
  Webhook,
  WebhookData,
  WebhookParams,
  WebhookPatch
> {}

export const getOptions = (app: Application): KnexAdapterOptions => {
  return {
    paginate: app.get('paginate'),
    Model: app.get('postgresqlClient'),
    name: 'webhooks'
  }
}
