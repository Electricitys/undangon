/**
 * A style declaration bound to a data value, per element — and therefore per
 * **row** of a repeat.
 *
 * ## Why a marker attribute and not a style
 *
 * A designer binds `background-color` in the Style panel and expects it to follow
 * the row. It cannot go where a style normally goes: `avoidInlineStyle` is on, so
 * `setStyle` writes an `#id` CSS rule, a `CssRule` has no `collectionsStateMap`,
 * and every row of a repeat shares the template's id. Measured, that produces one
 * rule holding whichever row resolved last, on every row.
 *
 * What *is* per-row is a resolver in **`attributes`**: `updateSymbolOverride` adds
 * `'attributes'` to the per-instance symbol override list as soon as one key inside
 * it holds a collection resolver, and — the part that decided this design — a
 * re-resolve fires `change:attributes`, which is the only channel the **view**
 * listens to. A resolver in a *prop* is equally per-row and fires nothing a view
 * hears, so the canvas silently keeps the old value ([ADR 0038]).
 *
 * So a bound style is stored as `data-srg-style-<property>` holding the resolver,
 * and hoisted back into a real declaration at the two points that matter: the
 * published page (here, through `getHtml`'s `attributes` callback) and the canvas
 * (`plugins/BoundStyles`).
 *
 * ⚠️ **The marker can never be called `style`.** `Component.attrUpdated` harvests a
 * `style` attribute into `setStyle` and deletes it, which lands it back in the
 * shared `#id` rule — the exact thing this exists to avoid.
 *
 * ⚠️ **A node carrying one must declare its classes in `classes`**, never in
 * `attributes.class`: `initClasses` lifts `class` out of already-evaluated
 * attributes and the resolver's listener is dropped from the *saved* document.
 * Live elements are safe (GrapesJS lifts it at construction); this binds authored
 * definitions. The fence is `render/attribute-resolver.test.ts`.
 */

/** Prefix of the attribute a bound style is stored in. */
export const BOUND_STYLE_ATTR_PREFIX = "data-srg-style-";

/** `background-color` → `data-srg-style-background-color`. */
export const boundStyleAttr = (property: string): string =>
  `${BOUND_STYLE_ATTR_PREFIX}${property}`;

/**
 * The CSS property a marker names, or `undefined` for anything else.
 *
 * Returns `undefined` for the bare prefix as well, so a malformed attribute can
 * never produce an empty declaration like `:#8a9a5b`.
 */
export const boundStyleProperty = (attribute: string): string | undefined => {
  if (!attribute.startsWith(BOUND_STYLE_ATTR_PREFIX)) return undefined;
  const property = attribute.slice(BOUND_STYLE_ATTR_PREFIX.length);
  return property.length ? property : undefined;
};

/** Whether this attribute bag carries any bound style at all. */
export const hasBoundStyle = (attributes: Record<string, unknown>): boolean =>
  Object.keys(attributes).some((key) => boundStyleProperty(key) !== undefined);

type Attributes = Record<string, unknown>;

/**
 * Turns every marker in an attribute bag into one `style` declaration.
 *
 * Returns the bag **unchanged** when there is no marker. That is not an
 * optimisation: `getHtml`'s `attributes` callback fires for every component
 * including the page wrapper and the collection node — both with an empty bag — so
 * a version of this that always wrote `style` painted the whole page.
 *
 * An existing `style` is **merged**, not replaced, and the bound declarations come
 * last so they win within the attribute. The customer chose the colour; a
 * designer's placeholder must not beat it.
 *
 * Properties are emitted in the bag's own key order, which is stable for a given
 * document but not meaningful — no two markers can name the same property, so
 * order cannot change the result.
 */
export const hoistBoundStyles = (attributes: Attributes): Attributes => {
  if (!hasBoundStyle(attributes)) return attributes;

  const rest: Attributes = {};
  const declarations: string[] = [];

  for (const [key, value] of Object.entries(attributes)) {
    const property = boundStyleProperty(key);
    if (property === undefined) {
      rest[key] = value;
      continue;
    }
    // An unresolved or cleared value emits nothing rather than an empty
    // declaration: a blank row is the normal state of a new repeat row, and
    // `background-color:` with no value is invalid CSS.
    const resolved = typeof value === "string" ? value.trim() : "";
    if (resolved) declarations.push(`${property}:${resolved}`);
  }

  if (!declarations.length) return rest;

  const existing = typeof rest.style === "string" ? rest.style.trim() : "";
  const prefix = existing ? `${existing.replace(/;\s*$/, "")};` : "";

  return { ...rest, style: `${prefix}${declarations.join(";")}` };
};
