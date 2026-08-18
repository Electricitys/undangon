/**
 * Shapes returned by the billing endpoints. Hand-mirrored rather than generated:
 * `GET /teams/:id/entitlements` is a custom handler, so `payload-types.ts` knows
 * nothing about it.
 */

/** Mirrors `Entitlements` in `apps/api/src/utils/entitlements.ts`. */
export type Entitlements = {
  maxInvitations: number | null;
  maxTemplates: number | null;
  /**
   * Reusable sections a space may save. Capped for *every* customer, not just
   * designers — saving a block is an ordinary editing action, so without a
   * ceiling the free tier is a row per click.
   */
  maxBlocks: number | null;
  storageMb: number | null;
  seats: number;
  removeWatermark: boolean;
  /**
   * Saved guests **per invitation**, not per team — a space running three
   * weddings does not share one pool. `0` means no saved guest list at all,
   * which is the free tier, and is a distinct state from a low cap: those
   * customers still get the message composer, one guest at a time, uncapped.
   */
  maxGuests: number | null;
  guestCheckin: boolean;
  /** Unlocks every `included` marketplace item — templates *and* blocks. */
  marketplaceAccess: boolean;
  /**
   * Lets this team list things for sale — templates, blocks and packs alike.
   * The name predates blocks; renaming a plan feature is a migration under live
   * subscribers for no behavioural gain.
   */
  canSellTemplates: boolean;
  planSlug: string;
  planName: string;
  planId: number | null;
  subscriptionId: number | null;
  status: string | null;
  currentPeriodEnd: string | null;
  /**
   * `subscription` — a live paid plan. `default` — the tier flagged `isDefault`
   * in the database. `fallback` — no default plan exists, so the hardcoded floor
   * applied. The last one is worth surfacing to an operator: it means the price
   * list is misconfigured, not that the user did anything.
   */
  source: "subscription" | "default" | "fallback";
};

export type TeamUsage = {
  invitations: number;
  templates: number;
  storageMb: number;
  seats: number;
};

/** Response of `GET /teams/:id/entitlements`. */
export type EntitlementsResponse = {
  teamId: number;
  isPersonal: boolean;
  entitlements: Entitlements;
  usage: TeamUsage;
};

/**
 * Mirrors `orderSummary` in `apps/api/src/collections/Orders/open-order.ts` —
 * the compact shape both `POST /orders/request` and `PATCH /orders/cancel/:id`
 * return, and what the 409 conflict body carries.
 */
export type OrderSummary = {
  id: number;
  orderNumber: string;
  status: string;
  type: string;
  amountCents: number;
  currency: string;
  createdAt?: string | null;
  /**
   * The space a `team_create` order buys. Null on every other type — the team
   * does not exist until the order is paid, so there is no relationship to name
   * it with.
   */
  teamName?: string | null;
  plan: { id: number; name: string; slug: string } | null;
};

/** The conflict detail carried inside `errors[0]` of the 409 body. */
export type OrderConflict = {
  code: "order_already_open";
  message: string;
  order: OrderSummary;
  /** They asked for the very plan already ordered, not a different one. */
  isSameRequest: boolean;
};

/**
 * Pulls the conflict detail out of whatever the data provider threw.
 *
 * `@payloadcms/sdk` rejects a non-2xx with a `PayloadSDKError` carrying `status`
 * and `errors` — and **only** those, plus `message`. Any other top-level key of
 * the response body is dropped, and the `response` it attaches has already been
 * read. So the detail lives in `errors[0]` on the API side and is read from there
 * here; looking for it at the top level would always find nothing.
 */
export const orderConflictFrom = (err: unknown): OrderConflict | null => {
  const candidate = (err as { errors?: unknown[] } | null)?.errors?.[0];
  if (
    typeof candidate === "object" &&
    candidate !== null &&
    (candidate as OrderConflict).code === "order_already_open" &&
    (candidate as OrderConflict).order
  ) {
    return candidate as OrderConflict;
  }
  return null;
};

/**
 * Is this space on the free tier?
 *
 * `source` is the honest test, not the plan slug: a space is on a paid plan only
 * when a live subscription resolved it. `default` means the tier flagged
 * `isDefault` applied, and `fallback` means not even that existed — both are
 * "free" from the customer's side, and slug-matching `"free"` would miss the
 * second and break the moment an operator renames the default tier.
 *
 * One home for the rule, because two surfaces state it: the badge on `/billing`
 * and the upgrade entry in the sidebar user menu.
 */
export const isFreeTier = (
  entitlements: Pick<Entitlements, "source"> | null | undefined,
): boolean => entitlements != null && entitlements.source !== "subscription";
