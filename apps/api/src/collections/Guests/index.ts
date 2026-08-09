import type { CollectionConfig } from 'payload'
import { enforceGuestQuota } from '@/utils/quota-hooks'
import { canCreateGuest, canManageGuest, canReadGuest } from './access'
import { assignGuestCode, attachGuestTeam } from './hooks'
import { DELIVERY_CHANNELS, RSVP_STATUSES } from './code'

/**
 * A named person on an invitation's guest list.
 *
 * **The row is the RSVP.** There is no separate response collection: a guest
 * answers at most once and may change their mind, so a current-state group on the
 * guest is the honest shape. An append-only history would be a second source of
 * truth for "is Budi coming", and the check-in desk needs one answer, fast.
 *
 * Each guest carries an unguessable `code` which is the whole access model for
 * the personalised link (`/i/<slug>?to=<code>`). That code is a **capability**:
 * whoever holds it can open the page and answer on that guest's behalf. This is
 * deliberate and is what every comparable product does — requiring a login to
 * RSVP would kill the feature — and it is the same trade the team share link
 * already makes. It is stated plainly on the public security page.
 *
 * Guests are the first personal data in this system that belongs to somebody who
 * is **not a user**: the customer supplies their friends' names and phone numbers.
 * That makes Undangon a processor rather than a controller for this table, which
 * is why the delete cascade in `hooks.ts` is not housekeeping but a control.
 */
export const Guests: CollectionConfig = {
  slug: 'guests',
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'invitation', 'group', 'rsvp', 'createdAt'],
    description: "People invited to a specific invitation, and how they answered.",
  },
  access: {
    read: canReadGuest,
    create: canCreateGuest,
    update: canManageGuest,
    delete: canManageGuest,
  },
  hooks: {
    // Order matters, for the same reason it does on `invitations`: the quota is
    // resolved from the invitation's team, and `attachGuestTeam` is what puts
    // that team on `data`.
    beforeChange: [attachGuestTeam, assignGuestCode, enforceGuestQuota],
  },
  fields: [
    {
      // **Not `required`.** Payload emits `ON DELETE SET NULL` for every
      // relationship, and Postgres cannot null a NOT NULL column — so a required
      // reference here would make any invitation that has guests permanently
      // undeletable, which is the exact trap six billing references fell into
      // (see PROJECT_BRIEF.md §10). The requirement is enforced in
      // `attachGuestTeam` instead, and `deleteInvitationGuests` removes the rows
      // ahead of the parent so the null state is never reached in practice.
      name: 'invitation',
      type: 'relationship',
      relationTo: 'invitations',
      index: true,
    },
    {
      // Denormalised from the invitation, never accepted from a client. This is
      // what lets guest access control be a single `team in [...]` clause rather
      // than a filter across a relationship — the same reasoning as `media.team`.
      name: 'team',
      type: 'relationship',
      relationTo: 'teams',
      index: true,
      admin: { readOnly: true },
    },
    {
      name: 'code',
      type: 'text',
      unique: true,
      index: true,
      admin: {
        readOnly: true,
        description: 'The guest’s personalised link code. Generated; never edited.',
      },
    },
    {
      type: 'row',
      fields: [
        { name: 'name', type: 'text', required: true, admin: { width: '60%' } },
        {
          name: 'salutation',
          type: 'text',
          admin: {
            width: '40%',
            placeholder: 'Bapak / Ibu / Saudara',
            description: 'Optional honorific, rendered before the name.',
          },
        },
      ],
    },
    {
      type: 'row',
      fields: [
        {
          name: 'phone',
          type: 'text',
          admin: {
            width: '33%',
            description: 'Any local format; normalised to msisdn for the WhatsApp link.',
          },
        },
        { name: 'email', type: 'text', admin: { width: '33%' } },
        {
          // Free text rather than an enum: every event groups its guests
          // differently ("Keluarga mempelai pria", "Kantor", "SMA"), and a fixed
          // vocabulary would be wrong for all of them. Indexed because the panel
          // filters on it.
          name: 'group',
          type: 'text',
          index: true,
          admin: { width: '33%', placeholder: 'Keluarga, Kantor, …' },
        },
      ],
    },
    {
      name: 'seats',
      type: 'number',
      min: 1,
      defaultValue: 1,
      admin: {
        description:
          'How many people this invitation covers. Caps the party size the guest may confirm.',
      },
    },
    {
      name: 'rsvp',
      type: 'group',
      fields: [
        {
          name: 'status',
          type: 'select',
          options: [...RSVP_STATUSES],
          defaultValue: 'pending',
          index: true,
        },
        {
          name: 'partySize',
          type: 'number',
          min: 0,
          admin: { description: 'How many are actually coming. Clamped to `seats` on write.' },
        },
        { name: 'message', type: 'textarea' },
        { name: 'respondedAt', type: 'date' },
      ],
    },
    {
      name: 'checkin',
      type: 'group',
      admin: { description: 'Filled in at the door by the QR check-in surface.' },
      fields: [
        { name: 'checkedInAt', type: 'date', index: true },
        { name: 'checkedInCount', type: 'number', min: 0 },
        {
          // Which usher session recorded it. Not a user relationship: check-in
          // runs from an unguessable link precisely so door staff need no
          // account, and there is therefore often no user to point at.
          name: 'checkedInVia',
          type: 'text',
          admin: { readOnly: true },
        },
      ],
    },
    {
      name: 'delivery',
      type: 'group',
      admin: {
        description:
          'How the host sent this one. Recorded when they act in the composer — nothing ' +
          'here is a receipt from WhatsApp, because the message is sent from their own phone.',
      },
      fields: [
        { name: 'channel', type: 'select', options: [...DELIVERY_CHANNELS] },
        { name: 'sentAt', type: 'date' },
      ],
    },
    {
      // Opened-the-link signal, so a host can tell "not answered" from "never saw
      // it" — the single most useful thing to know when chasing an RSVP.
      name: 'openedAt',
      type: 'date',
      admin: { readOnly: true },
    },
    {
      name: 'openCount',
      type: 'number',
      defaultValue: 0,
      admin: { readOnly: true },
    },
  ],
}
