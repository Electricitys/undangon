import type { Payload } from 'payload'
import {
  isValidContentFieldName,
  type ContentFieldDef,
} from '@repo/editor/content-fields'
import { presetRowsFrom } from '@repo/editor/content-fields/presets'
// The specific module, never the plugin barrel: this is a pure field declaration
// (type-only `grapesjs` import) and must not drag a GrapesJS plugin into the API's
// import graph. It is named explicitly in `@repo/editor`'s exports map because the
// `./plugins/*` pattern resolves its first candidate — `<name>/index.ts` — without
// falling through to the file form.
import { EVENT_DATE_FIELD } from '@repo/editor/plugins/Countdown/event-date-field'
import type { TemplateCategory } from '@/collections/Templates/categories'

/**
 * The starter content-field vocabulary for each event category.
 *
 * **This is a seed, not the source of truth.** It writes one
 * `content-field-presets` row per category the first time the API boots against an
 * empty table, and never touches an existing row again — so an admin who retunes
 * the wedding fields in `/admin` keeps their version across every restart, exactly
 * as `ensureSeedPlan` protects a live price list.
 *
 * ## Why the names matter more than they look
 *
 * `seeds/blocks.ts` binds its starter fragments to `content.values.brideName`,
 * `groomName`, `eventDate`, `brideParents`, `groomParents`, `quoteText` and
 * `quoteSource`. A binding to a field the project has not declared resolves to
 * **empty, with no error anywhere** — so a designer who invents `bride_name`
 * instead drops a seeded cover block and watches it publish blank. Declaring these
 * names up front is what makes the starter blocks work out of the box, and
 * `content-field-presets.int.spec.ts` asserts the wedding preset stays a superset
 * of what those fragments bind to.
 *
 * ## Language
 *
 * Labels are English, matching the editor chrome the designer is reading. Sample
 * values are Indonesian, because a `default` is *invitation copy the customer's
 * guests see on the page*, not UI. An admin can change either, per category.
 */

/** Every category's event/venue block, so eight lists are not eight copies. */
const eventFields = (): ContentFieldDef[] => [
  {
    // Spread rather than restated: the block that counts down to this owns the
    // name and control (`EVENT_DATE_FIELD`), and two definitions of `eventDate`
    // with different shapes is exactly the drift `ensureAgendaField` warns about.
    // Only the sample is preset-specific — the block deliberately ships none,
    // because a countdown to a made-up date is worse than an unset one, while a
    // template being designed needs *something* on the canvas.
    ...EVENT_DATE_FIELD,
    group: 'Event',
    required: true,
    default: '2026-11-14T09:00',
  },
  {
    name: 'venueName',
    type: 'string',
    control: 'text',
    label: 'Venue',
    group: 'Event',
    default: 'Gedung Serbaguna',
  },
  {
    name: 'venueAddress',
    type: 'string',
    control: 'textarea',
    label: 'Venue address',
    group: 'Event',
    default: 'Jl. Merdeka No. 10, Bandung',
  },
  {
    name: 'venueMapUrl',
    type: 'string',
    control: 'url',
    label: 'Google Maps link',
    group: 'Event',
    helpText: 'Opens the location in the guest’s maps app.',
    default: 'https://maps.google.com/?q=Gedung+Serbaguna+Bandung',
  },
]

/**
 * The shared photo gallery.
 *
 * **Three sample rows, never one and never zero.** Zero bakes
 * `#<id>{display:none}` into the saved stylesheet for the template item; exactly
 * one hits GrapesJS' `rebuildChildrenFromCollection` early return, which is the bug
 * that publishes a customer's first row invisible. `AGENDA_FIELD` documents the
 * long version, and the int spec asserts it for every preset.
 */
const galleryField = (): ContentFieldDef => ({
  name: 'gallery',
  type: 'json',
  control: 'repeater',
  label: 'Photo gallery',
  group: 'Gallery',
  itemLabel: 'Photo',
  minItems: 1,
  maxItems: 12,
  fields: [
    { name: 'photo', type: 'string', control: 'image', label: 'Photo' },
    { name: 'caption', type: 'string', control: 'text', label: 'Caption' },
  ],
  default: [
    { photo: '', caption: 'Foto 1' },
    { photo: '', caption: 'Foto 2' },
    { photo: '', caption: 'Foto 3' },
  ],
})

