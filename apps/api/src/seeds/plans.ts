import type { Payload } from 'payload'
import type { Plan } from '@/payload-types'
import { FREE_FALLBACK } from '@/collections/Plans/features'

type SeedPlan = Pick<
  Plan,
  | 'name'
  | 'slug'
  | 'tagline'
  | 'description'
  | 'kind'
  | 'audience'
  | 'interval'
  | 'priceCents'
  | 'currency'
  | 'features'
  | 'isActive'
  | 'isPublic'
  | 'isDefault'
  | 'sortOrder'
  | 'badge'
  | 'seatPriceCents'
> & { marketingFeatures: { label: string }[] }

/**
 * The starting price list.
 *
 * **Every bullet below corresponds to something the code enforces.** The
 * hardcoded marketing tiers this replaces promised custom domains, RSVP, a
 * guestbook and timed hosting — none of which exist — which is exactly the
 * failure mode the project rule about public pages guards against. When one of
 * those features ships, add the bullet then.
 *
 * Prices are in minor units. IDR has no circulating subunit, but the column is
 * `priceCents` platform-wide, so 49.000 rupiah is stored as 4_900_000.
 *
 * ## Two columns, read one
 *
 * `kind` is enforced — a personal space may hold only an `individual` plan and a
 * shared team only a `team` one. `audience` is presentation: `customer` is the
 * event side, `designer` and `team` together are the business side. They are not
 * the same axis, and Profesional is why: it is pitched at designers, grants one
 * seat, and is bought on a personal space.
 *
 * **Selling is not a team feature.** `canSellTemplates` lives on Profesional, an
 * individual tier, because a solo designer selling a template is the commonest
 * creator there is — Canva Pro, Figma Professional and Webflow's Freelancer plan
 * all work that way. Gating it behind a shared space would mean buying colleagues
 * you do not have in order to sell.
 *
 * **Both terms are sold on the business side, and yearly is the cheaper one.**
 * Each business tier exists twice — a `yearly` row and a `monthly` sibling with
 * the same `name` and the same `features`, differing only in term and price. The
 * monthly rows are the lower entry price; nothing about the billing rails changed
 * to make them possible.
 *
 * That last point is the whole reason for the ~17% gap. There is no payment
 * gateway and no scheduler, so **a monthly term does not auto-renew**: it is
 * twelve bank transfers by the customer and twelve confirmations by an operator
 * every year, and a missed one silently drops a paying team to the free tier
 * through lazy expiry. Yearly is priced at ten months (Rp 1.490.000 against
 * Rp 1.788.000 annualised; Rp 3.990.000 against Rp 4.788.000) because it is one
 * transfer instead of twelve — the discount buys away an operational risk rather
 * than merely rewarding commitment, and yearly stays the recommended term.
 * → `docs/decisions/0021-monthly-terms-on-manual-billing.md`
 *
 * The two rows are paired by `name`, not by a column: `/pricing` finds a yearly
 * plan's monthly sibling by matching names within an audience group to compute
 * the advertised saving. A rename only costs the saving label, never a price.
 */
