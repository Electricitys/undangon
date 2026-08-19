// storage-adapter-import-placeholder
import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { Users } from './collections/Users'
import { Media } from './collections/Media'
import { Teams } from './collections/Teams'
import { Plans } from './collections/Plans'
import { Subscriptions } from './collections/Subscriptions'
import { Orders } from './collections/Orders'
import { Licenses } from './collections/Licenses'
import { TemplateUsages } from './collections/TemplateUsages'
import { BlockUsages } from './collections/BlockUsages'
import { TeamJoinRequests } from './collections/TeamJoinRequests'
import { Notifications } from './collections/Notifications'
import { Tags } from './collections/Tags'
import { Templates } from './collections/Templates'
import { ContentFieldPresets } from './collections/ContentFieldPresets'
import { Invitations } from './collections/Invitations'
import { Guests } from './collections/Guests'
import { Wishes } from './collections/Wishes'
import { openapi, scalar } from 'payload-oapi'
import { isDev, isTest } from './utils/helper'
import { Config } from './payload-types'
import { SettingsGlobal } from './collections/Settings.global'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { Blocks } from './collections/Blocks'
import { BlockPacks } from './collections/BlockPacks'
import { seed } from './seeds'
import packageData from '../package.json' with { type: 'json' }
import { Keys } from './collections/Keys'
import { MediaThumbnails } from './collections/MediaThumbnails'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

/**
 * Origins allowed to make credentialed (cookie-bearing) requests.
 *
 * In normal operation the browser never talks to this API cross-origin — it
 * calls the web app's own `/api/*`, which is rewritten server-side by
 * `apps/web/proxy.ts`. So this list only needs the web origin(s), and can stay
 * empty-ish in production. Set `ALLOWED_ORIGINS` as a comma-separated list.
 */
const allowedOrigins = (): string[] => {
  const configured = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)

  if (configured.length) return configured

  // Sensible local defaults so dev works out of the box.
  return isDev
    ? ['http://localhost:3000', 'http://localhost:3001', 'http://127.0.0.1:3000']
    : []
}

const dbAdapter = () => {
  if (process.env.DATABASE_TYPE === 'sqlite') {
    return sqliteAdapter({
      push: process.env.NODE_ENV === 'development' && process.env.SQLITE_PUSH === 'true',
      client: {
        url: process.env.SQLITE_URI || '',
      },
    })
  }
  return postgresAdapter({
    push: process.env.NODE_ENV === 'development' && process.env.POSTGRES_PUSH === 'true',
    pool: {
      connectionString: process.env.POSTGRES_URI || '',
    },
  })
}

