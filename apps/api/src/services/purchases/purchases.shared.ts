// For more information about this file see https://dove.feathersjs.com/guides/cli/service.shared.html
import type { Params } from '@feathersjs/feathers'
import type { ClientApplication } from '../../client'
import type { Purchase, PurchaseData, PurchasePatch, PurchaseQuery, PurchaseService } from './purchases.class'

export type { Purchase, PurchaseData, PurchasePatch, PurchaseQuery }

export type PurchaseClientService = Pick<
  PurchaseService<Params<PurchaseQuery>>,
  (typeof purchaseMethods)[number]
>

export const purchasePath = 'purchases'

export const purchaseMethods: Array<keyof PurchaseService> = ['find', 'get', 'create', 'patch', 'remove']

export const purchaseClient = (client: ClientApplication) => {
  const connection = client.get('connection')

  client.use(purchasePath, connection.service(purchasePath), {
    methods: purchaseMethods
  })
}

// Add this service to the client service type index
declare module '../../client' {
  interface ServiceTypes {
    [purchasePath]: PurchaseClientService
  }
}
