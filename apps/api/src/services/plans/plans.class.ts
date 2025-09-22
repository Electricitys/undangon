// For more information about this file see https://dove.feathersjs.com/guides/cli/service.class.html#database-services
import type { Params } from '@feathersjs/feathers'
import { KnexService } from '@feathersjs/knex'
import type { KnexAdapterParams, KnexAdapterOptions } from '@feathersjs/knex'

import type { Application } from '../../declarations'
import type { Plan, PlanData, PlanPatch, PlanQuery } from './plans.schema'

export type { Plan, PlanData, PlanPatch, PlanQuery }

export interface PlanParams extends KnexAdapterParams<PlanQuery> {}

// By default calls the standard Knex adapter service methods but can be customized with your own functionality.
export class PlanService<ServiceParams extends Params = PlanParams> extends KnexService<
  Plan,
  PlanData,
  PlanParams,
  PlanPatch
> {}

export const getOptions = (app: Application): KnexAdapterOptions => {
  return {
    paginate: app.get('paginate'),
    Model: app.get('postgresqlClient'),
    name: 'plans'
  }
}
