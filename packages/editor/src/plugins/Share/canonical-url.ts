/**
 * The URL a guest may safely pass on.
 *
 * ## Why this is not `location.href`
 *
 * A published invitation is reached two ways: the plain `/i/<slug>`, and a
 * personalised `/i/<slug>?to=<code>`. That code is a **capability**, and `/security`
 * states the trade in as many words — *"whoever holds a guest's link can see that
 * guest's name and reply on their behalf."*
 *
 * So a Share button that forwarded `location.href` from a personalised page would
 * hand Budi's capability to every member of the WhatsApp group it was pasted into.
 * Anyone in that group could then read Budi's name, see his seat allowance, and RSVP
 * as him. The product already treats the personalised URL as non-propagable in three
 * other places: `generateMetadata` sets `robots: noindex` **only** when `?to=` is
 * present, `app/robots.ts` disallows `/i/`, and the guest-message layer's own name for
 * the code-less form is "the general link".
 *
 * `location.href.split("?")[0]` is also wrong. It drops the query but keeps the path,
 * so on `/i/<slug>/preview` — where a host proofreads — it shares a preview URL.
 *
 * ## Rebuilt, not filtered
 *
 * The slug is located by its `/i/` segment and the URL is reassembled from origin plus
 * slug. Every query parameter, the fragment, and any trailing path segment are gone
 * **by construction** rather than by a filter somebody has to keep in step with a list
 * of parameter names. It also yields the *correct* public URL when the host is
 * proofreading at `/i/<slug>/preview`, which a filter would not.
 *
 * Exported and pure so it can be unit-tested. The block's serialized `script` carries
 * an inlined copy — a script has no module scope, so it cannot import — and the test
 * for this function is what the copy is checked against.
 */
export const canonicalInvitationUrl = (
  origin: string,
  pathname: string,
): string => {
  if (!origin) return "";

  const parts = pathname.split("/").filter(Boolean);
  // Located by segment, **not** `parts[parts.length - 1]`. That is what
  // `slugFromPath` in the wishes block does, and on `/i/<slug>/preview` it returns
  // "preview".
  const marker = parts.indexOf("i");
  const slug = marker >= 0 ? parts[marker + 1] : parts[parts.length - 1];

  if (!slug) return "";
  return `${origin}/i/${slug}`;
};
