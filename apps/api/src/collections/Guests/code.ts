import { generateJoinCode } from '@/collections/Teams/join-code'

/**
 * The per-guest capability code.
 *
 * Deliberately the *same* generator as a team's join code, alphabet included:
 * both end up pasted into WhatsApp and read aloud down a phone, so both need an
 * alphabet without `0/O` and `1/I/l`. Sharing it means the reasoning is written
 * down in exactly one place (`Teams/join-code.ts`) rather than copied and
 * quietly diverging.
 *
 * Twelve characters from a 31-symbol alphabet is ~59 bits — far past the point
 * where enumeration is worth anyone's time, while staying short enough that
 * `?to=` does not dominate the link a guest sees. The team code stays at 16
 * because a workspace is a longer-lived and higher-value target than one seat at
 * one wedding.
 */
export const GUEST_CODE_LENGTH = 12

export const generateGuestCode = (): string => generateJoinCode(GUEST_CODE_LENGTH)

/**
 * The answers a *guest* may give through the public endpoint.
 *
 * Declared first, and `RSVP_STATUSES` built from it rather than the other way
 * round, because `pending` is not an answer — it is the absence of one. Deriving
 * this list by filtering the full one would also lose the literal tuple type that
 * `z.enum` needs.
 */
export const GUEST_SETTABLE_RSVP_STATUSES = ['attending', 'not_attending', 'maybe'] as const

/** How a guest answered. `pending` is the state every guest starts in. */
export const RSVP_STATUSES = ['pending', ...GUEST_SETTABLE_RSVP_STATUSES] as const

export type RsvpStatus = (typeof RSVP_STATUSES)[number]

/** How the invitation reached this guest. Recorded by the host, not the guest. */
export const DELIVERY_CHANNELS = ['whatsapp', 'link', 'manual'] as const

export type DeliveryChannel = (typeof DELIVERY_CHANNELS)[number]
