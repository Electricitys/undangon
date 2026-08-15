import type { Component, Editor } from "grapesjs";
import type {
  BlockFragment,
  ComponentDefinition,
  FontFamily,
  FragmentAsset,
  StyleRule,
} from "./types";
import { BLOCK_FRAGMENT_VERSION, fontNames } from "./types";
import { assertNoHtmlStrings, InvalidFragmentError } from "./validate";
import { COLLECTION_TYPES } from "./collection-item";

/**
 * Turning a selection on the canvas into a portable, sellable block.
 *
 * The hard part is not the markup — `component.toJSON()` gives that — it is the
 * **CSS**. GrapesJS keeps styles in one project-level sheet keyed by selector, and
 * the selectors it generates for individually-styled elements are ids (`#i3fk`)
 * that are unique only within the project they were minted in. Lifting that sheet
 * verbatim into a block produces two failures, and the second is the nasty one:
 *
 * 1. Dropped into a host project, an id can collide with the host's own.
 * 2. Dropped **twice into the same project**, the block collides with itself —
 *    both copies claim one id, so styling one restyles the other.
 *
 * A block is multi-instance by definition, so the second is not an edge case; it
 * is the first thing a customer does with a block they like.
 *
 * The fix is to normalise at save time rather than patch at insert time: every
 * id-keyed rule is rewritten as a **class**-keyed rule under a block-scoped
 * namespace, those classes are written onto the components, and the ids are
 * dropped so GrapesJS mints fresh ones per instance. The result is idempotent —
 * inserting a block twice yields two instances sharing one stylesheet, which is
 * both correct and what a designer expects.
 *
 * Class-based rules are left alone. Classes are already shareable by design, and
 * re-adding an identical rule on insert is a no-op (`deserialize` dedupes).
 */