const quoteFields = (): ContentFieldDef[] => [
  {
    name: 'quoteText',
    type: 'string',
    control: 'textarea',
    label: 'Quote',
    group: 'Quote',
    default:
      'Dan di antara tanda-tanda kekuasaan-Nya ialah Dia menciptakan untukmu pasangan hidup dari jenismu sendiri.',
  },
  {
    name: 'quoteSource',
    type: 'string',
    control: 'text',
    label: 'Quote source',
    group: 'Quote',
    default: 'QS. Ar-Rum: 21',
  },
]

/** Bride + groom, shared by wedding and engagement. */
const coupleFields = (): ContentFieldDef[] => [
  {
    name: 'brideName',
    type: 'string',
    control: 'text',
    label: "Bride's name",
    group: 'Couple',
    required: true,
    helpText: 'The short name used across the design.',
    default: 'Ayu',
  },
  {
    name: 'brideFullName',
    type: 'string',
    control: 'text',
    label: "Bride's full name",
    group: 'Couple',
    default: 'Ayu Lestari, S.Pd.',
  },
  {
    name: 'brideParents',
    type: 'string',
    control: 'textarea',
    label: "Bride's parents",
    group: 'Couple',
    default: 'Putri pertama dari Bapak Andi & Ibu Sari',
  },
  {
    name: 'groomName',
    type: 'string',
    control: 'text',
    label: "Groom's name",
    group: 'Couple',
    required: true,
    helpText: 'The short name used across the design.',
    default: 'Bagas',
  },
  {
    name: 'groomFullName',
    type: 'string',
    control: 'text',
    label: "Groom's full name",
    group: 'Couple',
    default: 'Bagas Pratama, S.T.',
  },
  {
    name: 'groomParents',
    type: 'string',
    control: 'textarea',
    label: "Groom's parents",
    group: 'Couple',
    default: 'Putra pertama dari Bapak Budi & Ibu Rina',
  },
]

const hostField = (label: string, sample: string): ContentFieldDef => ({
  name: 'hostName',
  type: 'string',
  control: 'text',
  label,
  group: 'Host',
  default: sample,
})

export type SeedContentFieldPreset = {
  category: TemplateCategory
  label: string
  description: string
  fields: ContentFieldDef[]
}

