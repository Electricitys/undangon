// For more information about this file see https://dove.feathersjs.com/guides/cli/service.class.html#database-services
import type { Params } from '@feathersjs/feathers'
import { KnexService } from '@feathersjs/knex'
import type { KnexAdapterParams, KnexAdapterOptions } from '@feathersjs/knex'

import type { Application } from '../../declarations'
import type { Purchase, PurchaseData, PurchasePatch, PurchaseQuery } from './purchases.schema'

export type { Purchase, PurchaseData, PurchasePatch, PurchaseQuery }

export interface PurchaseParams extends KnexAdapterParams<PurchaseQuery> {}

// By default calls the standard Knex adapter service methods but can be customized with your own functionality.
export class PurchaseService<ServiceParams extends Params = PurchaseParams> extends KnexService<
  Purchase,
  PurchaseData,
  PurchaseParams,
  PurchasePatch
> {}

export const getOptions = (app: Application): KnexAdapterOptions => {
  return {
    paginate: app.get('paginate'),
    Model: app.get('postgresqlClient'),
    name: 'purchases'
  }
}
