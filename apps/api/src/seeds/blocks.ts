import type { Payload } from 'payload'
import {
  assertValidFragment,
  BLOCK_FRAGMENT_VERSION,
  type BlockFragment,
  type ComponentDefinition,
} from '@repo/editor/blocks'
import { ensurePersonalTeam } from '@/utils/ensure-personal-team'
import type { BlockRole } from '@/collections/Blocks/roles'

/**
 * The presentational sections, seeded as **marketplace fragments** rather than plugin code.
 *
 * ## Why these are not blocks
 *
 * `BLOCK_ROLES` names fifteen sections an invitation is made of. Five of them needed real
 * component types, because markup cannot express what they do: a countdown needs a ticking
 * `script`, an agenda and a gallery need customer-owned rows from a repeater, a location's
 * address has to be bindable, and a share button needs the clipboard.
 *
 * The rest — hero, story, quote, footer, divider, a couple's profile pair — are plain
 * Tailwind trees with `data-variable` bindings. Hardcoding eleven of those as plugins would
 * add eleven modules to the runtime bundle to do what the `blocks` collection, the Library
 * panel, `insertBlockFragment` and `blocks.role` already do — and they would be
 * uneditable and unsellable, which is the opposite of what a designer wants from a hero.
 *
 * So: **script or repeat needed → a plugin. Neither → a fragment, seeded here.**
 *
 * ## Why they are usable by every team
 *
 * A fragment needs an owning `team`, and these belong to the seeded admin's personal one.
 * That is not a gate: `resolveBlockAccess` returns `allowed` for
 * `listing.model === 'free'` **before it looks at the team at all**, and the library feed's
 * `where` admits anything `visibility: 'public'` with `listing.status: 'listed'`. So all
 * three keys are load-bearing together — drop any one and these vanish from every panel
 * but the admin's own.
 *
 * No house-team concept is needed, and inventing one would be a bigger change than the
 * fragments it carried.
 *
 * ## Validated here, not just on the way in
 *
 * Each fragment goes through `assertValidFragment` before it is written. A malformed one
 * then fails the **seed**, loudly, at boot — rather than being discovered by a customer
 * whose published page 500s because a `components` was a string. Fragments are also
 * refused if they contain a repeat, which is why none of these has one.
 */

const text = (
  tagName: string,
  content: string,
  className: string,
): ComponentDefinition => ({
  tagName,
  type: 'text',
  attributes: { class: className },
  components: [{ type: 'textnode', content }],
})

/**
 * A text node bound to a content field.
 *
 * The two constraints the cover block documents apply here too: a bound text component
 * must have **no children** — `__innerHTML` returns `content` only when childless — and it
 * must be `editable: false`, or the RTE's `set('content', '')` after a double-click
 * permanently drops the resolver.
 *
 * A binding to a field the host template has not declared resolves to **empty**, never to
 * the literal path — which is what makes shipping these pre-bound safe. A designer who
 * wants their own field names rebinds in one click.
 */
const bound = (
  tagName: string,
  path: string,
  className: string,
  /**
   * How the value should read, for a field whose stored form is not what a guest
   * should see — today that means a date. Rides on the resolver, which is where a
   * per-binding format lives (ADR 0034), so a designer can change it afterwards
   * from the Trait Manager exactly as if they had chosen it themselves.
   *
   * ⚠️ Typed loosely on purpose: `apps/api` does not depend on `@repo/editor`,
   * and importing `ValueFormatSpec` here would be the first edge between them.
   * The shape is `{ kind, pattern, locale? }` and `packages/editor`'s
   * `isValueFormatSpec` is what actually validates it at render.
   */
  format?: { kind: 'date'; pattern: string; locale?: string },
): ComponentDefinition => ({
  tagName,
  type: 'text',
  editable: false,
  attributes: { class: className },
  content: {
    type: 'data-variable',
    path,
    defaultValue: '',
    ...(format ? { srgFormat: format } : {}),
  },
})

const section = (
  className: string,
  components: ComponentDefinition[],
): ComponentDefinition => ({
  tagName: 'section',
  attributes: { class: `w-full max-w-sm mx-auto ${className}` },
  components,
})

