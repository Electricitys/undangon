// For more information about this file see https://dove.feathersjs.com/guides/cli/service.class.html#database-services
import type { Params } from '@feathersjs/feathers'
import { KnexService } from '@feathersjs/knex'
import type { KnexAdapterParams, KnexAdapterOptions } from '@feathersjs/knex'

import type { Application } from '../../declarations'
import type { Invitation, InvitationData, InvitationPatch, InvitationQuery } from './invitations.schema'

export type { Invitation, InvitationData, InvitationPatch, InvitationQuery }

export interface InvitationParams extends KnexAdapterParams<InvitationQuery> {}

// By default calls the standard Knex adapter service methods but can be customized with your own functionality.
export class InvitationService<ServiceParams extends Params = InvitationParams> extends KnexService<
  Invitation,
  InvitationData,
  InvitationParams,
  InvitationPatch
> {}

export const getOptions = (app: Application): KnexAdapterOptions => {
  return {
    paginate: app.get('paginate'),
    Model: app.get('postgresqlClient'),
    name: 'invitations'
  }
}
