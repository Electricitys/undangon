// For more information about this file see https://dove.feathersjs.com/guides/cli/service.class.html#database-services
import type { Params } from '@feathersjs/feathers'
import { KnexService } from '@feathersjs/knex'
import type { KnexAdapterParams, KnexAdapterOptions } from '@feathersjs/knex'

import type { Application } from '../../declarations'
import type { Job, JobData, JobPatch, JobQuery } from './jobs.schema'

export type { Job, JobData, JobPatch, JobQuery }

export interface JobParams extends KnexAdapterParams<JobQuery> {}

// By default calls the standard Knex adapter service methods but can be customized with your own functionality.
export class JobService<ServiceParams extends Params = JobParams> extends KnexService<
  Job,
  JobData,
  JobParams,
  JobPatch
> {}

export const getOptions = (app: Application): KnexAdapterOptions => {
  return {
    paginate: app.get('paginate'),
    Model: app.get('postgresqlClient'),
    name: 'jobs'
  }
}
