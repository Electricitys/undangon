/**
 * Whether a wish is on the page.
 *
 * Two states, so there is no transition graph — the `canTransitionListing` shape
 * in `Templates/listing.ts` exists because a listing has six states and a role
 * split; here a host toggles one boolean-shaped field and nobody else writes it
 * at all.
 *
 * `hidden` is reached two ways and the distinction matters to the host: they hid
 * it, or the submission tripped a guard (a message containing a link). Both are
 * "not on the page"; only the second needs review. `hiddenReason` is what tells
 * them apart, so the panel can offer a *Needs review* filter without inventing a
 * third status that the public query would then have to know about.
 *
 * Adding a value requires a migration: this is a real Postgres enum.
 */
export const WISH_STATUSES = ['visible', 'hidden'] as const

export type WishStatus = (typeof WISH_STATUSES)[number]

/** Why a wish is hidden. Null while it is visible. */
export const WISH_HIDDEN_REASONS = ['host', 'link'] as const

export type WishHiddenReason = (typeof WISH_HIDDEN_REASONS)[number]

/**
 * Attendance as **the writer claims it**, which is not the same question the RSVP
 * answers.
 *
 * An RSVP is attributable to a named guest holding a code, and is what the host
 * caters against. This is a dropdown on a public form that anybody can fill in
 * with any name. Keeping the two vocabularies in separate modules is deliberate:
 * a shared enum would invite exactly the join that makes an unauthenticated form
 * start changing catering numbers.
 *
 * `unknown` is the default because "did not say" is the commonest answer on a
 * form where the field is optional, and it must not be confused with the RSVP's
 * `pending`, which means "we asked a specific person and they have not replied".
 */
export const WISH_ATTENDANCE = [
  'unknown',
  'attending',
  'not_attending',
  'maybe',
] as const

export type WishAttendance = (typeof WISH_ATTENDANCE)[number]

/**
 * What a submitter may put in the attendance box.
 *
 * Same subset idiom as `GUEST_SETTABLE_RSVP_STATUSES`: declared as its own tuple
 * so the zod enum on the public endpoint structurally cannot accept the default
 * state, rather than relying on a runtime check to reject it.
 */
export const WISH_SETTABLE_ATTENDANCE = [
  'attending',
  'not_attending',
  'maybe',
] as const

/**
 * A message carrying a link is hidden on arrival rather than rejected.
 *
 * Rejecting would lose a real person who pasted their Instagram handle; publishing
 * would make the wall worth spamming. Hiding costs the host one tap and costs a
 * spammer the entire point of posting.
 *
 * Deliberately crude — it matches bare domains and any scheme, and it will
 * occasionally catch "budi.dan.ayu" written as a sentence. That false positive is
 * visible to the host in one click; the false *negative* is a wedding page
 * carrying a casino link for a week.
 */
const LINK_RE =
  /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|id|co|io|xyz|top|ru|link|shop|site|online|info|biz)\b)/i

export const containsLink = (text: string): boolean => LINK_RE.test(text)
