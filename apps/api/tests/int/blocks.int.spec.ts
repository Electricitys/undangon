import { Payload } from 'payload'
import { describe, it, beforeAll, afterAll, expect } from 'vitest'
import { Block, Team, User } from '@/payload-types'
import {
  createTestUser,
  deleteDocs,
  deleteUsers,
  grantTeamPlan,
  initPayload,
  uid,
} from './helpers'
import {
  assertValidFragment,
  BLOCK_FRAGMENT_VERSION,
  type BlockFragment,
} from '@repo/editor/blocks'
import { resolveBlockAccess } from '@/utils/block-access'
import { SEED_BLOCKS } from '@/seeds/blocks'

let payload: Payload

/** A fragment shaped the way `serializeBlock` emits one. */
const fragment = (label = 'Cover') => ({
  version: BLOCK_FRAGMENT_VERSION,
  components: [
    {
      tagName: 'section',
      classes: ['blk-1-0'],
      components: [
        { tagName: 'h1', type: 'text', components: [{ type: 'textnode', content: label }] },
      ],
    },
  ],
  styles: [{ selectors: [], selectorsAdd: '.blk-1-0', style: { padding: '48px' } }],
  fontFamilies: [],
  assets: [],
})

const personalTeamOf = async (userId: number): Promise<Team> => {
  const found = await payload.find({
    collection: 'teams',
    where: { personalKey: { equals: `personal:${userId}` } },
    limit: 1,
    overrideAccess: true,
  })
  return found.docs[0] as Team
}

/**
 * `blocks` — the collection, its access, its quota and **the field gate on
 * `content`**.
 *
 * The gate is the load-bearing assertion here. Collection access lets any signed-in
 * user read a public block row, which is the shop window; if `content` came with
 * it, every priced block in the marketplace would be free to anyone with an
 * account. Both directions are asserted — a stranger gets `undefined`, the owner
 * and an entitled team get the fragment — because the dangerous failure is not a
 * leak but a *false negative* that silently breaks a paying customer's editor.
 */
