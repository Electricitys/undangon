/**
 * Guest messages — the `{{ path }}` templating behind the WhatsApp composer.
 *
 * A host writes one message and sends it to three hundred people, each with their
 * own name and their own link. That needs string interpolation, which this
 * codebase did not have: the editor's binding is GrapesJS' `data-variable`
 * resolver operating on components, and there is no way to point it at a chunk of
 * plain text destined for a chat app.
 *
 * ## One dialect, not two
 *
 * The token syntax is `{{ path }}` where `path` is **the same path a designer
 * binds in the editor** — `{{guest.values.name}}`, `{{content.values.brideName}}`.
 * The alternative was a friendlier private vocabulary (`{{name}}`), which would
 * have meant two things called "the variable for the guest's name" that resolve
 * differently, and a support answer that starts with "it depends where you are".
 * The composer inserts tokens from a picker, so nobody types the long form
 * anyway; what the length buys is that the string a host reads in the composer
 * means the same thing as the binding they see on the canvas.
 *
 * ## Unresolvable tokens render empty
 *
 * Deliberately the same rule as content-field bindings, and for a sharper reason
 * here: a leaked `{{brideName}}` in a message already delivered to three hundred
 * phones cannot be taken back. An empty gap is a typo; a visible token is an
 * embarrassment with a permanent record. The picker exists so the gap is rare.
 *
 * Pure and dependency-free — no React, no `grapesjs` — so the composer, a server
 * component and `apps/api` can all render the same string.
 */

import { readContentFields } from "../content-fields";
import { GUEST_FIELDS, GUEST_DS_ID, GUEST_RECORD_ID } from "../guest-fields";

/**
 * `{{ a.b.c }}` — whitespace tolerated inside the braces because people paste
 * these around, dots and underscores only because that is exactly what a binding
 * path is (see `CONTENT_FIELD_NAME_RE`).
 */
const TOKEN_RE = /\{\{\s*([A-Za-z_][A-Za-z0-9_.]*)\s*\}\}/g;

