/**
 * Grouping and ordering for the font picker's 2,000-family list.
 *
 * ## Why this is a pure module, and why it lives here
 *
 * The picker itself is in `apps/web` (it fetches from the Fontsource API and
 * renders base-ui's virtualised combobox), but everything worth testing about it
 * is arithmetic on a list: which bucket a family falls in, what order the buckets
 * come in, and where the group headers land once the user has typed a filter.
 * That arithmetic is here, next to `blocks/types.ts`'s `FontFamily` — which is
 * already this package's description of a persisted font descriptor — so it runs
 * in the existing vitest suite instead of needing a browser or new test infra.
 *
 * ## Two functions, one invariant between them
 *
 * `orderFontOptions` decides the *display order* and is applied to the full list
 * before base-ui ever sees it. `buildFontRows` inserts the headers and is applied
 * to the **filtered** list on every keystroke.
 *
 * They are split that way because of how base-ui's combobox is wired:
 *
 * - Its `items` prop defines the keyboard index space, and `ArrowDown` walks that
 *   space in order. So visual order *is* index order — reordering rows at render
 *   time would make the highlight jump around the screen. Hence: order the
 *   `items` array itself.
 * - Its filter preserves input order (`AriaCombobox`'s `filteredItems` is a plain
 *   `for…of` push), so sections stay contiguous after filtering. Hence:
 *   `buildFontRows` can find every group boundary in one pass, and a group whose
 *   every member was filtered out simply emits no header.
 *
 * Headers are rows here but never `items` — a header must not occupy an index,
 * because base-ui builds `aria-activedescendant` as `${rootId}-${index}` from the
 * item index space, and arrow keys must never land on a heading.
 */

import { fontNames, type FontFamily } from "../blocks/types";

/** The five categories Fontsource actually returns, plus the fold-everything-else bucket. */
export type FontCategoryId =
  | "sans-serif"
  | "serif"
  | "display"
  | "handwriting"
  | "monospace"
  | "other";

export type FontCategory = {
  id: FontCategoryId;
  label: string;
  order: number;
};

/**
 * Orders leave gaps of ten so a category can be slotted between two others
 * without renumbering the rest — the same convention as `blocks/categories.ts`.
 *
 * `other` is last and absorbs both of Fontsource's long-tail values: its own
 * `other` (17 families) and `icons` (8). Icon fonts are noise in an invitation
 * editor, and neither bucket is worth a header of its own.
 */
export const FONT_CATEGORIES: readonly FontCategory[] = [
  { id: "sans-serif", label: "Sans serif", order: 10 },
  { id: "serif", label: "Serif", order: 20 },
  { id: "display", label: "Display", order: 30 },
  { id: "handwriting", label: "Handwriting", order: 40 },
  { id: "monospace", label: "Monospace", order: 50 },
  { id: "other", label: "Other", order: 60 },
];

const OTHER = FONT_CATEGORIES[FONT_CATEGORIES.length - 1]!;

/** The pinned section's heading. Also the phrase the e2e spec looks for. */
export const USED_FONTS_LABEL = "Used in this template";

/**
 * Fontsource's `category` string → one of ours. An unrecognised or missing value
 * sinks into `other` rather than inventing a group: the field is free text on the
 * API's side, and a typo must not produce a one-family header.
 */
export const fontCategoryOf = (raw?: string | null): FontCategory => {
  const key = String(raw ?? "")
    .trim()
    .toLowerCase();
  return FONT_CATEGORIES.find((category) => category.id === key) ?? OTHER;
};

/** The minimum an option must expose to be grouped. The picker's option is wider. */
export type FontOptionLike = {
  id: string;
  label: string;
  category?: string;
};

export type FontRow<TItem> =
  | { kind: "header"; key: string; label: string; count: number }
  | {
      kind: "item";
      key: string;
      item: TItem;
      /** Position in the *item* index space — base-ui's, not the row array's. */
      index: number;
      /** Accessible name: the family plus the section it sits in. */
      ariaLabel: string;
      /** True while this row is in the pinned section. */
      pinned: boolean;
    };

/**
 * The family name inside anything the picker or a saved project might carry:
 * `"Poppins"`, `"'Poppins', sans-serif"`, `'"Playfair Display", serif'`.
 */
