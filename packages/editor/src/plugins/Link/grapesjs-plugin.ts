import type { Component, Editor, Plugin } from "grapesjs";
import {
  convertsToLink,
  isInteractiveTag,
  linkDefinition,
  safeHref,
} from "./link";

/**
 * Links: an `href` that can be bound to a variable, and a way to make anything
 * behave as one.
 *
 * ## Why this extends the core type rather than adding one
 *
 * `link` is a **GrapesJS built-in** — `ComponentLink.defaults` is
 * `{ type: 'link', tagName: 'a', traits: ['title','href','target'] }` — and it is
 * already in `spec/component-types.ts`' `BUILTIN_COMPONENT_TYPES`, so it survives
 * to a published page with no plugin at all. A new `srg-comp-link-1` would have
 * been a second thing meaning the same thing, and would have needed adding to
 * that allowlist to render.
 *
 * There is also already a **Link** block (`srg-link-1` in `plugins/Blocks`). So
 * what was missing was never the block: it was the binding and the wrapping.
 *
 * ## `environments` is all three, and that is load-bearing
 *
 * The href sanitiser below runs in `getAttrToHTML`, which is what `getHtml()`
 * calls on the render path. An editor-only plugin would sanitise the canvas and
 * publish the raw value — the worst possible split, because the designer would
 * never see what a guest gets.
 */

/** Wraps the selection in a link, or converts it into one. */
export const WRAP_IN_LINK_COMMAND = "core:wrap-in-link";

/** Tailwind display utilities, so wrapping does not silently reflow a block. */
const DISPLAY_CLASS = /(?:^|\s|:)(?:inline-flex|inline-grid|inline-block|inline|flex|grid|block|table|contents|hidden)(?:$|\s)/;

/** Computed displays that need the wrapper to stop being `inline`. */
const BLOCKISH = /^(block|flex|grid|table|list-item|flow-root)/;

/**
 * Whether *Wrap in link* would produce something legal and useful.
 *
 * The refusals mirror `plugins/Box`'s `canWrapInBox`, for the reason it gives:
 * a button that yields an invalid tree is worse than no button.
 *
 * - **The page wrapper**, and anything parentless. There is nothing to link.
 * - **A component whose `draggable` restricts where it may live** — a Columns
 *   cell declares `draggable: ".srg-layout-row"`, so it is not a legal child of an
 *   anchor. This is also what enforces the block lock, deliberately rather than by
 *   a second check.
 * - **Something already inside a link.** Nesting anchors is the invalid case this
 *   whole command exists to avoid; offering it would be self-defeating.
 */
/** One `#<id>` rule, flattened enough to be re-created from nothing. */
type IdRuleSnapshot = {
  style: Record<string, unknown>;
  mediaText: string;
  state: string;
};

/**
 * Every `#<id>` rule a component owns, across breakpoints and states.
 *
 * ⚠️ **`Component.remove()` destroys these**, which is the thing that makes the
 * conversion below need them. Preserving the component id is *necessary* but not
 * sufficient: with the id kept and the rules gone the element arrives looking
 * correct in the tree and completely unstyled on screen — measured, not assumed
 * (`link-plugin.test.ts` pins it). Whether that is intentional cleanup or a
 * side effect of the selector going unused, it is what the library does.
 *
 * Read from `Css.getRules()` rather than `getIdRule` per device so that a state
 * (`:hover`) or a breakpoint nobody thought to enumerate still comes along.
 */
const idRulesOf = (editor: Editor, id: string): IdRuleSnapshot[] =>
  editor.Css.getRules()
    /**
     * ⚠️ `skipState`. Without it a `:hover` rule stringifies as `#id:hover`, the
     * comparison misses, and every state a designer wrote is dropped on
     * conversion — the base rule survives, so it looks like it worked.
     * `skipAdd` for the same reason: a rule carrying `selectorsAdd` appends it
     * after a comma and would fail to match too.
     */
    .filter(
      (rule) =>
        rule.selectorsToString({ skipState: true, skipAdd: true }) === `#${id}`,
    )
    .map((rule) => ({
      // `skipResolve` is not passed: a bound style resolver is not something this
      // command creates, and re-creating one from a resolved value would silently
      // break the binding. If that ever becomes possible, this is the line.
      style: { ...rule.getStyle() } as Record<string, unknown>,
      mediaText: String(rule.get("mediaText") ?? ""),
      state: String(rule.get("state") ?? ""),
    }));

const restoreIdRules = (
  editor: Editor,
  id: string,
  rules: IdRuleSnapshot[],
): void => {
  rules.forEach(({ style, mediaText, state }) => {
    editor.Css.setIdRule(id, style as never, { mediaText, state });
  });
};