describe('Blocks', () => {
  let designer: User
  let stranger: User
  let designerTeam: Team
  let strangerTeam: Team

  const blocks: number[] = []
  const plans: number[] = []
  const subscriptions: number[] = []
  const licenses: number[] = []

  beforeAll(async () => {
    payload = await initPayload()
    designer = await createTestUser(payload, { prefix: 'blk-des', roles: ['designer'] })
    stranger = await createTestUser(payload, { prefix: 'blk-str', roles: ['user'] })
    designerTeam = await personalTeamOf(designer.id)
    strangerTeam = await personalTeamOf(stranger.id)
  })

  afterAll(async () => {
    await deleteDocs(payload, 'licenses', licenses)
    await deleteDocs(payload, 'blocks', blocks)
    await deleteDocs(payload, 'subscriptions', subscriptions)
    await deleteDocs(payload, 'plans', plans)
    await deleteUsers(payload, [designer?.id, stranger?.id])
  })

  const makeBlock = async (
    overrides: Partial<Record<string, unknown>> = {},
    user: User = designer,
  ): Promise<Block> => {
    const block = (await payload.create({
      collection: 'blocks',
      data: {
        title: `Block ${uid()}`,
        role: 'cover',
        content: fragment(),
        ...overrides,
      },
      user,
      overrideAccess: false,
    })) as Block
    blocks.push(block.id)
    return block
  }

  // --- shape -------------------------------------------------------------
  it('derives a slug, defaults to private and free, and attaches the personal team', async () => {
    const block = await makeBlock()

    expect(block.slug).toBeTruthy()
    expect(block.visibility).toBe('private')
    expect(block.listing?.status).toBe('none')
    expect(block.listing?.model).toBe('free')
    expect(typeof block.team === 'object' ? block.team?.id : block.team).toBe(
      designerTeam.id,
    )
  })

  it('rejects a fragment the JSON schema does not allow', async () => {
    await expect(
      payload.create({
        collection: 'blocks',
        data: {
          title: `Bad ${uid()}`,
          // `additionalProperties: false` — a stray key is a stripped key
          // elsewhere in this codebase, and a rejected one here.
          content: { ...fragment(), somethingElse: true } as never,
        },
        user: designer,
        overrideAccess: false,
      }),
    ).rejects.toThrow()
  })

  // --- collection access -------------------------------------------------
  it("hides another team's private block entirely", async () => {
    const block = await makeBlock()

    const found = await payload.find({
      collection: 'blocks',
      where: { id: { equals: block.id } },
      user: stranger,
      overrideAccess: false,
    })

    expect(found.docs).toHaveLength(0)
  })

  it('shows a public block to any signed-in user', async () => {
    const block = await makeBlock({ visibility: 'public' })

    const found = await payload.find({
      collection: 'blocks',
      where: { id: { equals: block.id } },
      user: stranger,
      overrideAccess: false,
    })

    expect(found.docs).toHaveLength(1)
  })

  it("refuses a write to another team's block", async () => {
    const block = await makeBlock({ visibility: 'public' })

    await expect(
      payload.update({
        collection: 'blocks',
        id: block.id,
        data: { title: 'Stolen' },
        user: stranger,
        overrideAccess: false,
      }),
    ).rejects.toThrow()
  })

  // --- the field gate ----------------------------------------------------
  it('serves the fragment of a free block to anyone who can see it', async () => {
    const block = await makeBlock({ visibility: 'public' })

    const read = (await payload.findByID({
      collection: 'blocks',
      id: block.id,
      user: stranger,
      overrideAccess: false,
    })) as Block

    expect(read.content).toBeTruthy()
  })

  it('withholds the fragment of a priced block from a stranger — on findByID and on find', async () => {
    const block = await makeBlock({
      visibility: 'public',
      listing: { status: 'listed', model: 'exclusive', priceCents: 2_500_000 },
    })

    const one = (await payload.findByID({
      collection: 'blocks',
      id: block.id,
      user: stranger,
      overrideAccess: false,
    })) as Block
    expect(one.content).toBeUndefined()
    // Everything a shop window needs is still there.
    expect(one.title).toBeTruthy()
    expect(one.listing?.priceCents).toBe(2_500_000)

    // The list path runs the gate once per row, and is the one that would leak
    // a whole catalogue at a time.
    const many = await payload.find({
      collection: 'blocks',
      where: { id: { equals: block.id } },
      user: stranger,
      overrideAccess: false,
    })
    expect((many.docs[0] as Block).content).toBeUndefined()
  })

  it('serves a priced block’s fragment to its own team', async () => {
    const block = await makeBlock({
      visibility: 'public',
      listing: { status: 'listed', model: 'exclusive', priceCents: 2_500_000 },
    })

    const read = (await payload.findByID({
      collection: 'blocks',
      id: block.id,
      user: designer,
      overrideAccess: false,
    })) as Block

    expect(read.content).toBeTruthy()
  })

  it('serves a priced block’s fragment to a team holding a licence', async () => {
    const block = await makeBlock({
      visibility: 'public',
      listing: { status: 'listed', model: 'exclusive', priceCents: 2_500_000 },
    })

    const licence = await payload.create({
      collection: 'licenses',
      data: {
        team: strangerTeam.id,
        block: block.id,
        kind: 'purchase',
        status: 'active',
      },
      overrideAccess: true,
    })
    licenses.push(licence.id)

    const read = (await payload.findByID({
      collection: 'blocks',
      id: block.id,
      user: stranger,
      overrideAccess: false,
    })) as Block

    expect(read.content).toBeTruthy()
  })

  it('serves an `included` block only to a team whose plan unlocks the marketplace', async () => {
    const block = await makeBlock({
      visibility: 'public',
      listing: { status: 'listed', model: 'included' },
    })

    const locked = (await payload.findByID({
      collection: 'blocks',
      id: block.id,
      user: stranger,
      overrideAccess: false,
    })) as Block
    expect(locked.content).toBeUndefined()

    const granted = await grantTeamPlan(payload, strangerTeam.id, {
      marketplaceAccess: true,
    })
    plans.push(granted.planId)
    subscriptions.push(granted.subscriptionId)

    const unlocked = (await payload.findByID({
      collection: 'blocks',
      id: block.id,
      user: stranger,
      overrideAccess: false,
    })) as Block
    expect(unlocked.content).toBeTruthy()
  })

  // --- quota -------------------------------------------------------------
  it('caps saved blocks at the plan limit', async () => {
    const capped = await createTestUser(payload, { prefix: 'blk-cap', roles: ['user'] })
    const team = await personalTeamOf(capped.id)
    const granted = await grantTeamPlan(payload, team.id, { maxBlocks: 1 })
    plans.push(granted.planId)
    subscriptions.push(granted.subscriptionId)

    const first = await makeBlock({}, capped)
    expect(first.id).toBeTruthy()

    await expect(makeBlock({}, capped)).rejects.toThrow(/1 saved blocks/)

    await deleteUsers(payload, [capped.id])
  })

  /**
   * The starter fragments, and the one claim that is easy to get wrong about them.
   *
   * They belong to the seeded admin's personal team, and the whole design rests on that
   * *not* mattering: a `free` listing resolves for everybody. Three keys carry it —
   * `visibility: 'public'`, `listing.status: 'listed'`, `listing.model: 'free'` — and
   * dropping any one makes them invisible or unusable outside the admin's own panel,
   * silently, on a fresh install.
   */
  describe('the seeded starter fragments', () => {
    it('ships fragments the save path would also accept', () => {
      // Run here as well as in the seed, so a malformed one fails a test rather than
      // somebody's boot — `assertValidFragment` is the same gate the endpoint uses.
      expect(SEED_BLOCKS.length).toBeGreaterThan(0)
      for (const block of SEED_BLOCKS) {
        expect(() => assertValidFragment(block.fragment)).not.toThrow()
      }
    })

    it('contains no repeat, because a fragment carrying one cannot be saved at all', () => {
      const types = JSON.stringify(SEED_BLOCKS)
      expect(types).not.toContain('data-collection')
    })

    it('is usable by a team that does not own it', async () => {
      const seeded = await payload.create({
        collection: 'blocks',
        data: {
          title: 'Seeded shape',
          slug: `seed-shape-${uid()}`,
          role: 'hero',
          visibility: 'public',
          listing: { status: 'listed', model: 'free' },
          owner: designer.id,
          team: designerTeam.id,
          content: SEED_BLOCKS[0]!.fragment as never,
        },
        overrideAccess: true,
      })
      blocks.push(seeded.id)

      const access = await resolveBlockAccess(
        payload,
        seeded as Block,
        { id: stranger.id, roles: stranger.roles },
        strangerTeam.id,
      )

      expect(access.allowed).toBe(true)
      // `free`, not `plan` or `purchase` — nobody has to own or buy anything.
      expect(access.allowed && access.via).toBe('free')
    })

    it('stops being usable the moment the listing model changes', async () => {
      // The fence under the claim above: it is `free` that carries it, not publicity.
      const priced = await payload.create({
        collection: 'blocks',
        data: {
          title: 'Priced shape',
          slug: `seed-priced-${uid()}`,
          role: 'hero',
          visibility: 'public',
          listing: { status: 'listed', model: 'exclusive', priceCents: 5000 },
          owner: designer.id,
          team: designerTeam.id,
          content: SEED_BLOCKS[0]!.fragment as never,
        },
        overrideAccess: true,
      })
      blocks.push(priced.id)

      const access = await resolveBlockAccess(
        payload,
        priced as Block,
        { id: stranger.id, roles: stranger.roles },
        strangerTeam.id,
      )

      expect(access.allowed).toBe(false)
    })
  })
})
