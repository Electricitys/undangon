import type { Payload, PayloadRequest } from 'payload'
import { describe, it, beforeAll, afterAll, expect } from 'vitest'
import type { Plan, Team, Template, User } from '@/payload-types'
import { createTestUser, deleteDocs, deleteUsers, imageFile, initPayload, uid } from './helpers'
import { ensurePersonalTeam } from '@/utils/ensure-personal-team'
import { licensedTemplateIds, resolveTemplateAccess } from '@/utils/template-access'
import { TemplateListingHandler } from '@/collections/Templates/endpoints/template-listing'
import { TemplatesMarketplaceHandler } from '@/collections/Templates/endpoints/templates-marketplace'
import { TemplateMarketplaceDetailHandler } from '@/collections/Templates/endpoints/template-marketplace-detail'
import { TemplateContentFieldsHandler } from '@/collections/Templates/endpoints/template-content-fields'
import { InvitationFromTemplateHandler } from '@/collections/Invitations/endpoints/invitation-from-template'
import { OrderRequestHandler } from '@/collections/Orders/endpoints/order-request'

let payload: Payload

/**
 * The marketplace's load-bearing guarantee is that a priced template cannot be
 * obtained without paying — which means two doors have to stay shut: the read path
 * (`templates.data` field access) and the use path (`from-template`). Both are
 * asserted here, because either one open makes every paid template free.
 */
