// For more information about this file see https://dove.feathersjs.com/guides/cli/service.shared.html
import type { Params } from '@feathersjs/feathers'
import type { ClientApplication } from '../../client'
import type { Plan, PlanData, PlanPatch, PlanQuery, PlanService } from './plans.class'

export type { Plan, PlanData, PlanPatch, PlanQuery }

export type PlanClientService = Pick<PlanService<Params<PlanQuery>>, (typeof planMethods)[number]>

export const planPath = 'plans'

export const planMethods: Array<keyof PlanService> = ['find', 'get', 'create', 'patch', 'remove']

export const planClient = (client: ClientApplication) => {
  const connection = client.get('connection')

  client.use(planPath, connection.service(planPath), {
    methods: planMethods
  })
}

// Add this service to the client service type index
declare module '../../client' {
  interface ServiceTypes {
    [planPath]: PlanClientService
  }
}
