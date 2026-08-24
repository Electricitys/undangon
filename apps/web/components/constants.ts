/**
 * Environment reads for the browser bundle.
 *
 * These stay as literal `process.env.NEXT_PUBLIC_*` references on purpose: Next
 * substitutes them textually at build time, so a computed lookup
 * (`env[name]`) would compile to `undefined` in the browser. That rules out
 * validating them through `@repo/env` here — the manifest gate runs during
 * `next build` instead (`scripts/check-env.mjs`), and this file's job is only
 * to type the results honestly.
 *
 * The previous `as string` casts were the load-bearing bug they look like: they
 * told the type system a value was present when the variable might be unset, so
 * `undefined` flowed into string positions with no complaint anywhere.
 */
export const PAYLOAD_TOKEN_KEY = process.env.PAYLOAD_TOKEN_KEY || "payload-token";

/** Cookie holding the active space (team id) the user is currently working in. */
export const ACTIVE_SPACE_KEY = "undangon-space";

/**
 * Required — the build fails without it, so the non-null assertion is backed by
 * a check rather than a hope. See `scripts/check-env.mjs`.
 */
export const SERVER_URL = process.env.NEXT_PUBLIC_SERVER_URL!;

/**
 * Origin of the Payload admin UI, for the handful of operator surfaces the panel
 * deliberately does not reimplement (plan CRUD).
 *
 * Deliberately its own variable, and **optional**: `SERVER_URL` is the *proxied*
 * `/api` path the browser calls (`http://localhost:3000/api`), so deriving an
 * admin URL from it produces `…/api/admin/...` — a dead link. Callers must
 * render nothing when this is unset rather than guess; a broken operator link is
 * the same class of defect as the hand-listed footer that shipped
 * `/temrs-of-service`.
 */
export const PAYLOAD_ADMIN_URL = process.env.NEXT_PUBLIC_PAYLOAD_ADMIN_URL;

/**
 * Optional. Unset means the font picker renders family names instead of preview
 * thumbnails, which is the expected state while `font-source` is not deployed —
 * so this is `string | undefined` and callers must handle the gap.
 */
export const FONT_SOURCE_URL = process.env.NEXT_PUBLIC_FONT_SOURCE_URL;
export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || "Undangon";
export const APP_DESCRIPTION = process.env.NEXT_PUBLIC_APP_DESCRIPTION;

export const ROLE_OPTIONS = [
  { label: "SysAdmin", value: "system-admin" },
  { label: "Admin", value: "admin" },
  { label: "User", value: "user" },
  { label: "Designer", value: "designer" },
];

export const roleLabel = (value: string): string =>
  ROLE_OPTIONS.find((role) => role.value === value)?.label ?? value;

/**
 * Badge styling per role, so privilege reads at a glance in a long list.
 *
 * The two operator roles are the ones worth spotting from across the table;
 * `user` is the default and deliberately quiet.
 */
export const roleBadgeVariant = (
  value: string,
): "default" | "secondary" | "outline" | "destructive" => {
  if (value === "system-admin") return "destructive";
  if (value === "admin") return "default";
  if (value === "designer") return "secondary";
  return "outline";
};

/**
 * Display labels for `templates.category`. Mirrors `TEMPLATE_CATEGORIES` in
 * `apps/api/src/collections/Templates/categories.ts` — the same hand-mirroring
 * `ROLE_OPTIONS` does for `users.roles`. The generated `Template['category']`
 * union keeps the two in step at compile time.
 */
export const TEMPLATE_CATEGORY_OPTIONS = [
  { label: "Wedding", value: "wedding" },
  { label: "Engagement", value: "engagement" },
  { label: "Birthday", value: "birthday" },
  { label: "Baby & Aqiqah", value: "baby" },
  { label: "Graduation", value: "graduation" },
  { label: "Thanksgiving", value: "thanksgiving" },
  { label: "Corporate", value: "corporate" },
  { label: "Other", value: "other" },
];

export const templateCategoryLabel = (value?: string | null): string =>
  TEMPLATE_CATEGORY_OPTIONS.find((c) => c.value === value)?.label ?? "Other";

/**
 * Display labels for `templates.visibility`, mirroring `TEMPLATE_VISIBILITIES` in
 * `apps/api/src/collections/Templates/visibility.ts`. The helper text matters
 * here: "unlisted" is the one state a user cannot guess from its name.
 */
export const TEMPLATE_VISIBILITY_OPTIONS = [
  { label: "Private", value: "private" },
  { label: "Public", value: "public" },
  { label: "Unlisted", value: "unlisted" },
];

export const TEMPLATE_VISIBILITY_HELP: Record<string, string> = {
  private: "Only your space can see it.",
  public: "Listed in the customer catalog and reachable by link.",
  unlisted: "Reachable by link, but not listed in the catalog.",
};

export const templateVisibilityLabel = (value?: string | null): string =>
  TEMPLATE_VISIBILITY_OPTIONS.find((v) => v.value === value)?.label ?? "Private";

/**
 * Display labels for `plans.interval`, mirroring `PLAN_INTERVALS` in
 * `apps/api/src/collections/Plans/features.ts` — the same hand-mirroring
 * `ROLE_OPTIONS` and `TEMPLATE_CATEGORY_OPTIONS` do.
 */
export const PLAN_INTERVAL_LABELS: Record<string, string> = {
  free: "forever",
  one_time: "one-time payment",
  monthly: "per month",
  yearly: "per year",
};

export const planIntervalLabel = (value?: string | null): string =>
  PLAN_INTERVAL_LABELS[value ?? "free"] ?? "";

