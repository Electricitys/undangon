/**
 * Making a repeat's rendered rows carry unique `id` attributes.
 *
 * A repeat stores exactly one `data-collection-item`; GrapesJS renders N rows by
 * *cloning* it. The clones copy the template's attributes verbatim — including
 * `id` — so a three-row repeat publishes three elements sharing each id:
 *
 * ```html
 * <div class="srg-repeat-item" id="iimh"><div id="im1q">23456</div><img id="iqeb"/></div>
 * <div id="iimh" class="srg-repeat-item"><div id="im1q">1234</div> <img id="iqeb"/></div>
 * <div id="iimh" class="srg-repeat-item"><div id="im1q">999</div>  <img id="iqeb"/></div>
 * ```
 *
 * That is invalid HTML, and invalid in the way that bites quietly:
 * `getElementById` and every `#anchor` link resolve to the first row only, so a
 * script or a jump link written against a repeat silently addresses row 1 no
 * matter which row the guest touched.
 *
 * ## Why this works on the rendered string, not the component tree
 *
 * The obvious fix — walk the rows and re-mint the ids on the models — cannot
 * work, and the reason is worth writing down before someone tries it again. A
 * collection's rows are **symbol instances of one component**, and GrapesJS
 * overrides only `locked`, `layerable` and `__data_values` per instance. Both
 * the ccid and `attributes` are shared, so every row reports the same id:
 *
 * ```
 * row0 getId=i7hb attrId=i7hb    row1 getId=i7hb attrId=i7hb    row2 getId=i7hb …
 * ```
 *
 * Writing an id onto row 2 therefore writes it onto rows 1 and 3 as well. The
 * rows only become distinct *things* once they are serialized, which is why the
 * rename happens there.
 *
 * Nothing is being repaired in storage, either: the clones are never serialized
 * — `toJSON()` returns the single template item — so there is no saved data to
 * migrate and nothing a designer could fix by re-saving. The duplication exists
 * only in rendered output, which makes rendered output the only place to fix it.
 *
 * ## The rule is "duplicates", not "repeats"
 *
 * Occurrences 2..N of any id get a `-r2`, `-r3` suffix. Stating it that way
 * rather than reaching into collection internals makes it verifiable from the
 * output alone, and makes it provably a no-op on any document that did not have
 * colliding ids to begin with — including every document with no repeat in it.
 *
 * ## Styles are mirrored, never moved
 *
 * `selectorManager: { componentFirst: true }` means the Style Manager writes
 * `#id` rules by default, so a designer who styles anything inside a repeat gets
 * an id rule — which today happens to hit every row *because* the ids collide.
 * Renaming alone would leave rows 2..N unstyled: a fix trading invalid markup
 * for a visibly broken page.
 *
 * So every rule targeting a renamed id is **copied** onto the new ids, through
 * `addRules` on the rule's own `getDeclaration()`. Going via GrapesJS' parser
 * rather than assembling selector text by hand is what keeps states (`:hover`)
 * correct; media queries are carried separately as `mediaText`. The original
 * rule is left alone, so the first row renders exactly as it did before.
 */

import type { CssRule, Editor } from "grapesjs";

/** Every `#id` token in a selector string. */
const ID_TOKEN_RE = /#([A-Za-z0-9_-]+)/g;

/**
 * `id="…"` on an element.
 *
 * Deliberately narrow: a leading space (so it cannot match `data-id=`) and a
 * value restricted to what is legal in a selector without escaping, which is
 * also all GrapesJS ever mints. Raw `<script>`/`<style>` bodies are excluded by
 * the caller, since those are the only places in an export where `<` and `>` are
 * not markup.
 */
const ID_ATTR_RE = /\sid="([A-Za-z0-9_-]+)"/g;

/** `originalId → the ids its 2nd..Nth occurrences were renamed to`, in order. */
export type RenamedIds = Map<string, string[]>;

/** Spans of the document where an `id="…"` match would not be an attribute. */
const RAW_TEXT_RE = /<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;

const rawTextSpans = (html: string): [number, number][] =>
  [...html.matchAll(RAW_TEXT_RE)].map((match) => [
    match.index,
    match.index + match[0].length,
  ]);

/**
 * Renames repeated ids so each element has its own, returning the new document
 * and what was renamed.
 *
 * The first occurrence keeps the original id. It is the one the designer has
 * seen, styled and may have linked to, and holding it fixed means a document
 * with no duplicates comes out byte-identical.
 */
export function withUniqueIds(html: string): {
  html: string;
  renamed: RenamedIds;
} {
  const skip = rawTextSpans(html);
  const inRawText = (index: number) =>
    skip.some(([start, end]) => index >= start && index < end);

  const seen = new Map<string, number>();
  const renamed: RenamedIds = new Map();

  const next = html.replace(ID_ATTR_RE, (match, id: string, index: number) => {
    if (inRawText(index)) return match;

    const count = (seen.get(id) ?? 0) + 1;
    seen.set(id, count);
    if (count === 1) return match;

    const replacement = `${id}-r${count}`;
    const existing = renamed.get(id);
    if (existing) existing.push(replacement);
    else renamed.set(id, [replacement]);

    return match.replace(`"${id}"`, `"${replacement}"`);
  });

  return { html: next, renamed };
}

/** The ids a rule's selector targets. */
const idsTargetedBy = (rule: CssRule): string[] =>
  [...rule.selectorsToString().matchAll(ID_TOKEN_RE)].map((match) => match[1]!);

/**
 * Copies every rule targeting a renamed id onto the new ids.
 *
 * Rules are built by adding a model directly rather than by handing CSS text to
 * `Css.addRules`. The parser behind `addRules` needs the browser's CSSOM — it
 * returns an empty array under `headless: true`, silently, which is the same
 * shape of trap as `DOMParser` being absent in Node. `selectorsAdd` takes a raw
 * selector string, so the rewritten selector goes in whole and no selector model
 * has to be reconstructed.
 *
 * The state (`:hover`) is left baked into that string and deliberately *not*
 * also set as `state`, which would render it twice.
 *
 * Snapshots the rule list first: the loop appends to the collection it reads, so
 * a live read would re-examine each rule it just added and — since the new
 * selector still names a renamed id — copy it again, unbounded.
 */
export function mirrorRulesForRenamedIds(
  editor: Editor,
  renamed: RenamedIds,
): void {
  if (!renamed.size) return;

  const rules = editor.Css.getAll();

  for (const rule of [...rules.models]) {
    const targeted = idsTargetedBy(rule).filter((id) => renamed.has(id));
    if (!targeted.length) continue;

    const style = rule.getStyle();
    if (!style || !Object.keys(style).length) continue;

    const selector = rule.selectorsToString();
    // Rows nest identically, so every id in one selector has the same number of
    // copies; the first decides how many rules to emit.
    const copies = renamed.get(targeted[0]!)!.length;

    for (let row = 0; row < copies; row++) {
      const rewritten = selector.replace(ID_TOKEN_RE, (match, id: string) => {
        const targets = renamed.get(id);
        return targets?.[row] ? `#${targets[row]}` : match;
      });

      rules.add({
        selectors: [],
        selectorsAdd: rewritten,
        style,
        mediaText: rule.get("mediaText"),
        atRuleType: rule.get("atRuleType"),
      } as never);
    }
  }
}
