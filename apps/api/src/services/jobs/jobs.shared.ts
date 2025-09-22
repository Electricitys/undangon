// For more information about this file see https://dove.feathersjs.com/guides/cli/service.shared.html
import type { Params } from '@feathersjs/feathers'
import type { ClientApplication } from '../../client'
import type { Job, JobData, JobPatch, JobQuery, JobService } from './jobs.class'

export type { Job, JobData, JobPatch, JobQuery }

export type JobClientService = Pick<JobService<Params<JobQuery>>, (typeof jobMethods)[number]>

export const jobPath = 'jobs'

export const jobMethods: Array<keyof JobService> = ['find', 'get', 'create', 'patch', 'remove']

export const jobClient = (client: ClientApplication) => {
  const connection = client.get('connection')

  client.use(jobPath, connection.service(jobPath), {
    methods: jobMethods
  })
}

// Add this service to the client service type index
declare module '../../client' {
  interface ServiceTypes {
    [jobPath]: JobClientService
  }
}