/**
 * Which kind of space may hold a plan, mirroring `PLAN_KINDS` in
 * `apps/api/src/collections/Plans/features.ts`.
 */
export type PlanKind = "individual" | "team";

/**
 * A plan's kind, with the fallback in one place.
 *
 * `kind` is nullable on rows written before the column existed, and the
 * migration back-fills them from `seats > 1`. Reading an unset value as
 * `individual` is the safe direction: a mislabelled plan drops out of a picker
 * rather than being offered for a space that cannot use it.
 */
export const planKindOf = (plan: { kind?: string | null }): PlanKind =>
  plan.kind === "team" ? "team" : "individual";

/** The only kind of plan a space may hold, from its own personal flag. */
export const spaceKindOf = (isPersonal: boolean): PlanKind =>
  isPersonal ? "individual" : "team";

/** Display labels for `subscriptions.status`. */
export const SUBSCRIPTION_STATUS_LABELS: Record<string, string> = {
  trialing: "Trial",
  active: "Active",
  past_due: "Payment pending",
  canceled: "Canceled",
  expired: "Expired",
};

/**
 * Statuses that actually grant a plan's entitlements — mirrors
 * `LIVE_SUBSCRIPTION_STATUSES` in
 * `apps/api/src/collections/Subscriptions/statuses.ts`. `past_due` is
 * deliberately excluded there, so it must be excluded here too or the panel would
 * show a plan the server does not honour.
 */
export const isLiveSubscriptionStatus = (status?: string | null): boolean =>
  status === "active" || status === "trialing";

/**
 * Display labels for `blocks.role` — mirrors `BLOCK_ROLES` in
 * `apps/api/src/collections/Blocks/roles.ts`, **in the same order**, because
 * that order is the reading order of an invitation and it is what groups the
 * editor's library panel. A role missing here would render as its raw slug.
 */
export const BLOCK_ROLE_LABELS: Record<string, string> = {
  cover: "Cover",
  header: "Header",
  hero: "Hero",
  story: "Our story",
  gallery: "Gallery",
  agenda: "Agenda",
  location: "Location",
  rsvp: "RSVP",
  wishes: "Wishes",
  gift: "Gift",
  countdown: "Countdown",
  quote: "Quote",
  footer: "Footer",
  divider: "Divider",
  other: "Other",
};

export const blockRoleLabel = (role?: string | null): string =>
  BLOCK_ROLE_LABELS[role ?? "other"] ?? role ?? "Other";

/**
 * Display labels for `listing.model`, shared by the shop, the catalog and the
 * editor's block panel. `included` reads as a plan benefit rather than a price
 * because that is what a buyer is deciding about.
 */
export const LISTING_MODEL_LABELS: Record<string, string> = {
  free: "Free",
  included: "With a plan",
  exclusive: "Paid",
};

/**
 * Whether a designer may put a price on a single item (`listing.model:
 * 'exclusive'`). Mirrors `PAID_ITEMS_ENABLED` in
 * `apps/api/src/marketplace/paid-items.ts`, which is where the reasoning lives
 * and — importantly — where the rule is *enforced*.
 *
 * **This constant hides a choice; it never grants one.** The API refuses a priced
 * listing and a purchase order on its own flag, so if the two ever drift the
 * failure is a UI that offers something the server rejects — visible, and safe in
 * the direction that matters. Two env vars rather than one shared source because
 * the web app cannot read the API's environment, and inventing a config endpoint
 * for a boolean that flips once would be the more expensive mistake.
 *
 * Deliberately **not** used to hide price *display*. `LISTING_MODEL_LABELS`,
 * `priceLabel`, the block tiles and the operator queue all keep rendering what
 * the data says, so a row listed before this landed still reads honestly.
 */
export const MARKETPLACE_PAID_ITEMS_ENABLED =
  process.env.NEXT_PUBLIC_MARKETPLACE_PAID_ITEMS === "on";

/** Display labels for `orders.status`. */
export const ORDER_STATUS_LABELS: Record<string, string> = {
  pending: "Awaiting payment",
  paid: "Paid",
  canceled: "Canceled",
  refunded: "Refunded",
};

/**
 * Badge styling for an order status. Shared because `/billing` and
 * `/admin/orders` show the same ledger to two audiences and must colour it the
 * same way.
 */
export const orderStatusVariant = (
  status?: string | null,
): "default" | "secondary" | "outline" =>
  status === "paid" ? "default" : status === "pending" ? "secondary" : "outline";

/**
 * Money for display. Prices are stored in minor units platform-wide
 * (`priceCents`), but IDR has no circulating subunit — so rendering
 * `amount / 100` as rupiah is correct and rendering it as cents is not.
 */
export const formatPrice = (
  cents?: number | null,
  currency = "IDR",
): string => {
  const major = (cents ?? 0) / 100;
  try {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(major);
  } catch {
    return `${currency} ${major.toLocaleString("id-ID")}`;
  }
};

/**
 * Named role groups, so the customer/designer split is expressed once instead of
 * being re-spelled at every gate. Used by both the server guards
 * (`requireRole`) and the sidebar predicates, which must agree — a menu item
 * visible to a role the route rejects is a dead link.
 */
/**
 * May author templates: the supply side. `system-admin` is deliberately excluded
 * — it is a platform-operator role, and today's nav already hides both Templates
 * and Invitations from it.
 */
export const DESIGNER_ROLES = ["designer", "admin"];
/** May administer the platform (users, global settings). */
export const ADMIN_ROLES = ["system-admin", "admin"];

export default {
  SERVER_URL,
  FONT_SOURCE_URL,
  APP_NAME,
  ROLE_OPTIONS,
  PAYLOAD_TOKEN_KEY,
};
