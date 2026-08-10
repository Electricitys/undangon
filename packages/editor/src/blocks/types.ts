/**
 * The block fragment format — a slice of a GrapesJS project that can be saved,
 * sold, and dropped into any other project.
 *
 * Deliberately framework-free and dependency-free so both sides of the wire can
 * import it: the editor serializes into it, the Payload API validates against it,
 * and `apps/web` renders from it.
 */

/** Bump when the shape changes in a way a reader must branch on. */
export const BLOCK_FRAGMENT_VERSION = 1;

/**
 * A GrapesJS component definition object.
 *
 * Loosely typed on purpose — GrapesJS's own definition shape is open, and every
 * registered component type contributes its own keys. The one property this
 * codebase cares about structurally is `components`, and the one thing it cares
 * about is that it is **not a string**. See `validate.ts`.
 */
export type ComponentDefinition = {
  type?: string;
  tagName?: string;
  content?: unknown;
  components?: ComponentDefinition[] | unknown;
  attributes?: Record<string, unknown>;
  [key: string]: unknown;
};

/** A GrapesJS CSS rule, as it appears in project data's `styles` array. */
export type StyleRule = {
  selectors?: unknown[];
  selectorsAdd?: string;
  style?: Record<string, unknown>;
  mediaText?: string;
  atRuleType?: string;
  [key: string]: unknown;
};

/**
 * A font descriptor as the font-picker plugin persists it under
 * `projectData.fontFamilies` — a `FontSourceItemResponse`, keyed by `id` and
 * naming the CSS family in `family`. Typed loosely here because this module must
 * not depend on the plugin (which lives in `apps/web`), and because a project
 * saved before the picker existed may carry a bare `{ name, value }` pair.
 */
export type FontFamily = {
  id?: string | number;
  family?: string;
  name?: string;
  value?: string;
  [key: string]: unknown;
};

/** Every string this descriptor might appear as inside a `font-family` value. */
export const fontNames = (font: FontFamily): string[] =>
  [font.family, font.name, font.value].filter(
    (value): value is string => typeof value === "string" && value.length > 0,
  );

/** Stable identity for dedupe: the id if there is one, else the family name. */
export const fontKey = (font: FontFamily): string =>
  font.id != null ? String(font.id) : (fontNames(font)[0] ?? "");

/** Provenance only. Media is never relationally linked from project JSON. */
export type FragmentAsset = {
  src: string;
  mediaId?: number;
};

export type BlockFragment = {
  version: number;
  /** Component *definitions*. Never an HTML string — see `validate.ts`. */
  components: ComponentDefinition[];
  /** Rules whose selectors the components use, already namespaced. */
  styles: StyleRule[];
  /** Only the families the styles actually reference. */
  fontFamilies: FontFamily[];
  assets: FragmentAsset[];
};

export const emptyFragment = (): BlockFragment => ({
  version: BLOCK_FRAGMENT_VERSION,
  components: [],
  styles: [],
  fontFamilies: [],
  assets: [],
});
