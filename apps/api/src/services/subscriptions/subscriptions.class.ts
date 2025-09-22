// For more information about this file see https://dove.feathersjs.com/guides/cli/service.class.html#database-services
import type { Params } from '@feathersjs/feathers'
import { KnexService } from '@feathersjs/knex'
import type { KnexAdapterParams, KnexAdapterOptions } from '@feathersjs/knex'

import type { Application } from '../../declarations'
import type {
  Subscription,
  SubscriptionData,
  SubscriptionPatch,
  SubscriptionQuery
} from './subscriptions.schema'

export type { Subscription, SubscriptionData, SubscriptionPatch, SubscriptionQuery }

export interface SubscriptionParams extends KnexAdapterParams<SubscriptionQuery> {}

// By default calls the standard Knex adapter service methods but can be customized with your own functionality.
export class SubscriptionService<ServiceParams extends Params = SubscriptionParams> extends KnexService<
  Subscription,
  SubscriptionData,
  SubscriptionParams,
  SubscriptionPatch
> {}

export const getOptions = (app: Application): KnexAdapterOptions => {
  return {
    paginate: app.get('paginate'),
    Model: app.get('postgresqlClient'),
    name: 'subscriptions'
  }
}
