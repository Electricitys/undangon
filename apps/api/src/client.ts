// For more information about this file see https://dove.feathersjs.com/guides/cli/client.html
import { feathers } from '@feathersjs/feathers'
import type { TransportConnection, Application } from '@feathersjs/feathers'
import authenticationClient from '@feathersjs/authentication-client'
import type { AuthenticationClientOptions } from '@feathersjs/authentication-client'

import { roleClient } from './services/roles/roles.shared'
export type { Role, RoleData, RoleQuery, RolePatch } from './services/roles/roles.shared'

import { webhookClient } from './services/webhooks/webhooks.shared'
export type { Webhook, WebhookData, WebhookQuery, WebhookPatch } from './services/webhooks/webhooks.shared'

import { jobClient } from './services/jobs/jobs.shared'
export type { Job, JobData, JobQuery, JobPatch } from './services/jobs/jobs.shared'

import { eventClient } from './services/events/events.shared'
export type { Event, EventData, EventQuery, EventPatch } from './services/events/events.shared'

import { licenseClient } from './services/licenses/licenses.shared'
export type { License, LicenseData, LicenseQuery, LicensePatch } from './services/licenses/licenses.shared'

import { planClient } from './services/plans/plans.shared'
export type { Plan, PlanData, PlanQuery, PlanPatch } from './services/plans/plans.shared'

import { subscriptionClient } from './services/subscriptions/subscriptions.shared'
export type {
  Subscription,
  SubscriptionData,
  SubscriptionQuery,
  SubscriptionPatch
} from './services/subscriptions/subscriptions.shared'

import { transactionClient } from './services/transactions/transactions.shared'
export type {
  Transaction,
  TransactionData,
  TransactionQuery,
  TransactionPatch
} from './services/transactions/transactions.shared'

import { purchaseClient } from './services/purchases/purchases.shared'
export type {
  Purchase,
  PurchaseData,
  PurchaseQuery,
  PurchasePatch
} from './services/purchases/purchases.shared'

import { assetClient } from './services/assets/assets.shared'
export type { Asset, AssetData, AssetQuery, AssetPatch } from './services/assets/assets.shared'

import { templateVersionClient } from './services/template_versions/template_versions.shared'
export type {
  TemplateVersion,
  TemplateVersionData,
  TemplateVersionQuery,
  TemplateVersionPatch
} from './services/template_versions/template_versions.shared'

import { teamClient } from './services/teams/teams.shared'
export type { Team, TeamData, TeamQuery, TeamPatch } from './services/teams/teams.shared'

import { tagClient } from './services/tags/tags.shared'
export type { Tag, TagData, TagQuery, TagPatch } from './services/tags/tags.shared'

import { templateClient } from './services/templates/templates.shared'
export type {
  Template,
  TemplateData,
  TemplateQuery,
  TemplatePatch
} from './services/templates/templates.shared'

import { invitationClient } from './services/invitations/invitations.shared'
export type {
  Invitation,
  InvitationData,
  InvitationQuery,
  InvitationPatch
} from './services/invitations/invitations.shared'

import { userClient } from './services/users/users.shared'
export type { User, UserData, UserQuery, UserPatch } from './services/users/users.shared'

export interface Configuration {
  connection: TransportConnection<ServiceTypes>
}

export interface ServiceTypes {}

export type ClientApplication = Application<ServiceTypes, Configuration>

/**
 * Returns a typed client for the api app.
 *
 * @param connection The REST or Socket.io Feathers client connection
 * @param authenticationOptions Additional settings for the authentication client
 * @see https://dove.feathersjs.com/api/client.html
 * @returns The Feathers client application
 */
export const createClient = <Configuration = any,>(
  connection: TransportConnection<ServiceTypes>,
  authenticationOptions: Partial<AuthenticationClientOptions> = {}
) => {
  const client: ClientApplication = feathers()

  client.configure(connection)
  client.configure(authenticationClient(authenticationOptions))
  client.set('connection', connection)

  client.configure(userClient)
  client.configure(invitationClient)
  client.configure(templateClient)
  client.configure(tagClient)
  client.configure(teamClient)
  client.configure(templateVersionClient)
  client.configure(assetClient)
  client.configure(purchaseClient)
  client.configure(transactionClient)
  client.configure(subscriptionClient)
  client.configure(planClient)
  client.configure(licenseClient)
  client.configure(eventClient)
  client.configure(jobClient)
  client.configure(webhookClient)
  client.configure(roleClient)
  return client
}
