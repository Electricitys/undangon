import type { Payload } from 'payload'
import type { Plan } from '@/payload-types'
import { FREE_FALLBACK } from '@/collections/Plans/features'

type SeedPlan = Pick<
  Plan,
  | 'name'
  | 'slug'
  | 'tagline'
  | 'description'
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
 */
const seedPlans = (): SeedPlan[] => [
  {
    name: 'Free',
    slug: 'free',
    tagline: 'Bikin undangan cepat & simpel.',
    description:
      'Everything you need to publish a real invitation, with an Undangon badge on the page.',
    audience: 'customer',
    interval: 'free',
    priceCents: 0,
    currency: 'IDR',
    seatPriceCents: null, // single-seat tier — seats are not purchasable here
    // Spread rather than retyped: `FREE_FALLBACK` is what the code falls back to
    // when no default plan exists, so the seeded free tier and that floor must be
    // the same numbers or `/billing` would report different limits depending on
    // whether the plans table happened to be populated.
    features: { ...FREE_FALLBACK },
    marketingFeatures: [
      { label: '3 undangan aktif' },
      { label: 'Semua template gratis di katalog' },
      { label: '50 MB penyimpanan aset' },
      { label: 'Publikasi & bagikan lewat link' },
      // Not "RSVP": the free tier has no saved guest list (`maxGuests: 0`). What
      // it does have is the composer — type a name, get a personalised WhatsApp
      // message, send, repeat, with no limit and nothing stored. Claiming RSVP
      // here would be the exact over-promise the note above this list is about.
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
      // Check-in is a Studio feature: it needs someone at the door, which means
      // a second person, which is what a shared space is for.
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
    name: 'Studio',
    slug: 'studio',
    tagline: 'Buat banyak, jual lagi.',
    description:
      'For designers and event organizers: unlimited work, a shared space, and the right to sell templates.',
    audience: 'designer',
    interval: 'monthly',
    priceCents: 14_900_000,
    currency: 'IDR',
    // Rp 25.000 per extra member. Only Studio sets this — Free and Personal are
    // single-seat tiers, and an empty seat price is what keeps them that way.
    seatPriceCents: 2_500_000,
    features: {
      maxInvitations: null,
      maxTemplates: null,
      maxBlocks: null,
      storageMb: 10240,
      seats: 5,
      removeWatermark: true,
      maxGuests: 1000,
      guestCheckin: true,
      marketplaceAccess: true,
      canSellTemplates: true,
    },
    marketingFeatures: [
      { label: 'Undangan & template tanpa batas' },
      { label: '5 anggota dalam satu ruang kerja' },
      { label: '1.000 tamu per undangan, dengan link & RSVP personal' },
      { label: 'Check-in QR di lokasi acara' },
      { label: '10 GB penyimpanan aset' },
      { label: 'Tanpa badge Undangon' },
      { label: 'Jual template & blok di marketplace' },
    ],
    isActive: true,
    isPublic: true,
    isDefault: false,
    sortOrder: 2,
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
