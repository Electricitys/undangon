// For more information about this file see https://dove.feathersjs.com/guides/cli/service.shared.html
import type { Params } from '@feathersjs/feathers'
import type { ClientApplication } from '../../client'
import type {
  Subscription,
  SubscriptionData,
  SubscriptionPatch,
  SubscriptionQuery,
  SubscriptionService
} from './subscriptions.class'

export type { Subscription, SubscriptionData, SubscriptionPatch, SubscriptionQuery }

export type SubscriptionClientService = Pick<
  SubscriptionService<Params<SubscriptionQuery>>,
  (typeof subscriptionMethods)[number]
>

export const subscriptionPath = 'subscriptions'

export const subscriptionMethods: Array<keyof SubscriptionService> = [
  'find',
  'get',
  'create',
  'patch',
  'remove'
]

export const subscriptionClient = (client: ClientApplication) => {
  const connection = client.get('connection')

  client.use(subscriptionPath, connection.service(subscriptionPath), {
    methods: subscriptionMethods
  })
}

// Add this service to the client service type index
declare module '../../client' {
  interface ServiceTypes {
    [subscriptionPath]: SubscriptionClientService
  }
}