const fragment = (components: ComponentDefinition[]): BlockFragment => ({
  version: BLOCK_FRAGMENT_VERSION,
  components,
  // No styles: every one of these is styled entirely by Tailwind utility classes, which
  // the published page compiles from the rendered markup at request time. A fragment's
  // `styles` exist for a designer's Style Manager edits, and a seed has none.
  styles: [],
  fontFamilies: [],
  assets: [],
})

type SeedBlock = {
  slug: string
  title: string
  description: string
  /** Typed against the enum, so a role that does not exist fails the build. */
  role: BlockRole
  fragment: BlockFragment
}

export const SEED_BLOCKS: SeedBlock[] = [
  {
    slug: 'hero-nama-mempelai',
    title: 'Hero — nama mempelai',
    description:
      'Pembuka besar: nama kedua mempelai dan satu baris tanggal. Terikat ke content field.',
    role: 'hero',
    fragment: fragment([
      section('px-6 py-16 flex flex-col items-center gap-3 text-center', [
        text('p', 'The Wedding of', 'text-xs uppercase tracking-[0.3em] opacity-70'),
        bound('h1', 'content.values.brideName', 'text-3xl font-semibold leading-tight'),
        text('span', '&', 'text-xl opacity-60'),
        bound('h1', 'content.values.groomName', 'text-3xl font-semibold leading-tight'),
        /**
         * ⚠️ **Formatted, and it was not.** This shipped as a raw
         * `2026-11-14T09:00` on the seeded hero — the first block a new template
         * gets, so it was the most likely raw date anyone would actually see.
         *
         * The long Indonesian form, because a hero says the date once and in full;
         * the agenda's rows use time-only for the opposite reason.
         */
        bound('p', 'content.values.eventDate', 'text-sm opacity-80 pt-2', {
          kind: 'date',
          pattern: 'dddd, D MMMM YYYY',
          locale: 'id',
        }),
      ]),
    ]),
  },
  {
    slug: 'mempelai-dua-kartu',
    title: 'Mempelai — dua kartu',
    description:
      'Sepasang kartu profil: foto, nama, dan nama orang tua. Setiap kartu bisa dipindah.',
    role: 'other',
    fragment: fragment([
      section('px-6 py-12 flex flex-col gap-6', [
        text('h3', 'Mempelai', 'text-lg font-semibold text-center'),
        {
          tagName: 'div',
          attributes: { class: 'flex flex-col gap-6' },
          components: [
            {
              tagName: 'div',
              name: 'Mempelai wanita',
              attributes: { class: 'flex flex-col items-center gap-2 text-center' },
              components: [
                {
                  type: 'image',
                  attributes: { class: 'w-32 h-32 rounded-full object-cover', alt: '' },
                },
                bound('h4', 'content.values.brideName', 'text-xl font-medium'),
                bound('p', 'content.values.brideParents', 'text-sm opacity-70'),
              ],
            },
            {
              tagName: 'div',
              name: 'Mempelai pria',
              attributes: { class: 'flex flex-col items-center gap-2 text-center' },
              components: [
                {
                  type: 'image',
                  attributes: { class: 'w-32 h-32 rounded-full object-cover', alt: '' },
                },
                bound('h4', 'content.values.groomName', 'text-xl font-medium'),
                bound('p', 'content.values.groomParents', 'text-sm opacity-70'),
              ],
            },
          ],
        },
      ]),
    ]),
  },
  {
    slug: 'quote-ayat',
    title: 'Quote — ayat atau kutipan',
    description: 'Satu kutipan terpusat dengan atribusi. Terikat ke content field.',
    role: 'quote',
    fragment: fragment([
      section('px-8 py-14 flex flex-col items-center gap-4 text-center', [
        bound('blockquote', 'content.values.quoteText', 'text-base italic leading-relaxed'),
        bound('cite', 'content.values.quoteSource', 'text-xs uppercase tracking-widest opacity-70 not-italic'),
      ]),
    ]),
  },
  {
    slug: 'story-tiga-babak',
    title: 'Our story — tiga babak',
    description:
      'Tiga momen berurutan dengan tahun dan cerita singkat. Salin satu babak untuk menambah.',
    role: 'story',
    fragment: fragment([
      section('px-6 py-12 flex flex-col gap-6', [
        text('h3', 'Cerita Kami', 'text-lg font-semibold text-center'),
        {
          tagName: 'div',
          attributes: { class: 'flex flex-col gap-6 border-l pl-6' },
          components: [
            // Authored rows, not a repeat — a fragment containing a `data-collection`
            // cannot be saved or sold at all (`assertNoCollections`), and three fixed
            // beats is what a story section is. A designer copies one to add a fourth.
            ...['2019', '2022', '2026'].map(
              (year): ComponentDefinition => ({
                tagName: 'div',
                name: `Babak ${year}`,
                attributes: { class: 'relative flex flex-col gap-1' },
                components: [
                  text('span', year, 'text-xs uppercase tracking-widest opacity-60'),
                  text('h4', 'Pertama bertemu', 'text-base font-medium'),
                  text(
                    'p',
                    'Ceritakan momen ini dalam satu atau dua kalimat.',
                    'text-sm opacity-75 leading-relaxed',
                  ),
                ],
              }),
            ),
          ],
        },
      ]),
    ]),
  },
  {
    slug: 'divider-ornamen',
    title: 'Divider — ornamen',
    description: 'Pemisah tipis dengan satu titik di tengah. Tidak ada teks.',
    role: 'divider',
    fragment: fragment([
      section('px-6 py-8 flex items-center gap-3', [
        { tagName: 'div', attributes: { class: 'h-px flex-1 bg-current opacity-20' } },
        { tagName: 'div', attributes: { class: 'w-1.5 h-1.5 rounded-full bg-current opacity-40' } },
        { tagName: 'div', attributes: { class: 'h-px flex-1 bg-current opacity-20' } },
      ]),
    ]),
  },
  {
    slug: 'footer-penutup',
    title: 'Footer — penutup',
    description: 'Kalimat penutup, nama mempelai, dan baris hormat kami.',
    role: 'footer',
    fragment: fragment([
      section('px-6 py-14 flex flex-col items-center gap-3 text-center', [
        text(
          'p',
          'Merupakan suatu kehormatan dan kebahagiaan bagi kami apabila Bapak/Ibu berkenan hadir.',
          'text-sm opacity-80 leading-relaxed',
        ),
        text('p', 'Hormat kami,', 'text-sm opacity-70 pt-2'),
        bound('p', 'content.values.brideName', 'text-lg font-medium'),
      ]),
    ]),
  },
]

