/**
 * When a keyboard shortcut is allowed to fire, and when the person is typing.
 *
 * ## The gate is GrapesJS', and it asks a narrower question than it looks
 *
 * GrapesJS gates **every** keymap — its own and ours — on
 * `Canvas.isInputFocused()`, which is:
 *
 * ```js
 * const toIgnore = ['body', ...config.notTextable];
 * const docActive = frame && document.activeElement === frame;
 * const focused = docActive ? doc.activeElement : document.activeElement;
 * return focused && !toIgnore.some((item) => focused.matches(item));
 * ```
 *
 * Three things about that, each of which has cost a bug:
 *
 * 1. It is `matches`, not `closest` — **only the focused element's own selectors
 *    count**, so a marker on an ancestor exempts nothing and a text input nested
 *    inside an exempt element is still, correctly, not exempt.
 * 2. `notTextable` defaults to `['button', 'a', 'input[type=checkbox]',
 *    'input[type=radio]']`, so a focused **button is already exempt** — but a
 *    `<div tabindex>` is not, and neither is a `[role=menuitem]`.
 * 3. It reads the **top** document unless the `<iframe>` itself is what is
 *    focused, so what a click in a *panel* focuses decides whether a shortcut in
 *    the *canvas* fires.
 *
 * Measured in the running editor, top-document `document.activeElement` after:
 *
 * | click | active element | shortcuts |
 * |---|---|---|
 * | just loaded, or in the canvas | `BODY`, or `IFRAME` → inner `BODY` | work |
 * | a panel `<button>` (rail, viewport, indicator name) | that `BUTTON` | work |
 * | a Layers row's label strip | `div[data-slot=item-content][tabindex=0]` | **all dead** |
 * | a Layers row's eye toggle | the same `div` — focus delegates to the ancestor | **all dead** |
 * | a rename box, or a Style Manager field | that `INPUT` | dead, correctly |
 *
 * ## `NOT_TEXTABLE` extends the list; nothing overrides the gate
 *
 * An earlier attempt replaced `Canvas.isInputFocused` with `isTextEntry` applied
 * to the focused element. That is the wrong default: it flips *deny unless known
 * safe* into *allow unless known text entry*, which makes Backspace delete the
 * selection while a Radix menu item, a focusable card or a slider has focus.
 *
 * So the gate stays GrapesJS' and elements opt **in** to being transparent, via
 * `KEYMAP_TRANSPARENT_ATTR` in {@link NOT_TEXTABLE}. One focus test, and the
 * element that knows it is not a text box is the thing that says so.
 * See [ADR 0035](../../../../../docs/decisions/0035-panel-elements-opt-out-of-the-keymap-gate.md).
 *
 * ## Where `prevent` sits, and why ⌘D is claimed separately
 *
 * ```js
 * if (ableTorun || opts.force) {
 *   opts.prevent && canvasView?.preventDefault(e);
 * ```
 *
 * Inside the same conditional. So a refused shortcut also skips its
 * `preventDefault` — which is why **Ctrl+D opened the browser's bookmark dialog**
 * instead of duplicating. Not a missing `prevent`; a `prevent` that never ran.
 * {@link CLAIMED_COMBOS} therefore claims that one combo in the capture phase,
 * unconditionally except for real text entry, on both documents.
 */

/** `input` types that hold text a keystroke belongs to. */
const TEXT_INPUT_TYPES: ReadonlySet<string> = new Set([
  "text",
  "search",
  "url",
  "tel",
  "email",
  "password",
  "number",
  "date",
  "datetime-local",
  "month",
  "week",
  "time",
]);

/** The minimum an element has to expose for this to judge it. */
export type FocusTarget = {
  tagName?: string;
  isContentEditable?: boolean;
  getAttribute?: (name: string) => string | null;
  type?: string;
};

/**
 * Whether a keystroke aimed at this element belongs to the element.
 *
 * The list is deliberately about **text entry**, not focusability. A `<button>`,
 * a `<div tabindex="0">`, a Radix menu item and the canvas iframe are all
 * focusable and none of them is somewhere a designer is typing a value.
 *
 * `contenteditable` is what catches the canvas' own text editing: GrapesJS's RTE
 * sets it on the element being edited, so a shortcut must not fire mid-sentence.
 * `em.isEditing()` covers the same case from the model side and both are checked —
 * they disagree in one direction, because `isEditing` is only true while GrapesJS
 * *knows* an RTE session is open.
 *
 * A range/checkbox/radio/button-typed `<input>` is **not** text entry: arrow keys
 * on a slider are the slider's business, but ⌘Z is not.
 */