const familyOf = (raw: string): string =>
  (raw.split(",")[0] ?? "")
    .replace(/["']/g, "")
    .trim()
    .toLowerCase();

/**
 * A predicate for "this project has already loaded that font".
 *
 * Matches on the Fontsource id first, then on any family name the descriptor
 * carries — `fontNames` exists because a project saved before the picker did
 * carries a bare `{ name, value }`, and that project's fonts should still pin.
 */
export const usedFontMatcher = (
  used: readonly FontFamily[] | undefined,
): ((option: FontOptionLike) => boolean) => {
  const ids = new Set<string>();
  const families = new Set<string>();

  for (const font of used ?? []) {
    if (font?.id != null) ids.add(String(font.id).toLowerCase());
    for (const name of fontNames(font ?? {})) families.add(familyOf(name));
  }

  if (!ids.size && !families.size) return () => false;

  return (option) =>
    ids.has(option.id.toLowerCase()) || families.has(familyOf(option.label));
};

/**
 * Display order: fonts this project already loaded first — newest first, so the
 * one you just picked is the one at the top — then the categories in
 * `FONT_CATEGORIES` order, each keeping the catalogue's own (alphabetical) order
 * inside it.
 *
 * A used font appears **only** in the pinned section. Listing it twice would make
 * the same family two rows in one index space, which reads as a duplicate and
 * costs two `ArrowDown`s to walk past.
 */
export const orderFontOptions = <TItem extends FontOptionLike>(
  options: readonly TItem[],
  used: readonly FontFamily[] | undefined,
): TItem[] => {
  const isUsed = usedFontMatcher(used);

  const byId = new Map<string, TItem>();
  const byFamily = new Map<string, TItem>();
  for (const option of options) {
    if (!byId.has(option.id.toLowerCase())) byId.set(option.id.toLowerCase(), option);
    const family = familyOf(option.label);
    if (!byFamily.has(family)) byFamily.set(family, option);
  }

  // Walked in reverse so the most recently registered font pins first. The
  // plugin's registry is insertion-ordered, and `project:load` replays a saved
  // project in save order, so "last" is "most recent" in both cases.
  const pinned: TItem[] = [];
  const seen = new Set<TItem>();
  for (let i = (used?.length ?? 0) - 1; i >= 0; i -= 1) {
    const font = used![i]!;
    const option =
      (font.id != null ? byId.get(String(font.id).toLowerCase()) : undefined) ??
      fontNames(font)
        .map((name) => byFamily.get(familyOf(name)))
        .find(Boolean);
    if (option && !seen.has(option)) {
      seen.add(option);
      pinned.push(option);
    }
  }

  const buckets = new Map<FontCategoryId, TItem[]>();
  for (const option of options) {
    if (seen.has(option) || isUsed(option)) continue;
    const { id } = fontCategoryOf(option.category);
    const bucket = buckets.get(id);
    if (bucket) bucket.push(option);
    else buckets.set(id, [option]);
  }

  const rest = [...FONT_CATEGORIES]
    .sort((a, b) => a.order - b.order)
    .flatMap((category) => buckets.get(category.id) ?? []);

  return [...pinned, ...rest];
};

/**
 * Insert a header wherever the section changes. `ordered` is base-ui's *filtered*
 * items, so `index` is the live index space and the caller can hand it straight
 * to `<Combobox.Item index={…}>`.
 */
export const buildFontRows = <TItem extends FontOptionLike>(
  ordered: readonly TItem[],
  used: readonly FontFamily[] | undefined,
): FontRow<TItem>[] => {
  const isUsed = usedFontMatcher(used);
  const rows: FontRow<TItem>[] = [];

  let openSection: string | null = null;
  let openHeader: { kind: "header"; key: string; label: string; count: number } | null =
    null;

  ordered.forEach((item, index) => {
    const pinned = isUsed(item);
    const section = pinned ? "used" : fontCategoryOf(item.category).id;

    if (section !== openSection) {
      openSection = section;
      openHeader = {
        kind: "header",
        key: `header:${section}`,
        label: pinned ? USED_FONTS_LABEL : fontCategoryOf(item.category).label,
        count: 0,
      };
      rows.push(openHeader);
    }

    if (openHeader) openHeader.count += 1;
    rows.push({
      kind: "item",
      key: `item:${item.id}`,
      item,
      index,
      ariaLabel: `${item.label}, ${
        pinned ? USED_FONTS_LABEL : fontCategoryOf(item.category).label
      }`,
      pinned,
    });
  });

  return rows;
};
