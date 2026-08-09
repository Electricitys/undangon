import type { Field } from 'payload'

/**
 * How a saved message is meant to be sent.
 *
 * `whatsapp` and `link` are the two that exist: the composer either opens
 * WhatsApp pre-filled on the host's own phone (`wa.me`), or hands them text to
 * paste wherever they like. There is deliberately **no `email`** — the platform
 * has no email adapter at all, and offering a channel that silently does nothing
 * is the same class of promise the project rule about public pages forbids.
 */
export const GUEST_MESSAGE_CHANNELS = ['whatsapp', 'link'] as const

export type GuestMessageChannel = (typeof GUEST_MESSAGE_CHANNELS)[number]

/**
 * Saved message templates, stored on the invitation as an **array field** rather
 * than a collection of their own.
 *
 * A template has no independent existence: it is only ever read while composing
 * for one invitation, it needs no access control that the invitation does not
 * already have, and it should disappear with its invitation — which an array
 * field gives for free, with no cascade hook and none of the
 * `ON DELETE SET NULL` trouble a relationship would bring.
 *
 * The body is plain text with `{{ path }}` placeholders resolved by
 * `@repo/editor`'s guest-message module, using the same path vocabulary as editor
 * bindings (`{{guest.values.name}}`, `{{content.values.brideName}}`) so there is
 * one dialect to learn rather than two.
 */
export const GuestMessagesField: Field = {
  name: 'guestMessages',
  type: 'array',
  defaultValue: [],
  admin: {
    description:
      'WhatsApp-style message templates for this invitation. Placeholders use ' +
      '{{guest.values.name}}, {{content.values.<field>}} and {{invitation.url}}.',
    initCollapsed: true,
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'name',
          type: 'text',
          required: true,
          admin: { width: '60%', placeholder: 'Undangan utama, Reminder H-1, …' },
        },
        {
          name: 'channel',
          type: 'select',
          options: [...GUEST_MESSAGE_CHANNELS],
          defaultValue: 'whatsapp',
          admin: { width: '40%' },
        },
      ],
    },
    { name: 'body', type: 'textarea', required: true },
  ],
}
