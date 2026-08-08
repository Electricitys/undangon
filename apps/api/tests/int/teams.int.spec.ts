import { getPayload, Payload } from 'payload'
import config from '@/payload.config'

import { describe, it, beforeAll, expect, afterAll } from 'vitest'
import { Team, User } from '@/payload-types'
import { ensurePersonalTeam } from '@/utils/ensure-personal-team'

let payload: Payload

describe('Teams Service', () => {
  let team: Team
  let user: User
  let user2: User
  beforeAll(async () => {
    const payloadConfig = await config
    payload = await getPayload({ config: payloadConfig })
    user = await payload.create({
      collection: 'users',
      data: {
        email: 'test.team.user@example.com',
        username: 'test.team.user',
        password: 'changeme',
        roles: ['user', 'designer'],
      },
    })
    user2 = await payload.create({
      collection: 'users',
      data: {
        email: 'test.team.user2.team@example.com',
        username: 'test.team.user2',
        password: 'changeme',
        roles: ['user', 'designer'],
      },
    })
  })

  it('create team', async () => {
    team = await payload.create({
      collection: 'teams',
      data: {
        name: 'Test Team',
        members: [
          {
            member: user.id,
            role: ['owner'],
          },
        ],
      },
    })
    team = await payload.update({
      collection: 'teams',
      id: team.id,
      data: {
        members: [
          {
            member: user.id,
          },
          {
            member: user2.id,
          },
        ],
      },
    })
    expect(team).toBeDefined()
    expect(team.name).toEqual('Test Team')
    const users = team.members?.map((member) => member.member) as User[]
    expect((users.find(({ id }) => id === user?.id) as User).username).toEqual('test.team.user')
  })

  it('fetches teams', async () => {
    const teams = await payload.find({
      collection: 'teams',
      where: {
        or: [{ id: { equals: team.id } }],
      },
    })
    expect(teams).toBeDefined()
    expect(teams.docs[0]).toBeDefined()
  })

  it('get team by id', async () => {
    const teams = await payload.findByID({
      collection: 'teams',
      id: team.id,
    })
    expect(teams).toBeDefined()
  })

  it('delete team', async () => {
    await payload.delete({
      collection: 'teams',
      id: team.id,
    })
    const teams = await payload.find({
      collection: 'teams',
      where: {
        or: [{ id: { equals: team.id } }],
      },
    })
    expect(teams.totalDocs).toEqual(0)
  })

  afterAll(async function () {
    await payload.delete({
      collection: 'users',
      id: user.id,
    })
    await payload.delete({
      collection: 'users',
      id: user2.id,
    })
  })
})

describe('Personal team provisioning', () => {
  let user: User

  const findPersonalTeams = () =>
    payload.find({
      collection: 'teams',
      where: {
        and: [{ isPersonal: { equals: true } }, { owner: { equals: user.id } }],
      },
      sort: 'id',
      depth: 0,
      overrideAccess: true,
    })

  beforeAll(async () => {
    const payloadConfig = await config
    payload = await getPayload({ config: payloadConfig })
    user = await payload.create({
      collection: 'users',
      data: {
        email: 'test.personal.team@example.com',
        username: 'test.personal.team',
        password: 'changeme',
        roles: ['user'],
      },
    })
  })

  it('provisions exactly one personal team on user create', async () => {
    const teams = await findPersonalTeams()
    expect(teams.totalDocs).toEqual(1)
  })

  it('names the personal team after its owner', async () => {
    const teams = await findPersonalTeams()
    // The switcher and `/teams` list personal spaces beside shared ones, so a
    // column of identical "Personal" rows is useless. `name` is unset on this
    // fixture, so the username is the fallback.
    expect(teams.docs[0]?.name).toEqual(`${user.username}'s Space`)
  })

  it('renames a legacy `Personal` team on the next resolve', async () => {
    const before = await findPersonalTeams()
    const id = before.docs[0]!.id

    // Simulate a row provisioned before personal teams were named — the back-fill
    // lives in `ensurePersonalTeam` rather than a migration precisely so accounts
    // like this heal themselves on the next `/teams/mine`.
    await payload.update({
      collection: 'teams',
      id,
      data: { name: 'Personal' },
      overrideAccess: true,
    })

    const resolved = await ensurePersonalTeam(payload, user.id)
    expect(resolved.name).toEqual(`${user.username}'s Space`)
  })

  it('leaves a name the owner chose alone', async () => {
    const before = await findPersonalTeams()
    await payload.update({
      collection: 'teams',
      id: before.docs[0]!.id,
      data: { name: 'My Wedding Stuff' },
      overrideAccess: true,
    })

    // Only the exact legacy string is back-filled; anything else is a decision.
    const resolved = await ensurePersonalTeam(payload, user.id)
    expect(resolved.name).toEqual('My Wedding Stuff')
  })

  it('rejects a second personal team at the database level', async () => {
    await expect(
      payload.create({
        collection: 'teams',
        data: {
          name: 'Personal',
          isPersonal: true,
          owner: user.id,
          members: [{ member: user.id, role: ['owner'] }],
        },
        overrideAccess: true,
      }),
    ).rejects.toThrow()

    const teams = await findPersonalTeams()
    expect(teams.totalDocs).toEqual(1)
  })

  it('creates only one personal team under concurrent calls', async () => {
    // Simulate a pre-existing account: no personal team yet. This is the exact
    // situation that produced duplicates (the create branch runs at request time).
    const existing = await findPersonalTeams()
    await Promise.all(
      existing.docs.map((team) =>
        payload.delete({
          collection: 'teams',
          id: team.id,
          overrideAccess: true,
          context: { allowPersonalTeamDelete: true },
        }),
      ),
    )
    expect((await findPersonalTeams()).totalDocs).toEqual(0)

    const results = await Promise.all(
      Array.from({ length: 10 }, () => ensurePersonalTeam(payload, user.id)),
    )

    const teams = await findPersonalTeams()
    expect(teams.totalDocs).toEqual(1)

    // Every caller must resolve to that same team.
    const ids = new Set(results.map((team) => team.id))
    expect(ids.size).toEqual(1)
    expect(results[0]?.id).toEqual(teams.docs[0]?.id)
  })

  it('is idempotent and always resolves to the oldest personal team', async () => {
    const first = await ensurePersonalTeam(payload, user.id)
    const second = await ensurePersonalTeam(payload, user.id)
    expect(second.id).toEqual(first.id)
    expect((await findPersonalTeams()).totalDocs).toEqual(1)
  })

  afterAll(async function () {
    const teams = await findPersonalTeams()
    await Promise.all(
      teams.docs.map((team) =>
        payload.delete({
          collection: 'teams',
          id: team.id,
          overrideAccess: true,
          context: { allowPersonalTeamDelete: true },
        }),
      ),
    )
    await payload.delete({ collection: 'users', id: user.id })
  })
})
