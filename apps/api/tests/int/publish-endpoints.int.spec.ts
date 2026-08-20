import { Payload, PayloadRequest } from 'payload'
import { describe, it, beforeAll, expect, afterAll } from 'vitest'
import { User } from '@/payload-types'
import { Invitations } from '@/collections/Invitations'
import { Templates } from '@/collections/Templates'
import { InvitationPublishHandler } from '@/collections/Invitations/endpoints/invitation-publish'
import { TemplatePublishHandler } from '@/collections/Templates/endpoints/template-publish'
import { isInvitationPublished, isTemplatePublished } from '@/utils/public-doc-handler'
import { createTestUser, deleteDocs, deleteUsers, initPayload, uid } from './helpers'

let payload: Payload

/**
 * The dedicated publish path.
 *
 * Publish state used to be a field on the editor's save payload, which meant any
 * save could change it — including a save carrying a stale copy of the flag. It
 * now lives behind these two endpoints, which are the only writers: `data.state`
 * for invitations (pinned by `invitationStateBeforeChange`) and `visibility` for
 * templates. These tests are the contract.
 */
describe('publish endpoints', () => {
  let owner: User
  let outsider: User
  const createdInvitations: number[] = []
  const createdTemplates: number[] = []

  const call = async (
    handler: typeof InvitationPublishHandler,
    id: number | string,
    body: unknown,
    user?: User,
  ) => {
    const req = {
      payload,
      user,
      routeParams: { id: String(id) },
      json: async () => body,
    } as unknown as PayloadRequest
    const res = await handler(req)
    return { status: res.status, body: await res.json() }
  }

  const publishInvitation = (id: number | string, body: unknown, user?: User) =>
    call(InvitationPublishHandler, id, body, user)
  const publishTemplate = (id: number | string, body: unknown, user?: User) =>
    call(TemplatePublishHandler, id, body, user)

  const project = {
    title: 'Untitled',
    state: 'draft',
    dataSources: [{ id: 'content', records: [] }],
    pages: [{ name: 'Home page' }],
    symbols: [],
    styles: [{ selectors: ['.a'] }],
  }

  const createInvitation = async () => {
    const doc = await payload.create({
      collection: 'invitations',
      data: { title: `Invitation ${uid()}`, data: { ...project } },
      user: owner,
      context: { skipQuotaEnforcement: true },
    })
    createdInvitations.push(doc.id)
    return doc
  }

  const createTemplate = async (visibility: 'private' | 'public' | 'unlisted') => {
    const doc = await payload.create({
      collection: 'templates',
      data: { title: `Template ${uid()}`, visibility, data: { ...project } },
      user: owner,
      context: { skipQuotaEnforcement: true },
    })
    createdTemplates.push(doc.id)
    return doc
  }

  beforeAll(async () => {
    payload = await initPayload()
    owner = await createTestUser(payload, { prefix: 'pub-owner', roles: ['user', 'designer'] })
    outsider = await createTestUser(payload, { prefix: 'pub-out', roles: ['user'] })
  })

  describe('PATCH /invitations/publish/:id', () => {
    it('starts every invitation as a draft, however its template was configured', async () => {
      // Mirrors copy-on-use: a published template's project carries
      // `state: 'production'`, and copying it verbatim used to make the new
      // invitation live before the customer had touched it.
      const doc = await payload.create({
        collection: 'invitations',
        data: { title: `Copied ${uid()}`, data: { ...project, state: 'production' } },
        user: owner,
        context: { skipQuotaEnforcement: true },
      })
      createdInvitations.push(doc.id)

      expect((doc.data as { state?: string }).state).toEqual('draft')
      expect(isInvitationPublished(doc as unknown as Record<string, unknown>)).toBe(false)
    })

    it('publishes, and the public endpoint’s gate opens', async () => {
      const invitation = await createInvitation()

      const { status, body } = await publishInvitation(
        invitation.id,
        { published: true },
        owner,
      )
      expect(status).toEqual(200)
      expect(body.state).toEqual('production')

      const saved = await payload.findByID({ collection: 'invitations', id: invitation.id })
      expect(isInvitationPublished(saved as unknown as Record<string, unknown>)).toBe(true)
    })

    it('unpublishes again', async () => {
      const invitation = await createInvitation()
      await publishInvitation(invitation.id, { published: true }, owner)
      await publishInvitation(invitation.id, { published: false }, owner)

      const saved = await payload.findByID({ collection: 'invitations', id: invitation.id })
      expect((saved.data as { state?: string }).state).toEqual('draft')
      expect(isInvitationPublished(saved as unknown as Record<string, unknown>)).toBe(false)
    })

    it('leaves the rest of the project untouched', async () => {
      const invitation = await createInvitation()
      const before = await payload.findByID({ collection: 'invitations', id: invitation.id })

      await publishInvitation(invitation.id, { published: true }, owner)

      const after = await payload.findByID({ collection: 'invitations', id: invitation.id })
      const strip = (data: unknown) => {
        const { state: _state, ...rest } = (data ?? {}) as Record<string, unknown>
        return rest
      }
      expect(strip(after.data)).toEqual(strip(before.data))
    })

    it('does not write when the state is already what was asked for', async () => {
      const invitation = await createInvitation()
      const before = await payload.findByID({ collection: 'invitations', id: invitation.id })

      const { status } = await publishInvitation(invitation.id, { published: false }, owner)
      expect(status).toEqual(200)

      const after = await payload.findByID({ collection: 'invitations', id: invitation.id })
      // `versions.maxPerDoc` is 3 here, so idle publishes would evict real ones.
      expect(after.updatedAt).toEqual(before.updatedAt)
    })

    it('rejects an anonymous caller', async () => {
      const invitation = await createInvitation()
      const { status } = await publishInvitation(invitation.id, { published: true })
      expect(status).toEqual(403)
    })

    it('rejects a caller who is not a member of the content team', async () => {
      const invitation = await createInvitation()
      const { status } = await publishInvitation(
        invitation.id,
        { published: true },
        outsider,
      )
      expect(status).toEqual(403)

      const saved = await payload.findByID({ collection: 'invitations', id: invitation.id })
      expect(isInvitationPublished(saved as unknown as Record<string, unknown>)).toBe(false)
    })

    it('400s a malformed body rather than 500ing', async () => {
      const invitation = await createInvitation()
      expect((await publishInvitation(invitation.id, {}, owner)).status).toEqual(400)
      expect(
        (await publishInvitation(invitation.id, { published: 'yes' }, owner)).status,
      ).toEqual(400)
    })

    it('is registered at the path the web app calls', () => {
      const endpoint = (Invitations.endpoints || []).find((e) => e.path === '/publish/:id')
      expect(endpoint?.method).toEqual('patch')
      expect(endpoint?.handler).toBe(InvitationPublishHandler)
    })
  })

  describe('PATCH /templates/publish/:id', () => {
    it('publishes a private template as public', async () => {
      const template = await createTemplate('private')

      const { status, body } = await publishTemplate(template.id, { published: true }, owner)
      expect(status).toEqual(200)
      expect(body.visibility).toEqual('public')

      const saved = await payload.findByID({ collection: 'templates', id: template.id })
      expect(isTemplatePublished(saved as unknown as Record<string, unknown>)).toBe(true)
    })

    it('keeps an unlisted template unlisted when published', async () => {
      // The binary toggle must not silently promote a link-only template into
      // the customer catalog — that is a bigger step, and the edit page's select
      // is where it is made deliberately.
      const template = await createTemplate('unlisted')

      await publishTemplate(template.id, { published: true }, owner)

      const saved = await payload.findByID({ collection: 'templates', id: template.id })
      expect(saved.visibility).toEqual('unlisted')
    })

    it('unpublishes to private, from public and from unlisted alike', async () => {
      for (const start of ['public', 'unlisted'] as const) {
        const template = await createTemplate(start)
        await publishTemplate(template.id, { published: false }, owner)

        const saved = await payload.findByID({ collection: 'templates', id: template.id })
        expect(saved.visibility).toEqual('private')
        expect(isTemplatePublished(saved as unknown as Record<string, unknown>)).toBe(false)
      }
    })

    it('accepts an explicit visibility, which is how unlisted is reached', async () => {
      const template = await createTemplate('private')

      await publishTemplate(template.id, { visibility: 'unlisted' }, owner)

      const saved = await payload.findByID({ collection: 'templates', id: template.id })
      expect(saved.visibility).toEqual('unlisted')
    })

    it('never touches the project JSON', async () => {
      const template = await createTemplate('private')
      const before = await payload.findByID({ collection: 'templates', id: template.id })

      await publishTemplate(template.id, { published: true }, owner)

      const after = await payload.findByID({ collection: 'templates', id: template.id })
      expect(after.data).toEqual(before.data)
    })

    it('400s when neither visibility nor published is given', async () => {
      const template = await createTemplate('private')
      expect((await publishTemplate(template.id, {}, owner)).status).toEqual(400)
      expect(
        (await publishTemplate(template.id, { visibility: 'everyone' }, owner)).status,
      ).toEqual(400)
    })

    it('rejects an anonymous caller and a non-member', async () => {
      const template = await createTemplate('private')
      expect((await publishTemplate(template.id, { published: true })).status).toEqual(403)
      expect(
        (await publishTemplate(template.id, { published: true }, outsider)).status,
      ).toEqual(403)

      const saved = await payload.findByID({ collection: 'templates', id: template.id })
      expect(saved.visibility).toEqual('private')
    })

    it('is registered at the path the web app calls', () => {
      const endpoint = (Templates.endpoints || []).find((e) => e.path === '/publish/:id')
      expect(endpoint?.method).toEqual('patch')
      expect(endpoint?.handler).toBe(TemplatePublishHandler)
    })
  })

  afterAll(async () => {
    await deleteDocs(payload, 'invitations', createdInvitations)
    await deleteDocs(payload, 'templates', createdTemplates)
    await deleteUsers(payload, [owner?.id, outsider?.id].filter(Boolean) as number[])
  })
})
