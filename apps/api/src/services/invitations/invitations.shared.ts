// For more information about this file see https://dove.feathersjs.com/guides/cli/service.shared.html
import type { Params } from '@feathersjs/feathers'
import type { ClientApplication } from '../../client'
import type {
  Invitation,
  InvitationData,
  InvitationPatch,
  InvitationQuery,
  InvitationService
} from './invitations.class'

export type { Invitation, InvitationData, InvitationPatch, InvitationQuery }

export type InvitationClientService = Pick<
  InvitationService<Params<InvitationQuery>>,
  (typeof invitationMethods)[number]
>

export const invitationPath = 'invitations'

export const invitationMethods: Array<keyof InvitationService> = ['find', 'get', 'create', 'patch', 'remove']

export const invitationClient = (client: ClientApplication) => {
  const connection = client.get('connection')

  client.use(invitationPath, connection.service(invitationPath), {
    methods: invitationMethods
  })
}

// Add this service to the client service type index
declare module '../../client' {
  interface ServiceTypes {
    [invitationPath]: InvitationClientService
  }
}
