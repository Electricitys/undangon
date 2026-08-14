import type { CollectionConfig } from 'payload'
import {
  canCreateWish,
  canManageWish,
  canReadWish,
  immutableAfterCreate,
} from './access'
import { attachWishTeam, stampWishModeration } from './hooks'
import { WISH_ATTENDANCE, WISH_HIDDEN_REASONS, WISH_STATUSES } from './statuses'

/**
 * A public message on an invitation — *Ucapan & Doa*.
 *
 * ## What this is, and what it is not
 *
 * Undangon has three things that all get called "guestbook" in casual use, and
 * conflating them is how the paywall stops making sense:
 *
 * - **RSVP** (`guests.rsvp`) — an answer from a *named, invited* person holding a
 *   code. Countable, caterable, feeds check-in. Needs the guest list, so it costs
 *   money.
 * - **Wishes** (this) — what *anyone who opened the link* told the host, identified
 *   only by a name they typed themselves. Not countable, and needs no guest list —
 *   so it is free, and it is the only interactive feature a free-plan invitation
 *   has at all.
 * - **Buku tamu** — who actually turned up. Already built, as QR check-in. The
 *   Indonesian name belongs to *that*, which is why nothing here uses it.
 *
 * ## Two row shapes, one table
 *
 * A row here is a message, an attendance declaration, or both:
 *
 * | `message` | `attendance` | What it is | On the wall? |
 * |---|---|---|---|
 * | set | usually `unknown` | a wish, from the Wishes block | yes |
 * | **null** | set | a code-less answer from the RSVP block | **no** |
 *
 * The second shape exists because the RSVP block is inert without a `?to=` code and
 * a free team has `maxGuests: 0` — no guests, no codes. Rather than leave the free
 * tier unable to ask the one question every invitation asks, the RSVP block shows a
 * name field to a reader with no code and posts here. One question on the page, two
 * places it can land, chosen by whether the reader is somebody the host invited by
 * name.
 *
 * `attendance` is **self-declared and deliberately not authoritative** in both
 * shapes. It is a badge on a row, not a seat. Nothing in this collection writes to
 * `guests.rsvp`, and that separation is the whole point: an unauthenticated public
 * form must never move a number somebody caters against. `attendingHeads` in the
 * Guests panel reads `guests` and only `guests`.
 *
 * ## Why the writes are locked down the way they are
 *
 * Creation is `adminOnly` at collection level, so the anonymous endpoint (running
 * with `overrideAccess`) is the only door — and every guard lives on it. Updates
 * are open to seated members but `name`, `message` and `attendance` are
 * **immutable after create**: a host may take a wish down, never rewrite it and
 * leave it published under somebody else's name.
 *
 * No IP address is stored. The rate limiter keeps its window in memory; persisting
 * a visitor's IP to moderate a wedding wish is more personal data than the job
 * needs, and it would be data we could then be asked to hand over.
 */
export const Wishes: CollectionConfig = {
  slug: 'wishes',
  admin: {
    group: 'Guest data',
    useAsTitle: 'name',
    defaultColumns: ['name', 'invitation', 'status', 'createdAt'],
    description: 'Public messages left on an invitation by anyone holding its link.',
  },
  access: {
    read: canReadWish,
    create: canCreateWish,
    update: canManageWish,
    delete: canManageWish,
  },
  hooks: {
    beforeChange: [attachWishTeam, stampWishModeration],
  },
  fields: [
    {
      // **Not `required`** — `ON DELETE SET NULL` would otherwise make any
      // invitation with a wish undeletable. Enforced in `attachWishTeam`, and
      // `deleteInvitationWishes` clears the rows before the parent goes.
      name: 'invitation',
      type: 'relationship',
      relationTo: 'invitations',
      index: true,
    },
    {
      // Derived from the invitation. Never client-supplied — the client here is
      // anonymous.
      name: 'team',
      type: 'relationship',
      relationTo: 'teams',
      index: true,
      admin: { readOnly: true },
    },
    {
      // Set only when the wish arrived from a personalised `?to=` link.
      // **Attribution, not authorisation**: it earns a "tamu undangan" badge and
      // nothing else. It is never returned by the public endpoint, because the id
      // would be a handle on somebody else's guest row.
      name: 'guest',
      type: 'relationship',
      relationTo: 'guests',
      index: true,
      admin: { readOnly: true },
    },
    {
      name: 'name',
      type: 'text',
      required: true,
      access: { update: immutableAfterCreate },
    },
    {
      // **Not `required`.** A row with no message is a *code-less attendance
      // declaration*: somebody who opened the invitation from the plain shared
      // link, answered Hadir or Tidak Hadir on the RSVP block, and wrote nothing.
      // Those rows are filtered out of the public wall (`message` must exist) and
      // are only ever read in the host's panel.
      name: 'message',
      type: 'textarea',
      access: { update: immutableAfterCreate },
      admin: {
        description:
          'Empty means this row is an attendance declaration from somebody ' +
          'without a personal link, not a wish. It never appears on the page.',
      },
    },
    {
      name: 'attendance',
      type: 'select',
      options: [...WISH_ATTENDANCE],
      defaultValue: 'unknown',
      access: { update: immutableAfterCreate },
      admin: {
        description:
          'What the writer said. Self-declared and not authoritative — the ' +
          'countable answer lives on the guest’s RSVP.',
      },
    },
    {
      name: 'status',
      type: 'select',
      options: [...WISH_STATUSES],
      defaultValue: 'visible',
      index: true,
      admin: { description: 'Only `visible` wishes appear on the published page.' },
    },
    {
      name: 'hiddenReason',
      type: 'select',
      options: [...WISH_HIDDEN_REASONS],
      admin: {
        readOnly: true,
        description:
          '`link` means a guard hid it on arrival and it wants a look; `host` ' +
          'means somebody decided.',
      },
    },
    { name: 'hiddenAt', type: 'date', admin: { readOnly: true } },
    {
      name: 'hiddenBy',
      type: 'relationship',
      relationTo: 'users',
      admin: { readOnly: true },
    },
  ],
}
