/**
 * Every distinct class token in a rendered document, as Tailwind would see it.
 *
 * ## Why this is not just `split(/\s+/)`
 *
 * `getHtml()` runs every string attribute value through GrapesJS's
 * `escapeAttrValue`, which replaces `&`, `<`, `>` and `"` with entities. So a
 * component carrying the perfectly ordinary Tailwind class
 * `[&::-webkit-scrollbar]:hidden` serialises as
 *
 * ```html
 * class="[&amp;::-webkit-scrollbar]:hidden"
 * ```
 *
 * A browser un-escapes that back to `&` while parsing, which is why the editor
 * canvas — where the Tailwind browser JIT scans the **live DOM** — renders it
 * correctly. The published page compiles from the **serialised string**, and
 * `[&amp;::-webkit-scrollbar]:hidden` is not a valid arbitrary variant (no
 * leading `&`), so Tailwind emitted nothing and the class silently did nothing.
 *
 * That is the exact canvas-vs-production divergence `tailwind-runtime.ts` exists
 * to kill, reappearing one level down, and it applied to every arbitrary variant
 * a designer could type — `[&>*]:gap-4`, `[&:hover]:scale-105`, `[&_p]:mt-2`.
 *
 * ## The decode order is load-bearing
 *
 * `&amp;` is decoded **last**. Decoding it first would turn the escaped form of a
 * literal `&gt;` — which serialises as `&amp;gt;` — into `>`, so a class that
 * genuinely contained the text `&gt;` would come back out as something else. Every
 * other entity is unambiguous once `&amp;` is still intact, which is what makes
 * "everything else, then `&amp;`" the only correct order.
 *
 * ## Why it lives here and not in `apps/web`
 *
 * It has to agree with whatever `getHtml()` does about escaping, so it belongs
 * next to the renderer that produced the markup rather than next to the consumer.
 * `apps/web` also has no vitest, and this is a pure function worth testing against
 * real `editor.getHtml()` output.
 */

/** Matches the value of every `class` attribute in the rendered markup. */
const CLASS_ATTR_RE = /class="([^"]*)"/g;

/**
 * The entities GrapesJS can emit inside an attribute value, in decode order.
 *
 * `escapeAttrValue` produces the first three plus `&quot;`; `escapeAltQuoteAttrValue`
 * produces `&apos;` instead of `&quot;`; the general `mixins_escape` adds the numeric
 * forms. All are listed because the cost of an unused entry is nothing and the cost
 * of a missing one is a class that vanishes only after publish.
 */
const ENTITIES: readonly (readonly [RegExp, string])[] = [
  [/&lt;/g, "<"],
  [/&gt;/g, ">"],
  [/&quot;/g, '"'],
  [/&apos;/g, "'"],
  [/&#0?39;/g, "'"],
  [/&#96;/g, "`"],
  // Last. See the docblock.
  [/&amp;/g, "&"],
];

const decodeEntities = (value: string): string => {
  // The overwhelmingly common case is a class list with no entity at all.
  if (!value.includes("&")) return value;
  let out = value;
  for (const [pattern, replacement] of ENTITIES) {
    out = out.replace(pattern, replacement);
  }
  return out;
};

/**
 * Every distinct class token in `html`, entity-decoded.
 *
 * Deliberately naive beyond the decode: Tailwind's own `build()` silently ignores
 * candidates that are not utilities, so passing it `srg-gift-account` alongside
 * `flex` costs a lookup and produces nothing. Filtering here would mean
 * re-implementing Tailwind's parser to save that lookup.
 */
export const extractClassCandidates = (html: string): string[] => {
  const found = new Set<string>();
  for (const match of html.matchAll(CLASS_ATTR_RE)) {
    for (const token of decodeEntities(match[1]!).split(/\s+/)) {
      if (token) found.add(token);
    }
  }
  return [...found];
};