/** Everything a template may reference, in one object. */
export type MessageContext = {
  guest?: Record<string, unknown> | null;
  content?: Record<string, unknown> | null;
  invitation?: { title?: string | null; url?: string | null } | null;
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Walks a dotted path.
 *
 * Hand-rolled rather than lodash `get` to keep this module dependency-free — and
 * because the guard on each step matters: a path that runs off the end of the
 * object must yield `undefined`, not throw, since the template is user-authored
 * text and a typo in it is an ordinary event, not a fault.
 */
const resolvePath = (root: unknown, path: string): unknown => {
  let current: unknown = root;
  for (const segment of path.split(".")) {
    if (!isRecord(current)) return undefined;
    current = current[segment];
  }
  return current;
};

/**
 * Flattens the context into the shape paths are written against.
 *
 * `guest` and `content` are nested under a `values` record so the paths match the
 * data sources exactly (`guest.values.name`), while `invitation` is flat
 * (`invitation.title`) because it is not a data source at all — it is the
 * document, and inventing a fake record id for it would be a worse lie than the
 * inconsistency.
 */
const buildRoot = (ctx: MessageContext): Record<string, unknown> => ({
  [GUEST_DS_ID]: { [GUEST_RECORD_ID]: ctx.guest ?? {} },
  content: { values: ctx.content ?? {} },
  invitation: {
    title: ctx.invitation?.title ?? "",
    url: ctx.invitation?.url ?? "",
  },
});

/**
 * Substitutes every `{{ path }}` in `body`.
 *
 * `null` and `undefined` both render as an empty string — a guest with no
 * salutation is the common case, not an error — and everything else is
 * `String()`-ed, so a number field lands as digits rather than `[object Object]`.
 */
export const renderMessageTemplate = (
  body: string,
  ctx: MessageContext,
): string => {
  const root = buildRoot(ctx);
  return body.replace(TOKEN_RE, (_match, path: string) => {
    const value = resolvePath(root, path);
    if (value === undefined || value === null) return "";
    // A repeatable field resolves to an array of rows, and `String()` on that is
    // `"[object Object],[object Object]"` — the single worst thing this function
    // could put in front of three hundred guests. Anything that is not a
    // primitive renders empty, for the same reason an unresolvable path does:
    // a blank is recoverable, a leak already delivered is not. `messageTokens`
    // does not offer these, so reaching here means a hand-typed path.
    if (typeof value === "object") return "";
    return String(value);
  });
};

/** Every `{{ path }}` a template mentions, in order, without duplicates. */
export const usedTokens = (body: string): string[] => {
  const seen = new Set<string>();
  for (const match of body.matchAll(TOKEN_RE)) {
    const path = match[1];
    if (path) seen.add(path);
  }
  return [...seen];
};

export type TokenDef = {
  /** The full path, ready to insert between braces. */
  path: string;
  /** What the picker shows. */
  label: string;
  /** Picker section: guest details, the designer's fields, or the invitation. */
  group: "guest" | "content" | "invitation";
};

const INVITATION_TOKENS: readonly TokenDef[] = [
  { path: "invitation.title", label: "Invitation title", group: "invitation" },
  { path: "invitation.url", label: "Invitation link", group: "invitation" },
];

/**
 * The picker's contents for one invitation.
 *
 * Content-field tokens are derived from `readContentFields(projectData)`, so the
 * designer's own labels ("Nama mempelai wanita") are what the host sees — there
 * is no second list to keep in step, and a field added to a template shows up in
 * the composer of every invitation made from it without any further wiring.
 */
export const messageTokens = (projectData: unknown): TokenDef[] => [
  ...GUEST_FIELDS.map(
    (field): TokenDef => ({
      path: `${GUEST_DS_ID}.${GUEST_RECORD_ID}.${field.name}`,
      label: field.label,
      group: "guest",
    }),
  ),
  ...readContentFields(projectData)
    // A repeater holds N rows, and a WhatsApp message has nowhere to put them.
    // Offering it would only let a host pick a token that renders empty.
    .filter((field) => field.control !== "repeater")
    .map(
      (field): TokenDef => ({
        path: `content.values.${field.name}`,
        label: field.label,
        group: "content",
      }),
    ),
  ...INVITATION_TOKENS,
];

/**
 * Normalises an Indonesian phone number to the msisdn `wa.me` expects.
 *
 * `wa.me/<number>` takes digits only, with the country code and **no** leading
 * `+` or `0`. Hosts type numbers however they were saved in their contacts —
 * `0812-3456-7890`, `+62 812 3456 7890`, `62812.3456.7890` — and all three have
 * to reach the same person, because the alternative is a link that silently opens
 * a chat with nobody.
 *
 * Returns `null` rather than a guess when there is nothing usable, so the caller
 * can hide the WhatsApp button instead of offering a broken one.
 */
export const toMsisdn = (
  phone?: string | null,
  defaultCountryCode = "62",
): string | null => {
  if (!phone) return null;

  const digits = phone.replace(/\D/g, "");
  if (digits.length < 6) return null;

  // `08…` is how an Indonesian number is written locally; the leading zero is the
  // national trunk prefix and is replaced by the country code, never kept.
  if (digits.startsWith("0")) return `${defaultCountryCode}${digits.slice(1)}`;

  // Already international (the `+` was stripped above, or was never typed).
  if (digits.startsWith(defaultCountryCode)) return digits;

  // A bare subscriber number, or a foreign one. Left as typed: prefixing `62`
  // onto a number that is already, say, Malaysian would produce a valid-looking
  // link to the wrong country.
  return digits;
};

/** The `wa.me` deep link that opens WhatsApp with `text` pre-filled. */
export const whatsappLink = (
  phone: string | null | undefined,
  text: string,
): string | null => {
  const msisdn = toMsisdn(phone);
  if (!msisdn) return null;
  return `https://wa.me/${msisdn}?text=${encodeURIComponent(text)}`;
};