export const SEED_CONTENT_FIELD_PRESETS: SeedContentFieldPreset[] = [
  {
    category: 'wedding',
    label: 'Wedding',
    description: 'Both families, the ceremony, a gallery and a verse.',
    fields: [...coupleFields(), ...eventFields(), galleryField(), ...quoteFields()],
  },
  {
    category: 'engagement',
    label: 'Engagement',
    description: 'The same two people as a wedding, one step earlier.',
    fields: [...coupleFields(), ...eventFields(), galleryField(), ...quoteFields()],
  },
  {
    category: 'birthday',
    label: 'Birthday',
    description: 'Whose birthday it is, how old, and where.',
    fields: [
      {
        name: 'celebrantName',
        type: 'string',
        control: 'text',
        label: "Birthday person's name",
        group: 'Celebration',
        required: true,
        default: 'Kirana',
      },
      {
        name: 'celebrantAge',
        type: 'number',
        control: 'number',
        label: 'Turning',
        group: 'Celebration',
        helpText: 'Leave empty to keep the age off the invitation.',
        default: 7,
      },
      hostField('Hosted by', 'Keluarga Wijaya'),
      ...eventFields(),
      galleryField(),
    ],
  },
  {
    category: 'baby',
    label: 'Baby & Aqiqah',
    description: 'The baby, the parents, and the gathering.',
    fields: [
      {
        name: 'babyName',
        type: 'string',
        control: 'text',
        label: "Baby's name",
        group: 'Baby',
        required: true,
        default: 'Alif',
      },
      {
        name: 'babyFullName',
        type: 'string',
        control: 'text',
        label: "Baby's full name",
        group: 'Baby',
        default: 'Muhammad Alif Pratama',
      },
      {
        name: 'parentNames',
        type: 'string',
        control: 'textarea',
        label: 'Parents',
        group: 'Baby',
        default: 'Bapak Budi & Ibu Rina',
      },
      ...eventFields(),
      galleryField(),
    ],
  },
  {
    category: 'graduation',
    label: 'Graduation',
    description: 'The graduate, the institution, and the celebration.',
    fields: [
      {
        name: 'graduateName',
        type: 'string',
        control: 'text',
        label: "Graduate's name",
        group: 'Graduate',
        required: true,
        default: 'Sekar',
      },
      {
        name: 'graduateFullName',
        type: 'string',
        control: 'text',
        label: "Graduate's full name",
        group: 'Graduate',
        default: 'Sekar Ayu Ningrum, S.Kom.',
      },
      {
        name: 'institution',
        type: 'string',
        control: 'text',
        label: 'Institution',
        group: 'Graduate',
        default: 'Universitas Padjadjaran',
      },
      {
        name: 'degree',
        type: 'string',
        control: 'text',
        label: 'Degree',
        group: 'Graduate',
        default: 'Sarjana Ilmu Komputer',
      },
      ...eventFields(),
      galleryField(),
    ],
  },
  {
    category: 'thanksgiving',
    label: 'Thanksgiving',
    description: 'What is being given thanks for, and who is hosting.',
    fields: [
      hostField('Hosted by', 'Keluarga Wijaya'),
      {
        name: 'occasion',
        type: 'string',
        control: 'text',
        label: 'Occasion',
        group: 'Host',
        helpText: 'What the gathering gives thanks for.',
        default: 'Syukuran Rumah Baru',
      },
      ...eventFields(),
      galleryField(),
    ],
  },
  {
    category: 'corporate',
    label: 'Corporate',
    description: 'The event, the organiser, and who to contact.',
    fields: [
      {
        name: 'eventName',
        type: 'string',
        control: 'text',
        label: 'Event name',
        group: 'Event',
        required: true,
        default: 'Rapat Tahunan 2026',
      },
      {
        name: 'organizerName',
        type: 'string',
        control: 'text',
        label: 'Organiser',
        group: 'Event',
        default: 'PT Samudera Mulia Abadi',
      },
      {
        name: 'contactPerson',
        type: 'string',
        control: 'text',
        label: 'Contact person',
        group: 'Event',
        default: 'Rani — 0812 3456 7890',
      },
      ...eventFields(),
      galleryField(),
    ],
  },
  {
    category: 'other',
    label: 'Other',
    description: 'A minimal starting point: who, what and where.',
    fields: [
      {
        name: 'eventName',
        type: 'string',
        control: 'text',
        label: 'Event name',
        group: 'Event',
        required: true,
        default: 'Acara Keluarga',
      },
      hostField('Hosted by', 'Keluarga Wijaya'),
      ...eventFields(),
    ],
  },
]

/**
 * Writes the starter presets, once.
 *
 * Idempotent on `category`, and it **never overwrites** an existing row — that is
 * the whole contract: an admin owns these after the first boot. Ordering within
 * `seeds/index.ts` is unconstrained, since presets are unowned platform data with
 * no dependency on users or teams.
 */
export async function seedContentFieldPresets(payload: Payload) {
  let created = 0

  for (const preset of SEED_CONTENT_FIELD_PRESETS) {
    const existing = await payload.count({
      collection: 'content-field-presets',
      where: { category: { equals: preset.category } },
      overrideAccess: true,
    })
    if (existing.totalDocs > 0) continue

    // Fails the seed loudly at boot rather than quietly on a designer's canvas —
    // the same reason `seedBlocks` calls `assertValidFragment`. An invalid name
    // resolves to empty with no error anywhere downstream.
    for (const field of preset.fields) {
      if (!isValidContentFieldName(field.name)) {
        throw new Error(
          `Seed preset '${preset.category}' declares an invalid field name: ${field.name}`,
        )
      }
    }

    await payload.create({
      collection: 'content-field-presets',
      data: {
        category: preset.category,
        label: preset.label,
        description: preset.description,
        isActive: true,
        fields: presetRowsFrom(preset.fields),
      },
      overrideAccess: true,
    })
    created += 1
  }

  if (created > 0) payload.logger.info(`Seeded ${created} content field presets`)
}