export const seedPlans = (): SeedPlan[] => [
  {
    name: 'Free',
    slug: 'free',
    tagline: 'Bikin undangan cepat & simpel.',
    description:
      'Everything you need to publish a real invitation, with an Undangon badge on the page.',
    kind: 'individual',
    audience: 'customer',
    interval: 'free',
    priceCents: 0,
    currency: 'IDR',
    seatPriceCents: null, // single-seat tier — seats are not purchasable here
    // Spread rather than retyped: `FREE_FALLBACK` is what the code falls back to
    // when no default plan exists, so the seeded free tier and that floor must be
    // the same numbers or `/billing` would report different limits depending on
    // whether the plans table happened to be populated — with ONE deliberate
    // divergence, dated below.
    //
    // `marketplaceAccess: true` is the v1 launch offer (2026-09-01): every
    // `included` template in the catalog is usable on the free tier, so the
    // anonymous onboarding funnel never dead-ends a new user on the template
    // they just filled a form for. To end the offer, an operator unchecks
    // Marketplace access on the live Free plan row in Payload admin — lazy
    // entitlement resolution makes that immediate, and `ensureSeedPlan` never
    // rewrites an existing row, so no deploy can silently re-open it. The
    // FALLBACK keeps `false`: it only applies when the plans table is empty,
    // and a floor should stay a floor.
    features: { ...FREE_FALLBACK, marketplaceAccess: true },
    marketingFeatures: [
      { label: '3 undangan aktif' },
      // "Semua template" is the launch offer above, not the durable free tier —
      // if the offer ends, this label must shrink with it (never over-promise).
      { label: 'Semua template di katalog — promo peluncuran' },
      { label: '50 MB penyimpanan aset' },
      { label: 'Publikasi & bagikan lewat link' },
      // Deliberately **not** the word "RSVP". The free tier has no saved guest list
      // (`maxGuests: 0`), so it gets no codes, no seats, no party-size limits, no
      // check-in QR and no attendance total to cater against — all of which is what
      // a host means by RSVP.
      //
      // What it does have, since the RSVP block gained a code-less mode, is a form
      // that collects a *self-declared* answer: a name somebody typed and Hadir or
      // Tidak Hadir, stored beside the wishes and never counted. Saying so is the
      // honest version; calling it RSVP would be the exact over-promise the note
      // above this list is about.
      { label: 'Konfirmasi kehadiran sederhana (tanpa daftar tamu)' },
      { label: 'Kirim undangan personal via WhatsApp (tanpa batas)' },
      { label: 'Badge Undangon di halaman' },
    ],
    isActive: true,
    isPublic: true,
    isDefault: true,
    sortOrder: 0,
    badge: null,
  },
  {
    name: 'Personal',
    slug: 'personal',
    tagline: 'Sekali bayar, bebas drama.',
    description:
      'For one event you want to get right. Paid once, active for a year from the day it is confirmed.',
    kind: 'individual',
    audience: 'customer',
    interval: 'one_time',
    priceCents: 4_900_000,
    currency: 'IDR',
    seatPriceCents: null, // single-seat tier — seats are not purchasable here
    features: {
      maxInvitations: 10,
      maxTemplates: 10,
      maxBlocks: 50,
      storageMb: 1024,
      seats: 1,
      removeWatermark: true,
      maxGuests: 300,
      // Check-in is what Premium is for — see the note there.
      guestCheckin: false,
      marketplaceAccess: true,
      canSellTemplates: false,
    },
    marketingFeatures: [
      { label: '10 undangan aktif' },
      { label: 'Tanpa badge Undangon' },
      { label: '300 tamu per undangan, dengan link & RSVP personal' },
      { label: '1 GB penyimpanan aset' },
      { label: 'Akses template & blok premium di marketplace' },
      { label: 'Aktif 1 tahun sejak pembayaran dikonfirmasi' },
    ],
    isActive: true,
    isPublic: true,
    isDefault: false,
    sortOrder: 1,
    badge: 'Most Popular',
  },
  {
    name: 'Premium',
    slug: 'premium',
    tagline: 'Buat hari besar, tanpa kompromi.',
    description:
      'The whole event: unlimited guests, QR check-in at the door, and no badge. Paid once.',
    kind: 'individual',
    audience: 'customer',
    interval: 'one_time',
    priceCents: 12_900_000,
    currency: 'IDR',
    seatPriceCents: null, // single-seat tier — seats are not purchasable here
    features: {
      maxInvitations: 25,
      maxTemplates: 25,
      maxBlocks: 100,
      storageMb: 5120,
      seats: 1,
      removeWatermark: true,
      maxGuests: null,
      // Check-in lives here rather than on a business tier. It needs someone at
      // the door, but that someone is a relative with a phone, not a colleague on
      // a seat — it is an event-day feature, and the event is what this tier is.
      guestCheckin: true,
      marketplaceAccess: true,
      canSellTemplates: false,
    },
    marketingFeatures: [
      { label: '25 undangan aktif' },
      { label: 'Tamu tanpa batas, dengan link & RSVP personal' },
      { label: 'Check-in QR di lokasi acara' },
      { label: '5 GB penyimpanan aset' },
      { label: 'Tanpa badge Undangon' },
      { label: 'Akses template & blok premium di marketplace' },
      { label: 'Aktif 1 tahun sejak pembayaran dikonfirmasi' },
    ],
    isActive: true,
    isPublic: true,
    isDefault: false,
    sortOrder: 2,
    badge: null,
  },
  {
    name: 'Profesional',
    slug: 'profesional',
    tagline: 'Buat banyak, bagikan ke mana-mana.',
    description:
      'For one designer making this a living: unlimited work and the right to list on the marketplace.',
    // `individual`, deliberately. Selling is not a team feature — a solo designer
    // must not have to buy colleagues in order to list a template.
    kind: 'individual',
    audience: 'designer',
    interval: 'yearly',
    priceCents: 149_000_000,
    currency: 'IDR',
    seatPriceCents: null, // one seat by definition; a second person means Agency
    features: {
      maxInvitations: null,
      maxTemplates: null,
      maxBlocks: null,
      storageMb: 10240,
      seats: 1,
      removeWatermark: true,
      maxGuests: null,
      guestCheckin: true,
      marketplaceAccess: true,
      canSellTemplates: true,
    },
    marketingFeatures: [
      { label: 'Undangan & template tanpa batas' },
      // "Daftarkan", not "Jual". `canSellTemplates` still grants exactly what it
      // always did — the right to list — but per-item sales are closed until
      // payouts exist, so a label promising a sale would be selling a plan on a
      // transaction that cannot complete. Restore "Jual" when the flag flips.
      { label: 'Daftarkan template & blok di marketplace' },
      { label: 'Tamu tanpa batas, dengan link & RSVP personal' },
      { label: 'Check-in QR di lokasi acara' },
      { label: '10 GB penyimpanan aset' },
      { label: 'Tanpa badge Undangon' },
    ],
    isActive: true,
    isPublic: true,
    isDefault: false,
    sortOrder: 3,
    badge: 'Most Popular',
  },
  {
    name: 'Agency',
    slug: 'agency',
    tagline: 'Satu ruang kerja, satu tagihan.',
    description:
      'A shared space for a team that does this together: five seats, one bill, everything Profesional has.',
    kind: 'team',
    audience: 'team',
    interval: 'yearly',
    priceCents: 399_000_000,
    currency: 'IDR',
    // Rp 590.000 per extra member per year. Only the team tiers set this — an
    // empty seat price is what keeps every individual tier single-seat.
    seatPriceCents: 59_000_000,
    features: {
      maxInvitations: null,
      maxTemplates: null,
      maxBlocks: null,
      storageMb: 51200,
      seats: 5,
      removeWatermark: true,
      maxGuests: null,
      guestCheckin: true,
      marketplaceAccess: true,
      canSellTemplates: true,
    },
    marketingFeatures: [
      { label: '5 anggota dalam satu ruang kerja' },
      { label: 'Tambah anggota kapan saja' },
      { label: 'Undangan & template tanpa batas' },
      // "Daftarkan", not "Jual". `canSellTemplates` still grants exactly what it
      // always did — the right to list — but per-item sales are closed until
      // payouts exist, so a label promising a sale would be selling a plan on a
      // transaction that cannot complete. Restore "Jual" when the flag flips.
      { label: 'Daftarkan template & blok di marketplace' },
      { label: 'Check-in QR di lokasi acara' },
      { label: '50 GB penyimpanan aset' },
    ],
    isActive: true,
    isPublic: true,
    isDefault: false,
    sortOrder: 4,
    badge: null,
  },
  {
    name: 'Enterprise',
    slug: 'enterprise',
    tagline: 'Sesuai kebutuhan organisasi Anda.',
    description:
      'For an organisation with its own numbers. Limits, seats and price are agreed rather than listed.',
    kind: 'team',
    audience: 'team',
    interval: 'yearly',
    // Zero means "Custom" on the pricing page, not free. `upgrade-flow` already
    // filters to `priceCents > 0`, so this cannot be self-served — which is
    // correct: the whole tier is a conversation, and an operator grants it.
    // Distinguished from the free tier by `isDefault`.
    priceCents: 0,
    currency: 'IDR',
    seatPriceCents: null, // negotiated, not listed
    features: {
      maxInvitations: null,
      maxTemplates: null,
      maxBlocks: null,
      storageMb: null,
      seats: 25,
      removeWatermark: true,
      maxGuests: null,
      guestCheckin: true,
      marketplaceAccess: true,
      canSellTemplates: true,
    },
    marketingFeatures: [
      { label: 'Mulai dari 25 anggota' },
      { label: 'Penyimpanan tanpa batas' },
      { label: 'Semua fitur Agency' },
      { label: 'Dukungan & penagihan khusus' },
    ],
    isActive: true,
    isPublic: true,
    isDefault: false,
    sortOrder: 5,
    badge: null,
  },
  /*
   * The monthly siblings.
   *
   * Same `name`, same `features`, same audience as their yearly rows — only the
   * term and the price differ, which is what lets `/pricing` pair them and quote
   * a saving. Listed last so `sortOrder` matches the order of this array; the
   * pricing page renders a custom tier after every real one, so Enterprise still
   * closes the monthly column despite sorting ahead of these two.
   *
   * Read the note at the top of this file before changing a price here: the gap
   * between these and the yearly rows is paying for eleven transfers nobody has
   * to chase.
   */
  {
    name: 'Profesional',
    slug: 'profesional-monthly',
    tagline: 'Buat banyak, bagikan ke mana-mana.',
    description:
      'Profesional on a monthly term. Same limits as the yearly plan, confirmed one month at a time.',
    kind: 'individual',
    audience: 'designer',
    interval: 'monthly',
    // Rp 149.000 per month. Twelve of these is Rp 1.788.000 against the yearly
    // Rp 1.490.000 — see the term note at the top of this file.
    priceCents: 14_900_000,
    currency: 'IDR',
    seatPriceCents: null, // one seat by definition; a second person means Agency
    features: {
      maxInvitations: null,
      maxTemplates: null,
      maxBlocks: null,
      storageMb: 10240,
      seats: 1,
      removeWatermark: true,
      maxGuests: null,
      guestCheckin: true,
      marketplaceAccess: true,
      canSellTemplates: true,
    },
    marketingFeatures: [
      { label: 'Undangan & template tanpa batas' },
      // "Daftarkan", not "Jual" — same reason as the yearly row: per-item sales
      // are closed until payouts exist, so the plan may only promise the listing.
      { label: 'Daftarkan template & blok di marketplace' },
      { label: 'Tamu tanpa batas, dengan link & RSVP personal' },
      { label: 'Check-in QR di lokasi acara' },
      { label: '10 GB penyimpanan aset' },
      { label: 'Tanpa badge Undangon' },
    ],
    isActive: true,
    isPublic: true,
    isDefault: false,
    sortOrder: 6,
    // The badge belongs to the tier, not the term, so both Profesional rows carry
    // it — otherwise the monthly column would render with nothing highlighted.
    badge: 'Most Popular',
  },
  {
    name: 'Agency',
    slug: 'agency-monthly',
    tagline: 'Satu ruang kerja, satu tagihan.',
    description:
      'Agency on a monthly term. Five seats and one bill, confirmed one month at a time.',
    kind: 'team',
    audience: 'team',
    interval: 'monthly',
    // Rp 399.000 per month against the yearly Rp 3.990.000.
    priceCents: 39_900_000,
    currency: 'IDR',
    // Rp 59.000 per extra member per month, the monthly form of the yearly
    // Rp 590.000. **Required, not optional:** an empty seat price is what makes a
    // tier single-seat — `buy-seats-dialog` hides the control and the `seat_addon`
    // branch of `POST /orders/request` refuses — so leaving it null would ship a
    // five-seat team plan that can never grow.
    seatPriceCents: 5_900_000,
    features: {
      maxInvitations: null,
      maxTemplates: null,
      maxBlocks: null,
      storageMb: 51200,
      seats: 5,
      removeWatermark: true,
      maxGuests: null,
      guestCheckin: true,
      marketplaceAccess: true,
      canSellTemplates: true,
    },
    marketingFeatures: [
      { label: '5 anggota dalam satu ruang kerja' },
      { label: 'Tambah anggota kapan saja' },
      { label: 'Undangan & template tanpa batas' },
      // "Daftarkan", not "Jual" — see the yearly row.
      { label: 'Daftarkan template & blok di marketplace' },
      { label: 'Check-in QR di lokasi acara' },
      { label: '50 GB penyimpanan aset' },
    ],
    isActive: true,
    isPublic: true,
    isDefault: false,
    sortOrder: 7,
    badge: null,
  },
]

