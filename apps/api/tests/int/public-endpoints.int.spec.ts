import { Payload, PayloadRequest } from 'payload'
import { describe, it, beforeAll, expect, afterAll } from 'vitest'
import { Invitation, Template, User } from '@/payload-types'
import {
  createPublicDocHandler,
  isInvitationPublished,
  isTemplatePublished,
  resolveWatermark,
} from '@/utils/public-doc-handler'
import { createTestUser, deleteDocs, deleteUsers, initPayload, uid } from './helpers'
import { ensurePersonalTeam } from '@/utils/ensure-personal-team'

let payload: Payload

/**
 * These endpoints are the anonymous render path for `/i/[slug]` and `/t/[slug]`.
 * They replaced a service API key whose user was an admin, so the guarantees
 * below are load-bearing: no credentials required, published documents only,
 * and no way to enumerate anyone else's content.
 */
describe('Public by-slug endpoints', () => {
  let owner: User
  let publishedInvitation: Invitation
  let draftInvitation: Invitation
  let publicTemplate: Template
  let privateTemplate: Template

  const createdInvitations: number[] = []
  const createdTemplates: number[] = []

  // The handlers only need `payload` and `routeParams` — no user, no token.
  const callAnonymously = async (
    handler: ReturnType<typeof createPublicDocHandler>,
    slug: unknown,
  ) => {
    const req = { payload, routeParams: { slug } } as unknown as PayloadRequest
    const res = await handler(req)
    return { status: res.status, body: await res.json() }
  }

  // Must mirror the wiring in the collection configs, or these tests stop
  // guarding the real endpoints. `contentValues` is whitelisted for invitations
  // only: the published page renders the customer's answers, and omitting it
  // would make production show the designer's placeholders while preview showed
  // the real values.
  //
  // `watermark` is the same trap one level along: it is *derived* from the
  // owning team's plan rather than stored, and the preview route resolves it
  // separately, so a divergence here means a customer proofreads a clean page
  // and publishes a badged one.
  const invitationHandler = createPublicDocHandler(
    'invitations',
    isInvitationPublished,
    ['contentValues'],
    resolveWatermark,
  )
  const templateHandler = createPublicDocHandler('templates', isTemplatePublished)

  beforeAll(async () => {
    payload = await initPayload()
    owner = await createTestUser(payload, { prefix: 'pub', roles: ['user', 'designer'] })

    publishedInvitation = await payload.create({
      collection: 'invitations',
      data: {
        title: `Published Invitation ${uid()}`,
        data: { state: 'production', pages: [] },
        contentValues: { brideName: 'Ayu' },
      },
      user: owner,
      // `invitationStateBeforeChange` drafts every new invitation, so a fixture
      // that needs to be born live has to say so explicitly — the same escape
      // hatch the publish endpoint uses.
      context: { allowInvitationStateChange: true },
    })
    createdInvitations.push(publishedInvitation.id)

    draftInvitation = await payload.create({
      collection: 'invitations',
      data: { title: `Draft Invitation ${uid()}`, data: { state: 'draft', pages: [] } },
      user: owner,
    })
    createdInvitations.push(draftInvitation.id)

    publicTemplate = await payload.create({
      collection: 'templates',
      data: { title: `Public Template ${uid()}`, visibility: 'public' },
      user: owner,
    })
    createdTemplates.push(publicTemplate.id)

    privateTemplate = await payload.create({
      collection: 'templates',
      data: { title: `Private Template ${uid()}`, visibility: 'private' },
      user: owner,
    })
    createdTemplates.push(privateTemplate.id)
  })

  it('serves a published invitation without any credentials', async () => {
    const { status, body } = await callAnonymously(
      invitationHandler,
      publishedInvitation.slug,
    )
    expect(status).toEqual(200)
    expect(body.id).toEqual(publishedInvitation.id)
    expect(body.data?.state).toEqual('production')
  })

  it('never leaks owner, team or internal wiring', async () => {
    const { body } = await callAnonymously(invitationHandler, publishedInvitation.slug)
    expect(Object.keys(body).sort()).toEqual(
      [
        'contentValues',
        'data',
        'description',
        'id',
        'slug',
        'title',
        'updatedAt',
        'watermark',
      ].sort(),
    )
    expect(body.owner).toBeUndefined()
    expect(body.team).toBeUndefined()
    expect(body.meta).toBeUndefined()
  })

  it("serves the customer's content answers, so production matches preview", async () => {
    const { body } = await callAnonymously(invitationHandler, publishedInvitation.slug)
    expect(body.contentValues).toEqual({ brideName: 'Ayu' })
  })

  it('does not add contentValues to templates, which have no such field', async () => {
    const { body } = await callAnonymously(templateHandler, publicTemplate.slug)
    expect(Object.keys(body).sort()).toEqual(
      ['data', 'description', 'id', 'slug', 'title', 'updatedAt'].sort(),
    )
  })

  it('badges a page whose plan keeps the badge, and stops once a plan removes it', async () => {
    // Both cases go through an explicit subscription rather than leaning on the
    // seeded free tier. `plans.isDefault` is a global singleton and the suite runs
    // one Payload per vitest worker against the shared dev database, so the
    // ambient default plan can be another spec's fixture for a few milliseconds —
    // which is exactly how this test failed once it started asserting `true`.
    const team = await ensurePersonalTeam(payload, owner.id)

    const badged = await payload.create({
      collection: 'plans',
      data: {
        slug: `pub-wm-${uid()}`,
        name: 'Badged',
        features: { removeWatermark: false },
      },
    })
    let subscription = await payload.create({
      collection: 'subscriptions',
      data: { team: team.id, plan: badged.id, status: 'active' },
    })

    const withBadge = await callAnonymously(invitationHandler, publishedInvitation.slug)
    expect(withBadge.body.watermark).toBe(true)

    const unbadged = await payload.create({
      collection: 'plans',
      data: {
        slug: `pub-nowm-${uid()}`,
        name: 'No Watermark',
        features: { removeWatermark: true },
      },
    })
    // One live subscription per team, so this moves rather than adds.
    subscription = await payload.update({
      collection: 'subscriptions',
      id: subscription.id,
      data: { plan: unbadged.id },
    })

    const withoutBadge = await callAnonymously(invitationHandler, publishedInvitation.slug)
    expect(withoutBadge.body.watermark).toBe(false)

    await deleteDocs(payload, 'subscriptions', [subscription.id])
    await deleteDocs(payload, 'plans', [badged.id, unbadged.id])
  })

  it('404s an unpublished invitation', async () => {
    const { status } = await callAnonymously(invitationHandler, draftInvitation.slug)
    expect(status).toEqual(404)
  })

  it('404s an unknown slug the same way (no existence oracle)', async () => {
    const unknown = await callAnonymously(invitationHandler, `does-not-exist-${uid()}`)
    const draft = await callAnonymously(invitationHandler, draftInvitation.slug)
    expect(unknown.status).toEqual(404)
    expect(draft.status).toEqual(404)
    expect(unknown.body).toEqual(draft.body)
  })

  it('serves a public template and 404s a private one', async () => {
    const publicRes = await callAnonymously(templateHandler, publicTemplate.slug)
    expect(publicRes.status).toEqual(200)
    expect(publicRes.body.id).toEqual(publicTemplate.id)

    const privateRes = await callAnonymously(templateHandler, privateTemplate.slug)
    expect(privateRes.status).toEqual(404)
  })

  it('requires a slug', async () => {
    const { status } = await callAnonymously(invitationHandler, undefined)
    expect(status).toEqual(400)
  })

  afterAll(async () => {
    await deleteDocs(payload, 'invitations', createdInvitations)
    await deleteDocs(payload, 'templates', createdTemplates)
    await deleteUsers(payload, [owner?.id])
  })
})