export const canWrapInLink = (editor: Editor, component: Component): boolean => {
  if (component.get("type") === "wrapper") return false;

  const parent = component.parent();
  if (!parent) return false;

  const draggable = component.get("draggable");
  if (draggable !== undefined && draggable !== true) return false;

  if (component.closestType?.("link")) return false;
  if (component.get("type") === "link") return false;

  /**
   * ⚠️ **Interactive, but not a control: refuse both.**
   *
   * A `video`, `iframe`, `embed`, `object`, `details` or `select` may not sit
   * *inside* an anchor (the spec forbids interactive content there), and turning
   * it *into* one destroys it — see {@link CONVERTS_TO_LINK}. Neither option is
   * valid, so the honest answer is no action, and the menu then hides the item
   * rather than offering a demolition labelled *Turn into link*.
   *
   * A designer who wants a clickable video wraps the *container* instead, which is
   * a normal wrap and already works.
   */
  const tagName = component.get("tagName");
  if (isInteractiveTag(tagName) && !convertsToLink(tagName)) return false;

  return editor.Components.canMove(parent, linkDefinition()).result;
};

export const GjsPluginLink: Plugin = (editor: Editor) => {
  const linkType = editor.Components.getType("link");
  const baseGetAttrToHTML = (
    linkType?.model?.prototype as
      | { getAttrToHTML?: () => Record<string, unknown> }
      | undefined
  )?.getAttrToHTML;

  editor.Components.addType("link", {
    model: {
      defaults: {
        /**
         * Core's own three traits, with `href` opted into a content-field
         * binding.
         *
         * `canRef` is the flag `TraitPropertyField` reads to render the bind
         * button (`showBindButton = Boolean(canRef) && isBindable`), the same way
         * the image's `src` and the video's do. The other half is in
         * `ContentBinding/use-content-binding.ts`, which has to agree that `href`
         * is bindable — one without the other shows a button that does nothing,
         * or no button at all.
         */
        traits: [
          { name: "title", label: "Title" },
          {
            name: "href",
            label: "Links to",
            placeholder: "https://… , mailto:… , tel:… or #section",
            // GrapesJS types a trait's `attributes` as `Partial<TraitProperties>`,
            // which admits no extra keys — but it accepts and preserves them at
            // runtime, which is how `canPickAsset` and `bindOnly` ride along too.
            // `trait-property-field.tsx` carries the same note.
            canRef: true,
          } as never,
          {
            type: "select",
            name: "target",
            label: "Opens in",
            default: "",
            options: [
              { id: "", name: "This tab" },
              { id: "_blank", name: "A new tab" },
            ],
          },
        ],
      },

      /**
       * The security boundary, and the reason this plugin runs in `production`.
       *
       * `getAttrToHTML` is what `getHtml()` reads, so this is the last point
       * before an `href` reaches a guest's browser. It has to be here rather than
       * at the field, because the value can also arrive from a **bound content
       * field** a customer filled in, from an imported project, or from the
       * generator — none of which pass through the trait input.
       *
       * A refused value drops the attribute entirely rather than being cleaned:
       * the anchor renders as inert text, which is visible and fixable. A
       * half-cleaned `href` that still executes is not.
       */
      getAttrToHTML(this: Component) {
        const attrs = {
          ...((baseGetAttrToHTML?.call(this) as Record<string, unknown>) ?? {}),
        };

        const href = safeHref(attrs.href);
        if (href) attrs.href = href;
        else delete attrs.href;

        /**
         * `target="_blank"` without this hands the opened page a
         * `window.opener` reference back to the invitation — reverse tabnabbing,
         * which lets it rewrite the tab the guest came from. Modern browsers
         * imply `noopener`, but "modern" is not a guarantee to make on somebody
         * else's phone, and `noreferrer` additionally stops the invitation's URL
         * leaking to whatever was linked.
         */
        if (attrs.target === "_blank") {
          /**
           * Merged, not assigned. A designer's or an import's `rel="nofollow"`
           * was being thrown away — and `rel` is a space-separated token list, so
           * there was never a reason to replace it rather than add to it.
           */
          const existing = typeof attrs.rel === "string" ? attrs.rel.split(/\s+/) : [];
          const tokens = new Set([...existing.filter(Boolean), "noopener", "noreferrer"]);
          attrs.rel = [...tokens].join(" ");
        }

        return attrs;
      },
    },
  });

  /**
   * Make the selection a link.
   *
   * Two behaviours, chosen by what it is — because `<a>` may not contain
   * interactive content. The spec forbids it, and a nested control has no defined
   * click target, takes two tab stops, and is announced wrong by a screen reader.
   * Browsers parse it silently, which is exactly why it ships.
   *
   * - **Interactive** (`button`, `input`, another `a`, …): the element is
   *   **converted** — same component id, same classes, same children, `tagName`
   *   now `a`. That is what actually gives a button link behaviour.
   * - **Anything else** (a box, an image, a heading): it is **wrapped**.
   *
   * ⚠️ `noStop: true`. GrapesJS treats a command as stateful unless told
   * otherwise: `callRun` sets `Commands.active[id]` *after* `run` returns and
   * `isActive` is a `hasOwnProperty` check, so the second invocation is swallowed
   * in silence. See the long note in `plugins/Box/grapesjs-plugin.ts`.
   */
  editor.Commands.add(WRAP_IN_LINK_COMMAND, {
    noStop: true,
    run(em, _sender, options?: { component?: Component }) {
      const target = options?.component ?? em.getSelected();
      if (!target || !canWrapInLink(em, target)) return;

      const parent = target.parent();
      if (!parent) return;

      const el = target.getEl();
      const win = el?.ownerDocument?.defaultView;
      const computed = el && win ? win.getComputedStyle(el) : undefined;
      const classes = String(el?.className ?? "");

      if (convertsToLink(target.get("tagName"))) {
        /**
         * Convert, keeping the **id**.
         *
         * A component's type is fixed at construction — `set('type', …)` cannot
         * change the model class — so becoming a real `link` means being rebuilt.
         * Rebuilding normally mints a fresh id, and `selectorManager.componentFirst`
         * means every style the designer wrote is keyed on the old one, so the
         * copy would arrive unstyled. `Component.createId` honours an explicit
         * `attributes.id` when it is free, so removing first and re-appending with
         * the same id keeps every `#id` rule matching. This is the same hazard
         * `plugins/Box` avoids by re-parenting instead of cloning; here there is
         * nothing to re-parent, so the id is carried by hand.
         */
        /**
         * ⚠️ **A deep clone, and it has to be.** `Component.toJSON()` bottoms out
         * in Backbone's `Model.toJSON`, which is `_.clone(this.attributes)` — a
         * **shallow** copy, so `json.components` is the component's *live*
         * `Components` collection rather than an array of definitions. The
         * `target.remove()` below then empties it, and the definition handed to
         * `append` describes a childless element. Symptom: converting a button
         * labelled "RSVP" produced `<a><div></div></a>` — the label gone and a
         * stray div in its place. A JSON round-trip is the same normalisation a
         * save performs, so resolver objects (a bound `href`) survive it intact.
         */
        const json = JSON.parse(JSON.stringify(target.toJSON())) as Record<
          string,
          unknown
        >;
        const at = target.index();
        const id = target.getId();
        // Snapshot **before** the remove that destroys them.
        const rules = idRulesOf(em, id);
        const attributes = {
          ...((json.attributes as Record<string, unknown>) ?? {}),
          id,
        };

        /**
         * A `<button>` is `inline-block` by default and an `<a>` is `inline`, so
         * a button with no display of its own would collapse on conversion. Only
         * written when nothing already says otherwise — overwriting an explicit
         * choice would be worse than the reflow.
         *
         * ⚠️ **`getStyle()`, not `json.style`.** `avoidInlineStyle` is on (it is
         * GrapesJS' default and `selectorManager.componentFirst` assumes it), so a
         * designer's `display: flex` lives in a `#<id>` CssComposer rule and
         * `toJSON()` carries **no `style` key at all**. Reading the JSON therefore
         * always concluded "no display" and wrote `inline-block` over the top —
         * and because the conversion preserves the id, it landed in the very rule
         * it was meant to respect. `getStyle()` reads that rule.
         */
        const needsDisplay =
          !DISPLAY_CLASS.test(` ${classes} `) &&
          !target.getStyle().display &&
          !(json.style as Record<string, unknown> | undefined)?.display;

        target.remove();
        const [link] = parent.append(
          { ...json, type: "link", tagName: "a", attributes },
          { at },
        ) as Component[];
        if (!link) return;

        /**
         * Put the styling back, then add the display — in that order, so the
         * display lands *in* the restored rule instead of being overwritten by it.
         * `addStyle` merges into the current breakpoint's `#<id>` rule, which is
         * where a plain `display` belongs; the restore has already re-created the
         * per-breakpoint variants around it.
         */
        restoreIdRules(em, id, rules);
        if (needsDisplay) link.addStyle({ display: "inline-block" });

        em.select(link);
        return;
      }

      /**
       * Wrap. The anchor takes the child's own display so a block element does
       * not end up inside an `inline` box and reflow — read from computed style
       * at click time, long after Tailwind's browser compile has settled, which
       * is the same judgement `plugins/FreePosition`'s action makes.
       */
      const display = computed?.display ?? "";
      const [link] = parent.append(
        linkDefinition(
          BLOCKISH.test(display) ? { style: { display: "block" } } : {},
        ),
        { at: target.index() },
      ) as Component[];
      if (!link) return;

      // `append` moves rather than copies, so the component's identity — and
      // every `#id` rule keyed on it — survives. `plugins/Box` depends on the
      // same guarantee.
      link.append(target);
      em.select(link);
    },
  });
};
