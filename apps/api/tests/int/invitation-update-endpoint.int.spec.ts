import { Payload, PayloadRequest } from 'payload'
import { describe, it, beforeAll, expect, afterAll } from 'vitest'
import { User } from '@/payload-types'
import { InvitationUpdateByIdHandler } from '@/collections/Invitations/endpoints/invitation-update'
import { isInvitationPublished } from '@/utils/public-doc-handler'
import { createTestUser, deleteDocs, deleteUsers, initPayload, uid } from './helpers'

let payload: Payload

/**
 * The editor's **save** path. It is a custom endpoint, so every accepted key is
 * spelled out twice — once in a zod schema and once in the `updateData` spread —
 * and Zod v4 *strips* unknown keys rather than erroring. A dropped key here is
 * silent data loss, which is what most of these tests guard.
 *
 * `data.state` is the exception, and the history is worth knowing before
 * "fixing" it. It was once dropped by the schema, which made publishing a no-op
 * and left `/i/[slug]` 404ing forever; the fix was to accept it here. That
 * created the mirror bug: the editor PATCHes the whole project with the `state`
 * it read at load, so a plain Save could silently take a live invitation
 * offline. `state` is now pinned by `invitationStateBeforeChange` and moved only
 * by `PATCH /invitations/publish/:id`. The two tests below assert that in both
 * directions — do not "restore" the old behaviour.
 */
describe('PATCH /invitations/update-invitation/:id', () => {
  let owner: User
  let outsider: User
  const created: number[] = []

  const patch = async (id: number | string, body: unknown, user?: User) => {
    const req = {
      payload,
      user,
      routeParams: { id: String(id) },
      json: async () => body,
    } as unknown as PayloadRequest
    const res = await InvitationUpdateByIdHandler(req)
    return { status: res.status, body: await res.json() }
  }

  const projectData = (extra: Record<string, unknown> = {}) => ({
    title: 'Untitled',
    state: 'draft',
    dataSources: [],
    pages: [{ name: 'Home page' }],
    symbols: [],
    styles: [],
    ...extra,
  })

  beforeAll(async () => {
    payload = await initPayload()
    owner = await createTestUser(payload, { prefix: 'inv-upd-owner', roles: ['user'] })
    outsider = await createTestUser(payload, { prefix: 'inv-upd-out', roles: ['user'] })
  })

  const createInvitation = async () => {
    const doc = await payload.create({
      collection: 'invitations',
      data: { title: `Invitation ${uid()}` },
      user: owner,
      // This spec exercises the save path, not billing: it stands up more
      // invitations than the free plan allows on purpose.
      context: { skipQuotaEnforcement: true },
    })
    created.push(doc.id)
    return doc
  }

  it('cannot publish a draft — a save is not a publish', async () => {
    const invitation = await createInvitation()

    const { status } = await patch(
      invitation.id,
      { data: projectData({ state: 'production' }) },
      owner,
    )
    expect(status).toEqual(200)

    const saved = await payload.findByID({ collection: 'invitations', id: invitation.id })
    expect((saved.data as { state?: string }).state).toEqual('draft')
    expect(isInvitationPublished(saved as unknown as Record<string, unknown>)).toBe(false)
    // …and it still persisted the actual design.
    expect((saved.data as { pages?: unknown[] }).pages).toHaveLength(1)
  })

  it('cannot unpublish a live invitation with a stale in-memory state', async () => {
    const invitation = await createInvitation()
    // Publish out of band, the way the edit page and the publish endpoint do.
    await payload.update({
      collection: 'invitations',
      id: invitation.id,
      data: { data: projectData({ state: 'production' }) },
      context: { allowInvitationStateChange: true },
    })

    // The editor saves with the `state` it read when it loaded: 'draft'.
    const { status } = await patch(invitation.id, { data: projectData() }, owner)
    expect(status).toEqual(200)

    const saved = await payload.findByID({ collection: 'invitations', id: invitation.id })
    expect((saved.data as { state?: string }).state).toEqual('production')
    expect(isInvitationPublished(saved as unknown as Record<string, unknown>)).toBe(true)
  })

  it('persists data.fontFamilies, which the font plugin injects on save', async () => {
    const invitation = await createInvitation()
    const fontFamilies = [{ name: 'Playfair Display' }]

    await patch(invitation.id, { data: projectData({ fontFamilies }) }, owner)

    const saved = await payload.findByID({ collection: 'invitations', id: invitation.id })
    expect((saved.data as { fontFamilies?: unknown }).fontFamilies).toEqual(fontFamilies)
  })

  it('accepts a save that omits the optional project keys', async () => {
    const invitation = await createInvitation()

    const { status } = await patch(
      invitation.id,
      { data: { dataSources: [], pages: [], symbols: [], styles: [] } },
      owner,
    )
    expect(status).toEqual(200)
  })

  it('persists contentValues, the customer content-field answers', async () => {
    const invitation = await createInvitation()

    const { status } = await patch(
      invitation.id,
      { contentValues: { brideName: 'Ayu', groomName: 'Budi' } },
      owner,
    )
    expect(status).toEqual(200)

    const saved = await payload.findByID({ collection: 'invitations', id: invitation.id })
    expect(saved.contentValues).toEqual({ brideName: 'Ayu', groomName: 'Budi' })
  })

  it('leaves unpassed fields alone rather than wiping them', async () => {
    const invitation = await createInvitation()

    await patch(invitation.id, { contentValues: { a: '1' } }, owner)
    await patch(invitation.id, { data: projectData() }, owner)

    const saved = await payload.findByID({ collection: 'invitations', id: invitation.id })
    expect(saved.contentValues).toEqual({ a: '1' })
    expect(saved.title).toEqual(invitation.title)
  })

  it('rejects an anonymous caller', async () => {
    const invitation = await createInvitation()
    const { status } = await patch(invitation.id, { title: 'Hijacked' })
    expect(status).toEqual(403)
  })

  it('rejects a caller who is not a member of the content team', async () => {
    const invitation = await createInvitation()
    const { status } = await patch(invitation.id, { title: 'Hijacked' }, outsider)
    expect(status).toEqual(403)

    const saved = await payload.findByID({ collection: 'invitations', id: invitation.id })
    expect(saved.title).toEqual(invitation.title)
  })

  it('400s a malformed body rather than 500ing', async () => {
    const invitation = await createInvitation()
    const { status } = await patch(invitation.id, { title: 42 }, owner)
    expect(status).toEqual(400)
  })

  afterAll(async () => {
    await deleteDocs(payload, 'invitations', created)
    await deleteUsers(payload, [owner?.id, outsider?.id].filter(Boolean) as number[])
  })
})