export default buildConfig({
  telemetry: false,
  admin: {
    avatar: { Component: './components/graphics/profile-picture#ProfilePicture' },
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  globals: [SettingsGlobal],
  /**
   * Ordered to match the admin sidebar, because it *is* the admin sidebar order.
   *
   * Payload builds nav groups on **first appearance** while walking
   * `[...collections, ...globals]` (`@payloadcms/ui`'s `groupNavItems`), so the
   * order below decides the order of the group headings, and the order within each
   * cluster decides the order of its entries. Keeping the file in the same shape as
   * the panel is the only way the two do not drift.
   *
   * Two consequences worth knowing before editing:
   * - **Every collection needs an `admin.group`.** The reducer seeds a default
   *   "Collections" group *first* and only drops it when empty, so one ungrouped
   *   collection puts a stray heading above all of these.
   * - Globals are walked last, which is why `SettingsGlobal` lands at the bottom of
   *   "Platform" without needing to be positioned here.
   */
  collections: [
    // ---- Content -----------------------------------------------------------
    // What designers and customers actually make.
    Templates,
    Invitations,
    // Reusable sections. The second sellable unit: anyone may save one, only a
    // designer may list one, and `blocks.content` is gated at field level so the
    // shop can advertise a block without giving it away.
    Blocks,
    // A matching set of blocks sold as one purchase. Holds no design of its own
    // — membership is resolved live at entitlement time.
    BlockPacks,
    // A global vocabulary shared across every team, so admin-only to write.
    Tags,
    // The default content fields a template of a given category starts with.
    // Seeded once, then admin-owned — the one place to change what every future
    // wedding (or birthday, or corporate) template ships declaring.
    ContentFieldPresets,

    // ---- Guest data --------------------------------------------------------
    // Guests belong to an invitation, and are the first personal data here that
    // is *not* a user's own — a customer's friends, supplied by the customer.
    Guests,
    // Wishes are the same again, one step further out: written by anyone holding
    // the link, and *published* rather than merely stored.
    Wishes,

    // ---- Assets ------------------------------------------------------------
    Media,
    // Derived artefacts, written only by the editor save endpoints. Grouped beside
    // `media` here because Payload admin is a debugging surface; the rule that they
    // must not appear in the *asset library* is about the customer-facing UI.
    MediaThumbnails,

    // ---- Billing -----------------------------------------------------------
    // `plans` is the price list; `subscriptions` and `licenses` are the two durable
    // entitlements; `orders` is the ledger and the only thing that grants either;
    // the two `*-usages` tables are the attribution trail for revenue share — one
    // per sellable kind, because a royalty report has to be able to tell a template
    // use from a block use.
    //
    // The usage ledgers sit here rather than under a "Marketplace" heading because
    // marketplace is not a collection cluster — it is the `listing` field group on
    // templates, blocks and packs, and a collection can only be in one group.
    Plans,
    Subscriptions,
    Orders,
    Licenses,
    TemplateUsages,
    BlockUsages,

    // ---- Accounts & access -------------------------------------------------
    // One `users` table for customers and designers alike, distinguished by roles.
    Users,
    // Service credentials as rows: named, owned, revocable without touching the
    // account they act as.
    Keys,

    // ---- Spaces & teams ----------------------------------------------------
    Teams,
    TeamJoinRequests,

    // ---- Platform ----------------------------------------------------------
    // The only collection here whose rows belong to a *person* rather than a
    // space, which is why it carries its own access rule instead of reusing one —
    // and the only one an admin cannot read (see `Notifications/access.ts`).
    Notifications,
  ],
  /**
   * The only server-side upload size limit there is.
   *
   * It is configured here rather than on the `media` collection because Payload's
   * multipart parser is global: these options are spread straight into Busboy
   * (`uploads/fetchAPI-multipart/processMultipart.js`), which is what gives
   * `limits.fileSize` its meaning. `UploadConfig` on a collection has no `limits`
   * key at all.
   *
   * Needed because `apps/web/proxy.ts` is a `NextResponse.rewrite`, not a buffering
   * proxy, so nothing between the browser and the disk bounded an upload — the
   * dropzone's client-side `maxSize` was the only ceiling in the stack, and it is
   * a courtesy, not a control. 25 MB matches the dropzone's input ceiling, which
   * was raised from 8 MB so that photos big enough to *need* compressing are no
   * longer rejected before compression can run.
   *
   * `limits` is absent from `FetchAPIFileUploadOptions`' type despite
   * `abortOnLimit`/`responseOnLimit` existing to describe its behaviour — a gap in
   * Payload's types, not in Busboy, hence the cast.
   */
  upload: {
    limits: { fileSize: 25 * 1024 * 1024 },
    abortOnLimit: true,
    responseOnLimit: 'That file is larger than the 25 MB upload limit.',
  } as NonNullable<Parameters<typeof buildConfig>[0]['upload']>,
  editor: lexicalEditor(),
  // NOTE: there is deliberately **no `email` adapter here**, and nothing in the
  // product pretends otherwise. `notifications` are in-app only; the toggle on
  // `/settings` records a preference that `utils/notify.ts` really reads and then
  // calls `utils/notify-email.ts`, which is a typed no-op whose return type is the
  // literal `{ sent: false }`. Read that file before adding an adapter here — it
  // states what else has to land in the same change (the delivery columns, bounce
  // handling, and a *separate* marketing-consent flag).
  //
  // Payload's built-in `forgotPassword` / `verify` endpoints also have no
  // transport, and so also do not work. That is pre-existing, not introduced here.
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
    declare: false,
  },
  db: dbAdapter(),
  sharp: sharp,
  plugins: [
    // storage-adapter-placeholder
    openapi({
      enabled: isDev || !isTest,
      openapiVersion: '3.0',
      metadata: { title: 'Dev API', version: packageData.version },
    }),
    scalar({ enabled: isDev || !isTest }),
  ],
  async onInit(payload) {
    payload.logger.info('Payload Admin Initialized')
    await seed(payload)
  },
  // NOTE: `serverURL` is deliberately NOT set. Doing so makes Payload emit
  // absolute upload URLs, and the web app builds its own (`${origin}${thumbnailURL}`),
  // which would double up the host. CSRF works off the explicit list below.
  //
  // Was `'*'`, which is unsafe with cookie-based auth: any site could call the
  // API with the user's session cookie attached.
  cors: {
    origins: allowedOrigins(),
    headers: ['authorization', 'content-type'],
  },
  // Payload rejects cookie-authenticated requests whose Origin is not listed
  // here — the CSRF defence for the session cookie.
  csrf: allowedOrigins(),
})

declare module 'payload' {
  export interface GeneratedTypes extends Config {}
}
