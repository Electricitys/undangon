/**
 * Single source of truth for the identity facts every legal document has to
 * state. Kept in one file because a privacy policy that names a different
 * entity than the terms is a compliance defect, not a typo — UU PDP Art. 21
 * and GDPR Art. 13(1)(a) both require the *controller's* identity to be
 * unambiguous.
 *
 * ⚠️ The values marked TODO are legal facts only the operator can supply.
 * Replace them before these pages go to production — publishing a policy with
 * a placeholder registered name is worse than publishing no policy.
 */

/** TODO: the registered legal entity (PT / CV / individual trader name). */
export const LEGAL_ENTITY = "Undangon";

/** TODO: NIB / NPWP or company registration number, if incorporated. */
export const LEGAL_REGISTRATION: string | null = null;

/** TODO: full registered business address. */
export const LEGAL_ADDRESS = "Manado, North Sulawesi, Indonesia";

/** General enquiries. */
export const CONTACT_EMAIL = "hello@undangon.com";

/**
 * Privacy contact. UU PDP Art. 53 requires a designated data protection
 * officer for processing that meets its thresholds; GDPR Art. 13 requires a
 * published contact point regardless. One address serves both.
 */
export const PRIVACY_EMAIL = "privacy@undangon.com";

/** Security disclosure inbox, referenced by /security. */
export const SECURITY_EMAIL = "security@undangon.com";

/** Where the app and database are hosted. Surfaced in /privacy-policy and /dpa. */
export const HOSTING_REGION = "Singapore (ap-southeast)";

/**
 * The date the current wording took effect. Bump it whenever a document's
 * substance changes — every document renders it, and the notification duty in
 * the change-of-terms clauses is measured from it.
 */
export const LEGAL_EFFECTIVE_DATE = "8 August 2026";

/**
 * Canonical public origin, used for canonical URLs and the sitemap.
 *
 * A **runtime** variable, not `NEXT_PUBLIC_*`: nothing in the browser bundle
 * reads it. Every consumer is server-side — `sitemap.ts`, `robots.ts`,
 * `metadataBase`, and the `canonical`/`openGraph.url` of the public pages — so
 * the `NEXT_PUBLIC_` prefix only bought the ability to bake a wrong value into
 * the image. `sitemap.ts` and `robots.ts` are `force-dynamic` so that this is
 * read per request rather than frozen at build.
 *
 * Deliberately configured rather than derived from the request Host header: this
 * is the *canonical* origin, and it appears on the legal pages. Deriving it
 * would make any host that reaches the app its own canonical origin. For the
 * per-request case see `components/pages/public/request-origin.ts`.
 */
export const SITE_URL = process.env.SITE_URL || "https://undangon.com";