export const isTextEntry = (target: unknown): boolean => {
  if (!target || typeof target !== "object") return false;
  const el = target as FocusTarget;

  if (el.isContentEditable) return true;

  const tag = (el.tagName ?? "").toLowerCase();
  if (tag === "textarea" || tag === "select") return true;
  if (tag === "input") {
    // A missing `type` is `text` per the HTML spec, which is the common case for
    // the Style Manager's fields.
    const type = (el.type ?? el.getAttribute?.("type") ?? "text").toLowerCase();
    return TEXT_INPUT_TYPES.has(type);
  }

  // An explicit `contenteditable` that the DOM has not reflected into
  // `isContentEditable` — a detached node in a test, or `plaintext-only` in a
  // browser that reports it only as the attribute.
  const attr = el.getAttribute?.("contenteditable");
  return attr === "" || attr === "true" || attr === "plaintext-only";
};

/**
 * Marks a focusable element that is **not** text entry, so GrapesJS' keymap gate
 * lets shortcuts through while it has focus.
 *
 * Needed because the editor's panels contain exactly one kind of element the
 * default `notTextable` list does not cover: a `<div tabindex>`. The Layers row is
 * focusable so `F2`/`Enter` have somewhere to land, and that focus silently killed
 * undo, redo, copy, paste, delete and ⌘D for as long as it lasted.
 *
 * ⚠️ **It must be on the element that actually receives focus.** The gate uses
 * `matches`, not `closest`, so putting this on a container exempts nothing — and
 * that is a feature: a rename `<input>` nested inside a marked row is still not
 * exempt, which is why typing a name cannot delete the component.
 */
export const KEYMAP_TRANSPARENT_ATTR = "data-keymap-transparent";

/**
 * The `canvas.notTextable` list this editor runs with.
 *
 * ⚠️ **The four defaults are re-listed on purpose.** GrapesJS builds its ignore
 * list as `['body', ...config.notTextable]`, so supplying the option *replaces*
 * its own list rather than extending it — omitting `button` here would break every
 * shortcut after a click on any button in the editor.
 */
export const NOT_TEXTABLE: readonly string[] = [
  // GrapesJS' defaults (`grapes.mjs`, `notTextable`).
  "button",
  "a",
  "input[type=checkbox]",
  "input[type=radio]",
  // Ours.
  `[${KEYMAP_TRANSPARENT_ATTR}]`,
];

/**
 * Props that make an element transparent to the keymap gate, for spreading into
 * JSX: `<div {...keymapTransparent(isSelected)} tabIndex={0}>`.
 *
 * Takes a condition rather than being unconditional because "this element is not
 * a text box" is rarely the whole question. A Layers row is only transparent while
 * it *is* the selection: shortcuts act on the selected component, so a focused row
 * that is not the selected one would make Backspace delete something else.
 */
export const keymapTransparent = (
  on = true,
): Record<string, string> => (on ? { [KEYMAP_TRANSPARENT_ATTR]: "" } : {});

/**
 * The combos that must never reach the browser, even when the shortcut itself is
 * refused.
 *
 * `Ctrl/⌘+D` is the whole reason this list exists: Chrome and Firefox bookmark on
 * it, and it *is* preventable — but only if something actually calls
 * `preventDefault`, which the keymap gate was skipping. Kept separate from the
 * keymap registry because the two questions differ: this one is "would the
 * browser steal it?", and the answer must not depend on whether we chose to act.
 */
export type Combo = {
  /** `KeyboardEvent.key`, lower-cased. */
  key: string;
  /** Require Ctrl on Windows/Linux or ⌘ on macOS. */
  mod?: boolean;
  shift?: boolean;
  alt?: boolean;
};

export type ComboEvent = {
  key?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
};

/**
 * Whether an event is this combo.
 *
 * `mod` accepts either Ctrl or ⌘ rather than branching on platform: a Mac user
 * pressing Ctrl+D means the same thing they meant on Windows, and refusing it
 * would only send them to the bookmark dialog.
 */
export const matchesCombo = (event: ComboEvent, combo: Combo): boolean => {
  if ((event.key ?? "").toLowerCase() !== combo.key) return false;
  const mod = Boolean(event.ctrlKey || event.metaKey);
  if (Boolean(combo.mod) !== mod) return false;
  if (Boolean(combo.shift) !== Boolean(event.shiftKey)) return false;
  if (Boolean(combo.alt) !== Boolean(event.altKey)) return false;
  return true;
};

/**
 * Combos the browser would otherwise act on, which this editor claims outright.
 *
 * Deliberately short. Every entry is a shortcut the editor genuinely owns *and*
 * the browser genuinely steals; anything else is left alone, because silently
 * swallowing a browser shortcut a designer wanted (⌘T, ⌘L, ⌘R) is its own bug.
 */
export const CLAIMED_COMBOS: readonly Combo[] = [
  // Duplicate. Bookmark in Chrome, Firefox and Edge.
  { key: "d", mod: true },
];

/** Whether this event is one of the combos the editor claims from the browser. */
export const isClaimedCombo = (event: ComboEvent): boolean =>
  CLAIMED_COMBOS.some((combo) => matchesCombo(event, combo));