/** Matches every `#id` and `.class` token in a selector string. */
const TOKEN_RE = /([#.])([A-Za-z0-9_-]+)/g;

type SelectorToken = { kind: "#" | "."; name: string };

const tokensOf = (selector: string): SelectorToken[] => {
  const tokens: SelectorToken[] = [];
  for (const match of selector.matchAll(TOKEN_RE)) {
    tokens.push({ kind: match[1] as "#" | ".", name: match[2]! });
  }
  return tokens;
};

/**
 * Every repeater type. Their live trees hold N rows; their JSON holds one template.
 *
 * `srg-comp-repeat-1` is the plain layout repeat, which `extend`s `data-collection` —
 * so it would have slipped past a `type === "data-collection"` string comparison **by
 * accident** rather than by decision. Naming it here is that decision; see
 * `assertNoCollections` for which half of the reasoning still applies to it.
 */


/** Every component in the subtree, in `toJSON()` order. */
const flatten = (component: Component): Component[] => {
  const out: Component[] = [component];
  component.components().forEach((child: Component) => out.push(...flatten(child)));
  return out;
};

/**
 * Refuses to sell a section containing a repeater.
 *
 * This is a deliberate boundary, not an unimplemented case, and both halves of
 * the reason were measured rather than reasoned about:
 *
 * 1. **A fragment's styles would not survive.** `serializeBlock` emits every rule
 *    in `selectorsAdd` form, and GrapesJS drops a `selectorsAdd`-shaped rule that
 *    targets a collection's template item the moment the collection renders two
 *    or more rows — `components().reset()` runs `core:component-style-clear` on
 *    the outgoing child. The block would arrive at the buyer, look right with one
 *    row, and silently lose its item styling on the second.
 * 2. **The binding would dangle anyway.** A `BlockFragment` carries components,
 *    styles, fonts and assets — deliberately *not* content-field definitions. So
 *    the collection's `content.values.<field>` path names a field the buyer's
 *    project does not declare, and the repeat renders one hidden ghost row.
 *
 * Half-supporting this would ship a block that is broken in two ways a designer
 * cannot see from their own canvas. Refusing names the limit where the designer
 * can still do something about it.
 *
 * ## The plain layout repeat is refused too, on reason 1 alone
 *
 * `srg-comp-repeat-1` iterates the reserved `repeat` source, which is injected into
 * every project — so **reason 2 does not apply to it**: the buyer's path resolves
 * fine. Reason 1 does, unchanged and on its own sufficient: its template item's
 * `selectorsAdd` styling is still wiped the moment a second row renders, so a sold
 * one would look right at count 1 and lose its styling at 2.
 *
 * Recorded because the asymmetry invites exactly one wrong inference — "the binding
 * problem is solved, so this one is sellable" — and the type extends
 * `data-collection`, so a string comparison would have let it through silently.
 */
const assertNoCollections = (nodes: Component[]): void => {
  const found = nodes.find((node) => COLLECTION_TYPES.has(String(node.get("type"))));
  if (!found) return;

  throw new InvalidFragmentError(
    "This section contains a repeatable list, which cannot be saved as a block. " +
      "A block carries no content-field definitions, so the list would have nothing " +
      "to repeat over on whoever uses it, and its styling would not survive the " +
      "second row. Move the repeat outside the section, or save the section without it",
    "components",
  );
};

/** The JSON nodes of a subtree, in the same order `flatten` walks the live tree. */
const flattenJson = (node: ComponentDefinition): ComponentDefinition[] => {
  const out: ComponentDefinition[] = [node];
  const children = node.components;
  if (Array.isArray(children)) {
    for (const child of children) {
      if (child && typeof child === "object") {
        out.push(...flattenJson(child as ComponentDefinition));
      }
    }
  }
  return out;
};

/**
 * The classes on a node, from either place GrapesJS puts them.
 *
 * `toJSON()` emits a `classes` array (of names, or of Selector objects when a
 * selector carries state); a hand-authored definition may instead put them in
 * `attributes.class` as a string or array. Both are valid input to the parser, so
 * both have to be read — and they are re-emitted through `classes` alone, which
 * is the form GrapesJS itself produces.
 */
const classListOf = (node: ComponentDefinition): string[] => {
  const out: string[] = [];

  const fromClasses = (node as { classes?: unknown }).classes;
  if (Array.isArray(fromClasses)) {
    for (const entry of fromClasses) {
      if (typeof entry === "string") out.push(entry);
      else if (entry && typeof entry === "object") {
        const name = (entry as { name?: unknown }).name;
        if (typeof name === "string") out.push(name);
      }
    }
  }

  const fromAttributes = node.attributes?.class;
  if (Array.isArray(fromAttributes)) {
    for (const entry of fromAttributes) if (typeof entry === "string") out.push(entry);
  } else if (typeof fromAttributes === "string") {
    out.push(...fromAttributes.split(/\s+/).filter(Boolean));
  }

  return Array.from(new Set(out));
};

export type SerializeOptions = {
  /**
   * Prefix for generated class names. Pass the block's slug so the classes read
   * as what they are in the published stylesheet; the default is deliberately
   * generic for the "save this before I have named it" path.
   */
  namespace?: string;
};

export const serializeBlock = (
  editor: Editor,
  component: Component,
  options: SerializeOptions = {},
): BlockFragment => {
  const namespace = (options.namespace || "blk").replace(/[^A-Za-z0-9_-]/g, "-");

  const nodes = flatten(component);
  // Before the parity guard below, because a repeater trips that guard too — and
  // "refusing to guess which style belongs to which element" is a true but
  // useless thing to tell a designer who dragged in a gallery.
  assertNoCollections(nodes);

  // Round-tripped through JSON rather than used as returned: `toJSON()` hands
  // back live Backbone collections for `components`, not arrays, so a plain walk
  // would see one node and stop. Serializing here also proves up front that the
  // fragment can survive the jsonb column it is about to be stored in.
  const root = JSON.parse(JSON.stringify(component.toJSON())) as ComponentDefinition;
  const jsonNodes = flattenJson(root);

  // `toJSON()` walks children in the same order `components()` does, so the two
  // lists line up index for index. Guarded rather than assumed: a mismatch would
  // silently attach one node's styles to another.
  if (jsonNodes.length !== nodes.length) {
    throw new Error(
      `Block serialization walked ${nodes.length} live components but ${jsonNodes.length} ` +
        "JSON nodes. Refusing to guess which style belongs to which element. " +
        "A type whose `toJSON()` emits fewer children than it renders will land here — " +
        "`data-collection` is rejected earlier for that reason, and `data-condition` " +
        "(which serializes one branch but renders the taken one) would be the next.",
    );
  }

  // --- 1. index the subtree by the selectors that could target it -----------
  const idToClass = new Map<string, string>();
  const ownClasses = new Set<string>();

  nodes.forEach((node, index) => {
    const id = node.getId();
    if (id) idToClass.set(id, `${namespace}-${index}`);
    for (const cls of classListOf(jsonNodes[index]!)) ownClasses.add(cls);
  });

  // --- 2. collect the rules that belong to this subtree, and only those -----
  const styles: StyleRule[] = [];
  const usedIdClasses = new Set<string>();

  for (const rule of editor.Css.getRules()) {
    const selector = rule.selectorsToString();
    if (!selector) continue;

    const tokens = tokensOf(selector);
    if (!tokens.length) continue;

    // Every token must resolve inside the subtree. A rule that also targets the
    // host page (`.page-wrapper .my-cover`) is the host's, not the block's —
    // taking it would export styling the designer did not mean to sell, and
    // leaving it means the block simply looks unstyled outside its origin, which
    // is visible and fixable rather than silent.
    const resolvable = tokens.every((token) =>
      token.kind === "#" ? idToClass.has(token.name) : ownClasses.has(token.name),
    );
    if (!resolvable) continue;
    if (!tokens.some((token) => token.kind === "#" || ownClasses.has(token.name))) continue;

    const rewritten = selector.replace(TOKEN_RE, (match, kind: string, name: string) => {
      if (kind !== "#") return match;
      const cls = idToClass.get(name)!;
      usedIdClasses.add(cls);
      return `.${cls}`;
    });

    const json = rule.toJSON() as StyleRule;
    styles.push({
      // The whole selector rides in `selectorsAdd`: it is GrapesJS's own escape
      // hatch for selectors it did not mint, it round-trips through project data
      // unchanged, and it keeps us from having to reconstruct Selector models.
      selectors: [],
      selectorsAdd: rewritten,
      style: (json.style ?? {}) as Record<string, unknown>,
      ...(json.mediaText ? { mediaText: json.mediaText } : {}),
      ...(json.atRuleType ? { atRuleType: json.atRuleType } : {}),
    });
  }

  // --- 3. rewrite the components ------------------------------------------
  jsonNodes.forEach((node, index) => {
    const live = nodes[index]!;
    const id = live.getId();
    const generated = id ? idToClass.get(id) : undefined;

    const classes = classListOf(node);
    if (generated && usedIdClasses.has(generated)) classes.push(generated);

    const attributes = { ...(node.attributes ?? {}) };
    // Always dropped, styled or not. An explicit id inside a reusable block is
    // meaningless — the block is multi-instance by definition, so the id is
    // either GrapesJS's own (regenerated on insert anyway) or a designer's, and
    // a designer's would be duplicated the second time the block is used.
    delete attributes.id;
    delete attributes.class;

    if (Object.keys(attributes).length) node.attributes = attributes;
    else delete node.attributes;

    // Normalised onto `classes`: one place for a reader to look, and the form
    // GrapesJS emits itself.
    if (classes.length) (node as { classes?: string[] }).classes = classes;
    else delete (node as { classes?: string[] }).classes;

    delete (node as { id?: unknown }).id;
  });

  // --- 4. fonts and assets -------------------------------------------------
  // Substring matching against the whole declaration rather than equality,
  // because a `font-family` value is a *stack* (`"Playfair Display", serif`) and
  // the descriptor names one family in it. Over-including a font is harmless —
  // it costs one entry in a list; under-including it means the sold block renders
  // in a fallback face on the buyer's page, which is the failure that gets
  // noticed and blamed on the designer.
  const declared: string[] = [];
  for (const rule of styles) {
    const family = (rule.style as Record<string, unknown> | undefined)?.["font-family"];
    if (typeof family === "string") declared.push(family);
  }

  const project = editor.getProjectData() as { fontFamilies?: FontFamily[] };
  const fontFamilies = (project.fontFamilies ?? []).filter((font) =>
    fontNames(font).some((name) => declared.some((value) => value.includes(name))),
  );

  const assets: FragmentAsset[] = [];
  const seenSrc = new Set<string>();
  for (const node of jsonNodes) {
    const src = node.attributes?.src ?? (node as { src?: unknown }).src;
    if (typeof src === "string" && src && !seenSrc.has(src)) {
      seenSrc.add(src);
      assets.push({ src });
    }
  }

  // Belt and braces: the serializer cannot itself produce a string `components`,
  // but a custom component type's `toJSON()` can, and that is precisely the case
  // nobody would think to check. Fail here, where it is one designer's save.
  assertNoHtmlStrings(root.components);

  return {
    version: BLOCK_FRAGMENT_VERSION,
    // The root's own wrapper is kept: a block is a section, and dropping the
    // outer element would scatter its children into whatever it was dropped on.
    components: [root],
    styles,
    fontFamilies,
    assets,
  };
};
