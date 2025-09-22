// For more information about this file see https://dove.feathersjs.com/guides/cli/service.shared.html
import type { Params } from '@feathersjs/feathers'
import type { ClientApplication } from '../../client'
import type { License, LicenseData, LicensePatch, LicenseQuery, LicenseService } from './licenses.class'

export type { License, LicenseData, LicensePatch, LicenseQuery }

export type LicenseClientService = Pick<LicenseService<Params<LicenseQuery>>, (typeof licenseMethods)[number]>

export const licensePath = 'licenses'

export const licenseMethods: Array<keyof LicenseService> = ['find', 'get', 'create', 'patch', 'remove']

export const licenseClient = (client: ClientApplication) => {
  const connection = client.get('connection')

  client.use(licensePath, connection.service(licensePath), {
    methods: licenseMethods
  })
}

// Add this service to the client service type index
declare module '../../client' {
  interface ServiceTypes {
    [licensePath]: LicenseClientService
  }
}
