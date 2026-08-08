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

/** Canonical public origin, used for canonical URLs and the sitemap. */
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://undangon.com";
