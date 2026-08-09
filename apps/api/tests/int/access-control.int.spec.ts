import { Payload } from 'payload'
import { describe, it, beforeAll, expect, afterAll } from 'vitest'
import { Invitation, Team, Template, User } from '@/payload-types'
import { ensurePersonalTeam } from '@/utils/ensure-personal-team'
import {
  createTestUser,
  deleteDocs,
  deleteUsers,
  grantTeamSeats,
  initPayload,
  uid,
} from './helpers'

let payload: Payload

/**
 * Covers the team-scoped authorization model: content belongs to a team, and
 * membership — not individual ownership — is what grants access.
 */
describe('Team-scoped access control', () => {
  let owner: User
  let member: User
  let outsider: User
  let admin: User
  let sharedTeam: Team
  let teamTemplate: Template
  let personalInvitation: Invitation

  const createdTemplates: number[] = []
  const createdInvitations: number[] = []
  const createdTeams: number[] = []
  const seatFixtures: { planId: number; subscriptionId: number }[] = []

  beforeAll(async () => {
    payload = await initPayload()
    owner = await createTestUser(payload, { prefix: 'ac-owner', roles: ['user', 'designer'] })
    member = await createTestUser(payload, { prefix: 'ac-member', roles: ['user', 'designer'] })
    outsider = await createTestUser(payload, { prefix: 'ac-out', roles: ['user', 'designer'] })
    admin = await createTestUser(payload, { prefix: 'ac-admin', roles: ['admin'] })

    sharedTeam = await payload.create({
      collection: 'teams',
      data: {
        name: `Shared Team ${uid()}`,
        owner: owner.id,
        members: [
          { member: owner.id, role: ['owner'] },
          { member: member.id, role: ['member'] },
        ],
      },
      overrideAccess: true,
    })
    createdTeams.push(sharedTeam.id)

    // Two members means two seats. Without this the team sits on the default
    // single-seat plan and `member` is unseated — read-only — which would make
    // every write assertion below fail for a reason that has nothing to do with
    // the access rules this spec is about.
    const seats = await grantTeamSeats(payload, sharedTeam.id, 2)
    seatFixtures.push(seats)
  })

  it('defaults new content to the creator personal team', async () => {
    personalInvitation = await payload.create({
      collection: 'invitations',
      data: { title: `Personal Invitation ${uid()}` },
      user: owner,
    })
    createdInvitations.push(personalInvitation.id)

    const personalTeam = await ensurePersonalTeam(payload, owner.id)
    expect((personalInvitation.team as Team)?.id ?? personalInvitation.team).toEqual(
      personalTeam.id,
    )
  })

  it('rejects content planted in a team the user does not belong to', async () => {
    await expect(
      payload.create({
        collection: 'invitations',
        data: { title: `Trespass ${uid()}`, team: sharedTeam.id },
        user: outsider,
        overrideAccess: false,
      }),
    ).rejects.toThrow()
  })

  it('lets a team member read team content', async () => {
    teamTemplate = await payload.create({
      collection: 'templates',
      data: { title: `Team Template ${uid()}`, team: sharedTeam.id },
      user: owner,
    })
    createdTemplates.push(teamTemplate.id)

    const asMember = await payload.find({
      collection: 'templates',
      where: { id: { equals: teamTemplate.id } },
      overrideAccess: false,
      user: member,
    })
    expect(asMember.totalDocs).toEqual(1)
  })

  it('hides team content from a non-member', async () => {
    const asOutsider = await payload.find({
      collection: 'templates',
      where: { id: { equals: teamTemplate.id } },
      overrideAccess: false,
      user: outsider,
    })
    expect(asOutsider.totalDocs).toEqual(0)
  })

  it('hides personal content from everyone else', async () => {
    const asMember = await payload.find({
      collection: 'invitations',
      where: { id: { equals: personalInvitation.id } },
      overrideAccess: false,
      user: member,
    })
    expect(asMember.totalDocs).toEqual(0)
  })

  it('still exposes public templates to non-members', async () => {
    const publicTemplate = await payload.create({
      collection: 'templates',
      data: {
        title: `Public Template ${uid()}`,
        team: sharedTeam.id,
        visibility: 'public',
      },
      user: owner,
    })
    createdTemplates.push(publicTemplate.id)

    const asOutsider = await payload.find({
      collection: 'templates',
      where: { id: { equals: publicTemplate.id } },
      overrideAccess: false,
      user: outsider,
    })
    expect(asOutsider.totalDocs).toEqual(1)
  })

  it('does not leak private invitations through the public exception', async () => {
    // Invitations have no `visibility: public` read path at all.
    const asOutsider = await payload.find({
      collection: 'invitations',
      where: { id: { equals: personalInvitation.id } },
      overrideAccess: false,
      user: outsider,
    })
    expect(asOutsider.totalDocs).toEqual(0)
  })

  it('lets a member update team content but blocks a non-member', async () => {
    const updated = await payload.update({
      collection: 'templates',
      id: teamTemplate.id,
      data: { description: 'Edited by a teammate' },
      overrideAccess: false,
      user: member,
    })
    expect(updated.description).toEqual('Edited by a teammate')

    await expect(
      payload.update({
        collection: 'templates',
        id: teamTemplate.id,
        data: { description: 'Edited by an outsider' },
        overrideAccess: false,
        user: outsider,
      }),
    ).rejects.toThrow()
  })

  it('grants admins access to everything', async () => {
    const asAdmin = await payload.find({
      collection: 'invitations',
      where: { id: { equals: personalInvitation.id } },
      overrideAccess: false,
      user: admin,
    })
    expect(asAdmin.totalDocs).toEqual(1)
  })

  it('blocks anonymous reads', async () => {
    // Access returns `false` for an unauthenticated caller, which Payload
    // surfaces as Forbidden rather than an empty result set.
    await expect(
      payload.find({
        collection: 'invitations',
        where: { id: { equals: personalInvitation.id } },
        overrideAccess: false,
      }),
    ).rejects.toThrow(/Forbidden|not allowed/i)
  })

  afterAll(async () => {
    await deleteDocs(payload, 'templates', createdTemplates)
    await deleteDocs(payload, 'invitations', createdInvitations)
    await deleteDocs(
      payload,
      'subscriptions',
      seatFixtures.map((f) => f.subscriptionId),
    )
    await deleteDocs(payload, 'teams', createdTeams)
    await deleteDocs(payload, 'plans', seatFixtures.map((f) => f.planId))
    await deleteUsers(payload, [owner?.id, member?.id, outsider?.id, admin?.id])
  })
})