/**
 * Writes the seed fragments, once.
 *
 * Idempotent on `slug`, and it **never overwrites** an existing row: an operator may have
 * edited one, and a seed that reverted their edit on every boot would be worse than one
 * that does nothing. Declines quietly if the admin account is missing, the same rule
 * `seedKeys` follows.
 */
export async function seedBlocks(payload: Payload) {
  const admin = await payload.find({
    collection: 'users',
    where: { username: { equals: 'sys-admin' } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })

  const owner = admin.docs[0]
  if (!owner) {
    payload.logger.info('No sys-admin; skipping starter blocks')
    return
  }

  const team = await ensurePersonalTeam(payload, owner.id)
  let created = 0

  for (const block of SEED_BLOCKS) {
    const existing = await payload.count({
      collection: 'blocks',
      where: { slug: { equals: block.slug } },
      overrideAccess: true,
    })
    if (existing.totalDocs > 0) continue

    // Fails the seed rather than a customer's published page. `assertValidFragment` is the
    // same gate the save endpoint runs, so a fragment authored here cannot be shaped in a
    // way the editor would refuse.
    assertValidFragment(block.fragment)

    await payload.create({
      collection: 'blocks',
      data: {
        title: block.title,
        description: block.description,
        slug: block.slug,
        role: block.role,
        // All three are required together for another team to see *and* use these — see
        // the module docblock.
        visibility: 'public',
        listing: { status: 'listed', model: 'free' },
        owner: owner.id,
        team: team.id,
        content: block.fragment as never,
      },
      overrideAccess: true,
    })
    created += 1
  }

  if (created > 0) payload.logger.info(`Seeded ${created} starter blocks`)
}
