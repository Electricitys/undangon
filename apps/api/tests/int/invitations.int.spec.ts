import { getPayload, Payload } from 'payload'
import config from '@/payload.config'

import { describe, it, beforeAll, expect, afterAll } from 'vitest'
import { Invitation, Tag, User } from '@/payload-types'

let payload: Payload

describe('Invitations Service', () => {
  let invitation: Invitation
  let tag: Tag
  let user: User
  beforeAll(async () => {
    const payloadConfig = await config
    payload = await getPayload({ config: payloadConfig })
    tag = await payload.create({
      collection: 'tags',
      data: {
        name: 'test',
        slug: 'test-invitation',
      },
    })
    user = await payload.create({
      collection: 'users',
      data: {
        email: 'test.invitation@example.com',
        username: 'test.invitation',
        password: 'changeme',
        roles: ['user', 'designer'],
      },
    })
  })

  it('create invitations', async () => {
    invitation = await payload.create({
      collection: 'invitations',
      data: {
        slug: 'test-invitation',
        title: 'Test Invitation',
        tags: [tag.id],
        owner: user.id,
        data: {},
      },
    })
    expect(invitation).toBeDefined()
    expect(invitation.slug).toEqual('test-invitation')
    expect(invitation.title).toEqual('Test Invitation')
  })

  it('fetches invitations', async () => {
    const invitations = await payload.find({
      collection: 'invitations',
      where: {
        or: [{ id: { equals: invitation.id } }],
      },
    })
    expect(invitations).toBeDefined()
    expect(invitations.docs[0]).toBeDefined()
  })

  it('get invitations by id', async () => {
    const invitations = await payload.findByID({
      collection: 'invitations',
      id: invitation.id,
    })
    expect(invitations).toBeDefined()
  })

  it('delete invitation', async () => {
    await payload.delete({
      collection: 'invitations',
      id: invitation.id,
    })
    const invitations = await payload.find({
      collection: 'invitations',
      where: {
        or: [{ id: { equals: invitation.id } }],
      },
    })
    expect(invitations.totalDocs).toEqual(0)
  })

  afterAll(async () => {
    await payload.delete({
      collection: 'tags',
      id: tag.id,
    })
    await payload.delete({
      collection: 'users',
      id: user.id,
    })
  })
})
