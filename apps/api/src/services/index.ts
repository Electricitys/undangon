import { role } from './roles/roles'
import { webhook } from './webhooks/webhooks'
import { job } from './jobs/jobs'
import { event } from './events/events'
import { license } from './licenses/licenses'
import { plan } from './plans/plans'
import { subscription } from './subscriptions/subscriptions'
import { transaction } from './transactions/transactions'
import { purchase } from './purchases/purchases'
import { asset } from './assets/assets'
import { templateVersion } from './template_versions/template_versions'
import { team } from './teams/teams'
import { tag } from './tags/tags'
import { template } from './templates/templates'
import { invitation } from './invitations/invitations'
import { user } from './users/users'
// For more information about this file see https://dove.feathersjs.com/guides/cli/application.html#configure-functions
import type { Application } from '../declarations'

export const services = (app: Application) => {
  app.configure(role)
  app.configure(webhook)
  app.configure(job)
  app.configure(event)
  app.configure(license)
  app.configure(plan)
  app.configure(subscription)
  app.configure(transaction)
  app.configure(purchase)
  app.configure(asset)
  app.configure(templateVersion)
  app.configure(team)
  app.configure(tag)
  app.configure(template)
  app.configure(invitation)
  app.configure(user)
  // All services will be registered here
}