describe('Marketplace', () => {
  let designer: User
  let customer: User
  let admin: User
  let designerTeam: Team
  let customerTeam: Team
  let freeTemplate: Template
  let includedTemplate: Template
  let paidTemplate: Template
  let paidPlan: Plan
  let sellerPlan: Plan

  const createdInvitations: number[] = []
  const createdOrders: number[] = []
  const createdLicenses: number[] = []
  const createdSubs: number[] = []
  const createdThumbnails: number[] = []

  const project = {
    title: 'Untitled',
    state: 'production',
    dataSources: [
      {
        id: 'content',
        records: [{ id: 'values', brideName: 'Placeholder' }],
        schema: { brideName: { type: 'string', default: 'Placeholder', control: 'text' } },
      },
    ],
    pages: [{ name: 'Home page' }],
    symbols: [],
    styles: [],
  }

  const listing = async (id: number, body: unknown, user?: User) => {
    const req = {
      payload,
      user,
      routeParams: { id: String(id) },
      json: async () => body,
    } as unknown as PayloadRequest
    const res = await TemplateListingHandler(req)
    return { status: res.status, body: (await res.json()) as Record<string, unknown> }
  }

  const browse = async (query = '') => {
    const req = { payload, url: `http://x/api/templates/marketplace${query}` } as unknown as PayloadRequest
    const res = await TemplatesMarketplaceHandler(req)
    return { status: res.status, body: (await res.json()) as Record<string, any> }
  }

  const detail = async (slug: unknown) => {
    const req = { payload, routeParams: { slug } } as unknown as PayloadRequest
    const res = await TemplateMarketplaceDetailHandler(req)
    return { status: res.status, body: (await res.json()) as Record<string, any> }
  }

  const use = async (body: unknown, user?: User) => {
    const req = { payload, user, json: async () => body } as unknown as PayloadRequest
    const res = await InvitationFromTemplateHandler(req)
    return { status: res.status, body: (await res.json()) as Record<string, any> }
  }

  const order = async (body: unknown, user?: User) => {
    const req = { payload, user, json: async () => body } as unknown as PayloadRequest
    const res = await OrderRequestHandler(req)
    return { status: res.status, body: (await res.json()) as Record<string, any> }
  }

  /**
   * Opens per-item sales for the enclosing `describe`.
   *
   * `MARKETPLACE_PAID_ITEMS` is unset by default, so the suite runs against the
   * shop as it is actually deployed today — closed. The blocks that call this are
   * describing the shop as it behaves *when payouts exist*, and they stay green
   * for a reason: the flag is a switch, not a deletion, and these cases are the
   * contract it flips back to. If they are ever deleted rather than maintained,
   * turning per-item sales on again becomes an unreviewed change.
   *
   * Safe to interleave with the closed-state cases because `paidItemsEnabled()`
   * reads the environment at call time rather than at import.
   */
  const withPaidItemsOpen = () => {
    const previous = process.env.MARKETPLACE_PAID_ITEMS
    beforeAll(() => {
      process.env.MARKETPLACE_PAID_ITEMS = 'on'
    })
    afterAll(() => {
      if (previous === undefined) delete process.env.MARKETPLACE_PAID_ITEMS
      else process.env.MARKETPLACE_PAID_ITEMS = previous
    })
  }

  const makeTemplate = async (extra: Record<string, unknown>) =>
    payload.create({
      collection: 'templates',
      data: {
        title: `MP ${uid()}`,
        description: 'A template with a description, so it can be submitted.',
        visibility: 'public',
        data: { ...project },
        team: designerTeam.id,
        ...extra,
      },
      overrideAccess: true,
      context: { skipQuotaEnforcement: true },
    }) as Promise<Template>

  beforeAll(async () => {
    payload = await initPayload()
    designer = await createTestUser(payload, { prefix: 'mp-designer', roles: ['designer'] })
    customer = await createTestUser(payload, { prefix: 'mp-customer' })
    admin = await createTestUser(payload, { roles: ['admin'], prefix: 'mp-admin' })
    designerTeam = await ensurePersonalTeam(payload, designer.id)
    customerTeam = await ensurePersonalTeam(payload, customer.id)

    // Opt into attribution, so the projection has a designer to name.
    await payload.update({
      collection: 'teams',
      id: designerTeam.id,
      data: { publicProfile: { isPublicDesigner: true, displayName: 'Studio Mawar' } },
      overrideAccess: true,
    })

    paidPlan = await payload.create({
      collection: 'plans',
      data: {
        slug: `mp-plan-${uid()}`,
        name: 'MP Plan',
        priceCents: 100_000,
        features: { marketplaceAccess: true, maxInvitations: null },
      },
    })

    // Selling is a paid entitlement, so the designer's space needs a plan that
    // allows it before any submission test can pass.
    sellerPlan = await payload.create({
      collection: 'plans',
      data: {
        slug: `mp-seller-${uid()}`,
        name: 'MP Seller',
        priceCents: 200_000,
        features: { canSellTemplates: true, maxTemplates: null },
      },
    })
    const sellerSub = await payload.create({
      collection: 'subscriptions',
      data: { team: designerTeam.id, plan: sellerPlan.id, status: 'active' },
    })
    createdSubs.push(sellerSub.id)

    freeTemplate = await makeTemplate({ listing: { model: 'free', status: 'listed' } })
    includedTemplate = await makeTemplate({ listing: { model: 'included', status: 'listed' } })
    paidTemplate = await makeTemplate({
      listing: {
        model: 'exclusive',
        status: 'listed',
        priceCents: 2_500_000,
        currency: 'IDR',
        revenueSharePercent: 30,
      },
    })
  })

  afterAll(async () => {
    await deleteDocs(payload, 'invitations', createdInvitations)
    await deleteDocs(payload, 'media-thumbnails', createdThumbnails)
    await deleteDocs(payload, 'licenses', createdLicenses)
    await deleteDocs(payload, 'orders', createdOrders)
    await deleteDocs(payload, 'subscriptions', createdSubs)
    await deleteDocs(payload, 'plans', [paidPlan?.id, sellerPlan?.id])
    await deleteDocs(payload, 'templates', [
      freeTemplate?.id,
      includedTemplate?.id,
      paidTemplate?.id,
    ])
    await deleteUsers(payload, [designer?.id, customer?.id, admin?.id])
  })

  // --- the read door ------------------------------------------------------
  describe('templates.data field access', () => {
    it('withholds the project JSON of a paid template from a stranger', async () => {
      const found = await payload.find({
        collection: 'templates',
        overrideAccess: false,
        user: customer,
        where: { id: { equals: paidTemplate.id } },
      })

      // The row is readable — that is how the catalog shows a title and a price —
      // but `data` is the product and must not come with it.
      expect(found.totalDocs).toEqual(1)
      expect(found.docs[0]?.data ?? null).toBeNull()
    })

    it('withholds a plan-included template until the plan grants it', async () => {
      const before = await payload.findByID({
        collection: 'templates',
        id: includedTemplate.id,
        overrideAccess: false,
        user: customer,
      })
      expect(before.data ?? null).toBeNull()

      const sub = await payload.create({
        collection: 'subscriptions',
        data: { team: customerTeam.id, plan: paidPlan.id, status: 'active' },
      })
      createdSubs.push(sub.id)

      const after = await payload.findByID({
        collection: 'templates',
        id: includedTemplate.id,
        overrideAccess: false,
        user: customer,
      })
      expect(after.data).toBeTruthy()

      await deleteDocs(payload, 'subscriptions', [sub.id])
      createdSubs.pop()
    })

    it('always serves a free template, and the designer their own', async () => {
      const free = await payload.findByID({
        collection: 'templates',
        id: freeTemplate.id,
        overrideAccess: false,
        user: customer,
      })
      expect(free.data).toBeTruthy()

      const own = await payload.findByID({
        collection: 'templates',
        id: paidTemplate.id,
        overrideAccess: false,
        user: designer,
      })
      expect(own.data).toBeTruthy()
    })
  })

  // --- the use door ------------------------------------------------------
  describe('POST /invitations/from-template', () => {
    it('copies a free template server-side and records the usage', async () => {
      const { status, body } = await use(
        { templateId: freeTemplate.id, title: 'Our Wedding' },
        customer,
      )

      expect(status).toEqual(201)
      expect(body.via).toEqual('free')
      createdInvitations.push(body.id)

      const invitation = await payload.findByID({ collection: 'invitations', id: body.id })
      // A published template's project carries `state: 'production'`; a fresh
      // invitation must never inherit that.
      expect((invitation.data as { state?: string }).state).toEqual('draft')
      // The designer's placeholders are seeded, so the page never renders blank.
      expect(invitation.contentValues).toEqual({ brideName: 'Placeholder' })

      const usages = await payload.find({
        collection: 'template-usages',
        where: { invitation: { equals: body.id } },
      })
      expect(usages.totalDocs).toEqual(1)
      expect(usages.docs[0]?.via).toEqual('free')
      expect(usages.docs[0]?.planSlug).toBeTruthy()
    })

    it('refuses a paid template with 402 and the price to pay', async () => {
      const { status, body } = await use(
        { templateId: paidTemplate.id, title: 'Nope' },
        customer,
      )

      expect(status).toEqual(402)
      const detail = body.errors[0]
      expect(detail.code).toEqual('needs_purchase')
      expect(detail.priceCents).toEqual(2_500_000)
    })

    it('refuses an included template without a plan, then allows it with one', async () => {
      const denied = await use(
        { templateId: includedTemplate.id, title: 'Included' },
        customer,
      )
      expect(denied.status).toEqual(402)
      expect(denied.body.errors[0].code).toEqual('needs_plan')

      const sub = await payload.create({
        collection: 'subscriptions',
        data: { team: customerTeam.id, plan: paidPlan.id, status: 'active' },
      })
      createdSubs.push(sub.id)

      const allowed = await use(
        { templateId: includedTemplate.id, title: 'Included' },
        customer,
      )
      expect(allowed.status).toEqual(201)
      // `via` is the basis of the royalty split, so it must say *plan*, not free.
      expect(allowed.body.via).toEqual('plan')
      createdInvitations.push(allowed.body.id)
    })

    it('allows a paid template once a licence exists, and records via purchase', async () => {
      const licence = await payload.create({
        collection: 'licenses',
        data: {
          team: customerTeam.id,
          template: paidTemplate.id,
          kind: 'purchase',
          status: 'active',
        },
      })
      createdLicenses.push(licence.id)

      const { status, body } = await use(
        { templateId: paidTemplate.id, title: 'Bought It' },
        customer,
      )
      expect(status).toEqual(201)
      expect(body.via).toEqual('purchase')
      createdInvitations.push(body.id)

      const usages = await payload.find({
        collection: 'template-usages',
        where: { invitation: { equals: body.id } },
      })
      expect(usages.docs[0]?.via).toEqual('purchase')
    })

    it('rejects anonymous callers and 404s a private template', async () => {
      expect((await use({ templateId: freeTemplate.id, title: 'x' })).status).toEqual(403)

      const priv = await makeTemplate({ visibility: 'private' })
      const { status } = await use({ templateId: priv.id, title: 'x' }, customer)
      expect(status).toEqual(404)
      await deleteDocs(payload, 'templates', [priv.id])
    })
  })

  // --- listing lifecycle -------------------------------------------------
  describe('PATCH /templates/listing/:id', () => {
    // The lifecycle itself is model-agnostic, but one case below prices a
    // listing, so the whole block runs with the shop open.
    withPaidItemsOpen()

    let draft: Template

    it('refuses to submit an incomplete template, naming what is missing', async () => {
      draft = await makeTemplate({ description: null, visibility: 'private' })

      const { status, body } = await listing(draft.id, { status: 'pending' }, designer)
      expect(status).toEqual(400)
      expect(body.code).toEqual('listing_incomplete')
      // Every problem, not just the first — a designer should fix them in one pass.
      expect((body.errors as any[])[0].problems.length).toBeGreaterThan(1)
    })

    it('refuses a submission from a space whose plan does not allow selling', async () => {
      // The card disables the button, but a disabled button is a hint. Without this
      // the entitlement would be pure decoration.
      const seller = await createTestUser(payload, { prefix: 'mp-nosell', roles: ['designer'] })
      const sellerTeam = await ensurePersonalTeam(payload, seller.id)
      const complete = await payload.create({
        collection: 'templates',
        data: {
          title: `NoSell ${uid()}`,
          description: 'Complete, but the space cannot sell.',
          visibility: 'public',
          team: sellerTeam.id,
        },
        overrideAccess: true,
        context: { skipQuotaEnforcement: true },
      })
      const thumb = await payload.create({
        collection: 'media-thumbnails',
        file: await imageFile(`mp-nosell-${uid()}.png`),
        data: { alt: 'Preview' },
        overrideAccess: true,
      })
      createdThumbnails.push(thumb.id)
      await payload.update({
        collection: 'templates',
        id: complete.id,
        data: { thumbnailAsset: thumb.id },
        overrideAccess: true,
      })

      const { status, body } = await listing(complete.id, { status: 'pending' }, seller)
      expect(status).toEqual(402)
      expect((body.errors as any[])[0].code).toEqual('needs_plan')

      await deleteDocs(payload, 'templates', [complete.id])
      await deleteUsers(payload, [seller.id])
    })

    it('lets the designer submit once it is complete, but not approve', async () => {
      // The editor writes a thumbnail on every save; a template that has never been
      // saved has none, which is one of the things `pending` is validated against.
      const thumbnail = await payload.create({
        collection: 'media-thumbnails',
        file: await imageFile(`mp-thumb-${uid()}.png`),
        data: { alt: 'Preview' },
        overrideAccess: true,
      })
      createdThumbnails.push(thumbnail.id)

      await payload.update({
        collection: 'templates',
        id: draft.id,
        data: {
          description: 'Now it has one.',
          visibility: 'public',
          thumbnailAsset: thumbnail.id,
        },
        overrideAccess: true,
      })

      const submitted = await listing(draft.id, { status: 'pending' }, designer)
      expect(submitted.status).toEqual(200)
      expect((submitted.body.listing as any).status).toEqual('pending')
      expect((submitted.body.listing as any).submittedAt).toBeTruthy()

      // Self-approval is the one thing this endpoint exists to prevent.
      const selfApproved = await listing(draft.id, { status: 'listed' }, designer)
      expect(selfApproved.status).toEqual(400)
    })

    it('ignores admin-only terms sent by a designer', async () => {
      const { body } = await listing(
        draft.id,
        { model: 'included', revenueSharePercent: 0, reviewNote: 'lgtm from me' },
        designer,
      )
      const result = body.listing as any
      expect(result.model).toEqual('included')
      // The deal and the review note are the operator's, not the seller's.
      expect(result.revenueSharePercent).not.toEqual(0)
      expect(result.reviewNote ?? null).toBeNull()
    })

    it('lets an admin approve, and stamps when it went live', async () => {
      const { status, body } = await listing(draft.id, { status: 'listed' }, admin)
      expect(status).toEqual(200)
      expect((body.listing as any).status).toEqual('listed')
      expect((body.listing as any).listedAt).toBeTruthy()
    })

    it('refuses to list an exclusive template with no price', async () => {
      const { status, body } = await listing(
        draft.id,
        { model: 'exclusive', priceCents: 0 },
        admin,
      )
      expect(status).toEqual(400)
      expect(JSON.stringify(body)).toMatch(/needs a price/)
    })

    it('404s a template the caller has nothing to do with', async () => {
      const { status } = await listing(draft.id, { status: 'none' }, customer)
      expect(status).toEqual(404)

      await deleteDocs(payload, 'templates', [draft.id])
    })
  })

  // --- the public shop window -------------------------------------------
  describe('GET /templates/marketplace', () => {
    it('serves listed templates anonymously, without the project JSON', async () => {
      const { status, body } = await browse()
      expect(status).toEqual(200)

      const ids = body.docs.map((d: { id: number }) => d.id)
      expect(ids).toContain(paidTemplate.id)

      const row = body.docs.find((d: { id: number }) => d.id === paidTemplate.id)
      // An **exact** key set, not a subset — this assertion exists so that
      // widening what a stranger can see is a deliberate act with a diff, rather
      // than a field quietly riding along on the next `select`. The four keys
      // beyond the original twelve arrived when the projection became shared
      // across templates, blocks and packs: `kind` discriminates, `role` and
      // `blockCount` are the block/pack equivalents of `category` (null here),
      // and `coverUrl` is the designer-chosen shop image — the same class of
      // public upload path `thumbnailUrl` already was.
      expect(Object.keys(row).sort()).toEqual(
        [
          'blockCount',
          'category',
          'coverUrl',
          'currency',
          'description',
          'designer',
          'id',
          'kind',
          'listedAt',
          'model',
          'priceCents',
          'role',
          'slug',
          'thumbnailUrl',
          'title',
          'updatedAt',
        ].sort(),
      )
      expect(row.data).toBeUndefined()
      expect(row.team).toBeUndefined()
      expect(row.kind).toEqual('template')
      // Block-only and pack-only fields are present but empty on a template.
      expect(row.role).toBeNull()
      expect(row.blockCount).toBeNull()
      expect(row.designer.displayName).toEqual('Studio Mawar')
    })

    it('hides a template that is not listed, or no longer public', async () => {
      const hidden = await makeTemplate({ listing: { model: 'free', status: 'none' } })
      const unpublished = await makeTemplate({
        visibility: 'private',
        listing: { model: 'free', status: 'listed' },
      })

      const { body } = await browse('?limit=48')
      const ids = body.docs.map((d: { id: number }) => d.id)
      expect(ids).not.toContain(hidden.id)
      // Both conditions are required: approving a listing must not expose a
      // template its owner has since unpublished.
      expect(ids).not.toContain(unpublished.id)

      await deleteDocs(payload, 'templates', [hidden.id, unpublished.id])
    })

    it('filters by model and ignores an unknown filter value', async () => {
      const exclusive = await browse('?model=exclusive&limit=48')
      const models = new Set(exclusive.body.docs.map((d: { model: string }) => d.model))
      expect(models).toEqual(new Set(['exclusive']))

      // Garbage is dropped rather than passed to the query layer.
      const bogus = await browse('?model=free-for-me&limit=48')
      expect(bogus.status).toEqual(200)
      expect(bogus.body.docs.length).toBeGreaterThan(0)
    })

    it('caps the page size a caller can ask for', async () => {
      const { body } = await browse('?limit=5000')
      expect(body.limit).toBeLessThanOrEqual(48)
    })

    it('omits attribution for a space that did not opt in', async () => {
      const other = await createTestUser(payload, { prefix: 'mp-anon' })
      const otherTeam = await ensurePersonalTeam(payload, other.id)
      const anon = await payload.create({
        collection: 'templates',
        data: {
          title: `Anon ${uid()}`,
          description: 'No attribution.',
          visibility: 'public',
          team: otherTeam.id,
          listing: { model: 'free', status: 'listed' },
        },
        overrideAccess: true,
        context: { skipQuotaEnforcement: true },
      })

      const { body } = await browse('?limit=48')
      const row = body.docs.find((d: { id: number }) => d.id === anon.id)
      // Personal spaces are named after real people; listing must not publish one.
      expect(row.designer).toBeNull()

      await deleteDocs(payload, 'templates', [anon.id])
      await deleteUsers(payload, [other.id])
    })
  })

  describe('GET /templates/marketplace/:slug', () => {
    it('serves one listing, and never its project JSON', async () => {
      const { status, body } = await detail(paidTemplate.slug)
      expect(status).toEqual(200)
      expect(body.id).toEqual(paidTemplate.id)
      expect(body.data).toBeUndefined()
      expect(body.priceCents).toEqual(2_500_000)
    })

    it('404s an unlisted slug identically to an unknown one', async () => {
      const unlisted = await makeTemplate({ listing: { model: 'free', status: 'none' } })
      const a = await detail(unlisted.slug)
      const b = await detail(`nope-${uid()}`)
      expect(a.status).toEqual(404)
      expect(a.body).toEqual(b.body)
      await deleteDocs(payload, 'templates', [unlisted.id])
    })
  })

  // --- the onboarding form's two halves ------------------------------------
  // The anonymous funnel reads field *declarations* from one endpoint and hands
  // *answers* back to `from-template`. Between them sits the funnel's guarantee:
  // a visitor sees no design, and an invitation stores nothing the template did
  // not declare.
  describe('the anonymous onboarding contract', () => {
    let richTemplate: Template

    const contentFields = async (slug: unknown) => {
      const req = { payload, routeParams: { slug } } as unknown as PayloadRequest
      const res = await TemplateContentFieldsHandler(req)
      return { status: res.status, body: (await res.json()) as Record<string, any> }
    }

    beforeAll(async () => {
      richTemplate = await makeTemplate({
        listing: { model: 'free', status: 'listed' },
        data: {
          ...project,
          dataSources: [
            {
              id: 'content',
              records: [{ id: 'values', brideName: 'Ayu', guestCount: 2 }],
              // `order` is stamped explicitly, as the panel always does — jsonb
              // does not preserve key order, which is the whole reason it exists.
              schema: {
                brideName: {
                  type: 'string',
                  control: 'text',
                  label: 'Bride',
                  group: 'Couple',
                  default: 'Ayu',
                  span: 'half',
                  order: 0,
                },
                guestCount: {
                  type: 'number',
                  control: 'number',
                  label: 'Guests',
                  default: 2,
                  order: 1,
                },
                gallery: {
                  type: 'json',
                  control: 'repeater',
                  label: 'Gallery',
                  order: 2,
                  fields: [
                    { name: 'caption', type: 'string', control: 'text', label: 'Caption' },
                  ],
                },
                __layout: { groups: { Couple: { description: 'Who is getting married' } } },
              },
            },
          ],
        },
      })
    })

    afterAll(async () => {
      await deleteDocs(payload, 'templates', [richTemplate?.id])
    })

    describe('GET /templates/marketplace/:slug/content-fields', () => {
      it('serves the declarations and layout, and never the project JSON', async () => {
        const { status, body } = await contentFields(richTemplate.slug)
        expect(status).toEqual(200)
        expect(body.id).toEqual(richTemplate.id)
        expect(body.model).toEqual('free')
        expect(body.data).toBeUndefined()
        expect(body.fields.map((f: any) => f.name)).toEqual([
          'brideName',
          'guestCount',
          'gallery',
        ])
        expect(body.fields[0]).toMatchObject({ group: 'Couple', span: 'half' })
        expect(body.layout).toEqual({
          groups: { Couple: { description: 'Who is getting married' } },
        })
      })

      it('404s an unlisted slug identically to an unknown one', async () => {
        const unlisted = await makeTemplate({ listing: { model: 'free', status: 'none' } })
        const a = await contentFields(unlisted.slug)
        const b = await contentFields(`nope-${uid()}`)
        expect(a.status).toEqual(404)
        expect(a.body).toEqual(b.body)
        await deleteDocs(payload, 'templates', [unlisted.id])
      })
    })

    describe('POST /invitations/from-template with contentValues', () => {
      it('stores submitted answers, coerced against the declaration', async () => {
        const { status, body } = await use(
          {
            templateId: richTemplate.id,
            title: 'Prefilled',
            contentValues: {
              brideName: 'Sari',
              // The onboarding form is a browser form: numbers arrive as text.
              guestCount: '25',
              gallery: [{ caption: 'Us', stray: 'dropped' }, 'not-a-row'],
              undeclared: 'never stored',
            },
          },
          customer,
        )

        expect(status).toEqual(201)
        createdInvitations.push(body.id)

        const invitation = await payload.findByID({ collection: 'invitations', id: body.id })
        expect(invitation.contentValues).toEqual({
          brideName: 'Sari',
          guestCount: 25,
          gallery: [{ caption: 'Us' }],
        })
      })

      it('falls back to the designer defaults for anything missing or uncoercible', async () => {
        const { status, body } = await use(
          {
            templateId: richTemplate.id,
            title: 'Partial',
            contentValues: { guestCount: 'not a number' },
          },
          customer,
        )

        expect(status).toEqual(201)
        createdInvitations.push(body.id)

        const invitation = await payload.findByID({ collection: 'invitations', id: body.id })
        expect(invitation.contentValues).toMatchObject({
          brideName: 'Ayu',
          guestCount: 2,
        })
      })

      it('behaves exactly as before when contentValues is omitted', async () => {
        const { status, body } = await use(
          { templateId: richTemplate.id, title: 'Defaults' },
          customer,
        )

        expect(status).toEqual(201)
        createdInvitations.push(body.id)

        const invitation = await payload.findByID({ collection: 'invitations', id: body.id })
        expect(invitation.contentValues).toMatchObject({
          brideName: 'Ayu',
          guestCount: 2,
          gallery: [{ caption: '' }],
        })
      })

      it('does not soften the entitlement gate', async () => {
        // A fresh priced row: the suite has already granted this customer a
        // licence for `paidTemplate` and a live subscription, so neither can
        // stand in for "unentitled" here.
        const priced = await makeTemplate({
          listing: { model: 'exclusive', status: 'listed', priceCents: 1_000_000 },
        })

        const { status } = await use(
          {
            templateId: priced.id,
            title: 'Still refused',
            contentValues: { brideName: 'x' },
          },
          customer,
        )
        expect(status).toEqual(402)

        await deleteDocs(payload, 'templates', [priced.id])
      })
    })
  })

  // --- buying ------------------------------------------------------------
  describe('buying a template', () => {
    withPaidItemsOpen()

    it('prices the order from the listing and freezes the split', async () => {
      const { status, body } = await order(
        { type: 'template_purchase', templateId: paidTemplate.id },
        customer,
      )

      expect(status).toEqual(201)
      expect(body.amountCents).toEqual(2_500_000)
      createdOrders.push(body.id)

      const stored = await payload.findByID({ collection: 'orders', id: body.id })
      expect(stored.platformFeeCents).toEqual(750_000)
      expect(stored.sellerNetCents).toEqual(1_750_000)
      // Recorded so a designer's earnings report can attribute the sale.
      expect(stored.sellerTeam).toBeTruthy()
    })

    it('refuses to sell a free or unlisted template', async () => {
      // Clear the open order first — one per team.
      await payload.update({
        collection: 'orders',
        id: createdOrders[createdOrders.length - 1]!,
        data: { status: 'canceled' },
        overrideAccess: true,
      })

      const free = await order(
        { type: 'template_purchase', templateId: freeTemplate.id },
        customer,
      )
      expect(free.status).toEqual(400)
      expect(JSON.stringify(free.body)).toMatch(/does not need buying/)
    })

    it('issues a licence when the order is marked paid', async () => {
      const requested = await order(
        { type: 'template_purchase', templateId: paidTemplate.id },
        customer,
      )
      createdOrders.push(requested.body.id)

      await payload.update({
        collection: 'orders',
        id: requested.body.id,
        data: { status: 'paid' },
        user: admin,
      })

      const licences = await payload.find({
        collection: 'licenses',
        where: {
          and: [
            { team: { equals: customerTeam.id } },
            { template: { equals: paidTemplate.id } },
            { status: { equals: 'active' } },
          ],
        },
      })
      // Idempotent through the unique `licenseKey`: the earlier fixture licence and
      // this purchase must not produce two live rows.
      expect(licences.totalDocs).toEqual(1)
      createdLicenses.push(...licences.docs.map((d) => d.id))
    })
  })

  // --- per-item sales closed (the deployed default) -----------------------
  /**
   * The shop as it actually ships: `MARKETPLACE_PAID_ITEMS` unset, so no new
   * priced listing can be made and no purchase order can be raised.
   *
   * The third case is the one that matters most and the reason the flag gates the
   * *write* paths only. `paidTemplate` is a row that was listed as `exclusive`
   * before the pause; closing the shop must not turn it into a giveaway. If a
   * later refactor "simplifies" `resolveTemplateAccess` by dropping the model it
   * no longer expects to see, this is what fails.
   */
  describe('with per-item sales closed', () => {
    it('refuses to price a listing', async () => {
      const draft = await makeTemplate({ listing: { model: 'free', status: 'none' } })

      const { status, body } = await listing(
        draft.id,
        { model: 'exclusive', priceCents: 2_500_000 },
        designer,
      )
      expect(status).toEqual(400)
      expect(JSON.stringify(body)).toMatch(/not open yet/)

      await deleteDocs(payload, 'templates', [draft.id])
    })

    it('refuses to submit a listing that already carries the priced model, but still lets it be converted or taken down', async () => {
      // Complete enough to pass `listingSubmissionProblems`, or it would be
      // refused for a missing preview and prove nothing about the flag.
      const thumbnail = await payload.create({
        collection: 'media-thumbnails',
        file: await imageFile(`mp-closed-${uid()}.png`),
        data: { alt: 'Preview' },
        overrideAccess: true,
      })
      createdThumbnails.push(thumbnail.id)

      const legacy = await makeTemplate({
        thumbnailAsset: thumbnail.id,
        listing: { model: 'exclusive', priceCents: 2_500_000, status: 'none' },
      })

      // Advertising it is refused...
      const submitted = await listing(legacy.id, { status: 'pending' }, designer)
      expect(submitted.status).toEqual(400)
      expect(JSON.stringify(submitted.body)).toMatch(/not open yet/)

      // ...but the way out stays open, or the pre-deploy cleanup would need the
      // shop reopened to do it.
      const converted = await listing(legacy.id, { model: 'included' }, designer)
      expect(converted.status).toEqual(200)
      expect((converted.body.listing as any).model).toEqual('included')

      await deleteDocs(payload, 'templates', [legacy.id])
    })

    it('refuses a purchase order', async () => {
      const { status, body } = await order(
        { type: 'template_purchase', templateId: paidTemplate.id },
        customer,
      )
      expect(status).toEqual(400)
      expect(JSON.stringify(body)).toMatch(/not sold individually/)
    })

    it('still withholds a legacy exclusive template from a team with no licence', async () => {
      // A fresh account on purpose: `customer` bought this template earlier in the
      // suite, and asserting against a team that already holds the licence would
      // pass no matter what the resolver did.
      const outsider = await createTestUser(payload, { prefix: 'mp-outsider' })
      const outsiderTeam = await ensurePersonalTeam(payload, outsider.id)

      const access = await resolveTemplateAccess(
        payload,
        paidTemplate,
        { id: outsider.id, roles: outsider.roles },
        outsiderTeam.id,
      )
      expect(access.allowed).toBe(false)
      expect(access).toMatchObject({ reason: 'needs_purchase', model: 'exclusive' })

      await deleteUsers(payload, [outsider.id])
    })
  })

  // --- deletability -------------------------------------------------------
  it('lets a used, licensed template be deleted, leaving the ledger behind', async () => {
    // Payload emits `ON DELETE SET NULL` for every relationship, so any *required*
    // one silently makes its parent undeletable — the database refuses to null a
    // NOT NULL column and the delete fails with a raw SQL error. This bit for real:
    // `template-usages` and `licenses` both pointed at `templates` that way, so an
    // operator could never remove a template anyone had used, and a user with a
    // single order could never be deleted at all (their personal team is cascaded).
    const doomed = await makeTemplate({ listing: { model: 'free', status: 'listed' } })

    const created = await use({ templateId: doomed.id, title: 'Doomed Wedding' }, customer)
    expect(created.status).toEqual(201)
    createdInvitations.push(created.body.id)

    const licence = await payload.create({
      collection: 'licenses',
      data: { team: customerTeam.id, template: doomed.id, kind: 'grant', status: 'active' },
    })
    createdLicenses.push(licence.id)

    await payload.delete({ collection: 'templates', id: doomed.id, overrideAccess: true })

    const gone = await payload.find({
      collection: 'templates',
      where: { id: { equals: doomed.id } },
      overrideAccess: true,
    })
    expect(gone.totalDocs).toEqual(0)

    // The royalty evidence survives the thing it referenced — that is the point of
    // a ledger, and why these references are nullable rather than required.
    const usages = await payload.find({
      collection: 'template-usages',
      where: { invitation: { equals: created.body.id } },
      overrideAccess: true,
    })
    expect(usages.totalDocs).toEqual(1)
    expect(usages.docs[0]?.via).toEqual('free')

    // The licence survives too, and grants nothing.
    //
    // Note what is *not* asserted: that `licenseKey` was cleared. It was not —
    // `ON DELETE SET NULL` is a database action, so it bypasses the `beforeChange`
    // hook that derives the key, leaving a stale `team:<t>:template:<x>` behind.
    // Harmless, because `licensedTemplateIds` reads the *relationship* and skips a
    // row whose template is null, and Postgres never reuses a serial id. Asserting
    // the entitlement rather than the artifact is the point: the guarantee is "grants
    // nothing", not "the string is empty".
    const orphaned = await payload.findByID({ collection: 'licenses', id: licence.id })
    expect(orphaned.template ?? null).toBeNull()

    const granted = await licensedTemplateIds(payload, customerTeam.id)
    expect(granted.has(doomed.id)).toBe(false)
  })

  it('lets a team with billing history be deleted', async () => {
    const doomedUser = await createTestUser(payload, { prefix: 'mp-doomed' })
    const doomedTeam = await ensurePersonalTeam(payload, doomedUser.id)

    await payload.create({
      collection: 'orders',
      data: {
        type: 'subscription',
        team: doomedTeam.id,
        plan: paidPlan.id,
        amountCents: 1000,
        status: 'pending',
      },
    })
    await payload.create({
      collection: 'subscriptions',
      data: { team: doomedTeam.id, plan: paidPlan.id, status: 'active' },
    })

    // Deleting the user cascades to their personal team (Users.afterDelete), which
    // is exactly the path that used to fail once any billing row existed.
    await payload.delete({ collection: 'users', id: doomedUser.id, overrideAccess: true })

    const teams = await payload.find({
      collection: 'teams',
      where: { id: { equals: doomedTeam.id } },
      overrideAccess: true,
    })
    expect(teams.totalDocs).toEqual(0)
  })

  // --- the resolver itself ----------------------------------------------
  it('resolves access consistently for the designer, an admin and a stranger', async () => {
    const asDesigner = await resolveTemplateAccess(
      payload,
      paidTemplate,
      designer,
      designerTeam.id,
    )
    expect(asDesigner).toEqual({ allowed: true, via: 'free' })

    const asAdmin = await resolveTemplateAccess(payload, paidTemplate, admin, customerTeam.id)
    expect(asAdmin.allowed).toBe(true)

    const stranger = await createTestUser(payload, { prefix: 'mp-stranger' })
    const strangerTeam = await ensurePersonalTeam(payload, stranger.id)
    const asStranger = await resolveTemplateAccess(
      payload,
      paidTemplate,
      stranger,
      strangerTeam.id,
    )
    expect(asStranger).toEqual({
      allowed: false,
      reason: 'needs_purchase',
      model: 'exclusive',
    })
    await deleteUsers(payload, [stranger.id])
  })
})
