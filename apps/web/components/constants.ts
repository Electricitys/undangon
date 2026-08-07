export const PAYLOAD_TOKEN_KEY =
  (process.env.PAYLOAD_TOKEN_KEY as string) || "payload-token";

/** Cookie holding the active space (team id) the user is currently working in. */
export const ACTIVE_SPACE_KEY = "undangon-space";

export const SERVER_URL = process.env.NEXT_PUBLIC_SERVER_URL as string;
export const FONT_SOURCE_URL = process.env
  .NEXT_PUBLIC_FONT_SOURCE_URL as string;
export const APP_NAME =
  (process.env.NEXT_PUBLIC_APP_NAME as string) || "Undangon";
export const APP_DESCRIPTION = process.env
  .NEXT_PUBLIC_APP_DESCRIPTION as string;

export const ROLE_OPTIONS = [
  { label: "SysAdmin", value: "system-admin" },
  { label: "Admin", value: "admin" },
  { label: "User", value: "user" },
  { label: "Designer", value: "designer" },
];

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
