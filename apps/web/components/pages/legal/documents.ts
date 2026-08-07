/**
 * The registry of legal documents. One entry per route under `(legal)`.
 *
 * It exists so the three places that must agree — the footer links, the
 * `/legal` index, and the sitemap — read from the same list instead of
 * each keeping its own copy. A legal page that exists but is unreachable from
 * the footer fails the "readily accessible" expectation in UU PDP Art. 21 and
 * GDPR Art. 12(1); a footer link to a page that doesn't exist is the bug this
 * registry replaces.
 */

export type LegalDocMeta = {
  /** Route slug, without the leading slash. */
  slug: string;
  /** Document title, used as `<h1>`, nav label and `<title>`. */
  title: string;
  /** One-line description — the `/legal` index card and `<meta name=description>`. */
  summary: string;
  /**
   * Which footer column the document belongs to. `legal` is the compliance
   * set; `trust` is the buyer-facing set (security, sub-processors).
   */
  group: "legal" | "trust";
};

export const LEGAL_DOCUMENTS: LegalDocMeta[] = [
  {
    slug: "privacy-policy",
    title: "Privacy Policy",
    summary:
      "What personal data Undangon collects, why, how long we keep it, and the rights you have over it under Indonesia's PDP Law and the GDPR.",
    group: "legal",
  },
  {
    slug: "terms-of-service",
    title: "Terms of Service",
    summary:
      "The agreement between you and Undangon — your account, your content, what you may publish, and how either side can end it.",
    group: "legal",
  },
  {
    slug: "cookie-policy",
    title: "Cookie Policy",
    summary:
      "Every cookie Undangon sets, what it does, and how long it lives. Today the list is short: all of them are strictly necessary.",
    group: "legal",
  },
  {
    slug: "acceptable-use",
    title: "Acceptable Use Policy",
    summary:
      "What you may not publish or do with Undangon, and what happens when someone does it anyway.",
    group: "legal",
  },
  {
    slug: "refund-policy",
    title: "Refund & Cancellation Policy",
    summary:
      "How subscriptions and template purchases are billed, cancelled and refunded, and how designer payouts interact with refunds.",
    group: "legal",
  },
  {
    slug: "dpa",
    title: "Data Processing Agreement",
    summary:
      "The controller–processor terms that apply when you use Undangon to process your guests' personal data. Required by UU PDP Art. 51 and GDPR Art. 28.",
    group: "legal",
  },
  {
    slug: "sub-processors",
    title: "Sub-processors",
    summary:
      "The third parties that process data on Undangon's behalf, what each one does, and where it is located.",
    group: "trust",
  },
  {
    slug: "security",
    title: "Security",
    summary:
      "How Undangon protects accounts, invitation data and uploaded media — and how to report a vulnerability.",
    group: "trust",
  },
  {
    slug: "accessibility",
    title: "Accessibility Statement",
    summary:
      "Our WCAG 2.2 AA conformance target for both the Undangon app and the invitations it publishes, with known gaps stated plainly.",
    group: "trust",
  },
];

export const legalDoc = (slug: string): LegalDocMeta | undefined =>
  LEGAL_DOCUMENTS.find((d) => d.slug === slug);

export const legalDocsByGroup = (group: LegalDocMeta["group"]) =>
  LEGAL_DOCUMENTS.filter((d) => d.group === group);