const findBySlug = async (payload: Payload, slug: string): Promise<Plan | null> => {
  const found = await payload.find({
    collection: 'plans',
    where: { slug: { equals: slug } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  return (found.docs[0] as Plan) ?? null
}

/**
 * Find-or-create a plan, safe to run concurrently.
 *
 * Same contract as `ensureSeedUser`, and for the same reasons: seeds run from
 * `onInit`, the integration suite boots one Payload per vitest worker, and
 * losing the race on the unique `slug` would throw straight out of `onInit`.
 *
 * **Existing plans are never modified.** Prices and limits are an operator's
 * decision once the product is live — a restart must not silently re-price a
 * tier that customers are already subscribed to.
 *
 * That contract is also why **`studio` was removed from the list above rather
 * than renamed into `agency`**. A fresh install now seeds the six tiers and no
 * `studio`; an existing database keeps its `studio` row untouched, so reusing the
 * slug would have left a live deployment presenting the old Rp 149.000/mo
 * individual designer tier as the new shared-team one — same identifier,
 * different product, and no error anywhere to notice it by. Retire the live row
 * by hand instead, which also leaves its subscribers alone (entitlements resolve
 * from the subscription and never re-check `isActive`):
 *
 *     UPDATE plans SET is_active = false, is_public = false WHERE slug = 'studio';
 */
export const ensureSeedPlan = async (
  payload: Payload,
  input: SeedPlan,
): Promise<{ plan: Plan; created: boolean }> => {
  const existing = await findBySlug(payload, input.slug)
  if (existing) return { plan: existing, created: false }

  try {
    const plan = (await payload.create({
      collection: 'plans',
      data: input,
      overrideAccess: true,
    })) as Plan
    payload.logger.info(`Plan \`${input.slug}\` created.`)
    return { plan, created: true }
  } catch (err) {
    const winner = await findBySlug(payload, input.slug)
    if (winner) return { plan: winner, created: false }
    throw err
  }
}

export const seedPlansCollection = async (payload: Payload): Promise<void> => {
  for (const plan of seedPlans()) {
    await ensureSeedPlan(payload, plan)
  }
}
