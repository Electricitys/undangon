/**
 * When a keyboard shortcut is allowed to fire, and when the person is typing.
 *
 * ## The bug this exists to fix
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
 * So it answers **"is anything at all focused, other than `<body>`?"** — not
 * "is the user typing?". Measured in the real editor:
 *
 * | state | `document.activeElement` | verdict |
 * |---|---|---|
 * | just loaded | `BODY` | shortcuts work |
 * | after clicking in the canvas | `IFRAME` → inner `BODY` | shortcuts work |
 * | **after clicking any panel button** | that `BUTTON` | **everything dead** |
 *
 * The third row is the state a designer is in almost all the time — they click
 * the viewport switcher, a Layers row, the Designer-mode toggle, a menu item, and
 * then reach for a shortcut. Undo, redo, copy, paste, delete and ⌘D were all
 * inert, and the *worst* part is where `prevent` sits in `Keymaps.add`:
 *
 * ```js
 * if (ableTorun || opts.force) {
 *   opts.prevent && canvasView?.preventDefault(e);
 * ```
 *
 * Inside the same conditional. So a skipped shortcut also skips its
 * `preventDefault` — which is why **Ctrl+D opened the browser's bookmark dialog**
 * instead of duplicating. Not a missing `prevent`; a `prevent` that never ran.
 *
 * ## Why the fix is here and not a wrapper
 *
 * Overriding `Canvas.isInputFocused` fixes every keymap at once, including the
 * ones GrapesJS registers itself and which we cannot reach any other way. A
 * per-shortcut wrapper would have left undo and delete broken.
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
 * The two documents a shortcut can be typed into, and the element focused in
 * whichever one owns the focus.
 *
 * The canvas is a real iframe, so when it has focus the *top* document reports
 * the `<iframe>` element as active and the interesting answer is one level in.
 * That indirection is the part GrapesJS gets right and is preserved here.
 */
export const focusedElement = (
  topDocument: { activeElement?: unknown } | undefined,
  frameElement: unknown,
  frameDocument: { activeElement?: unknown } | undefined,
): unknown => {
  const active = topDocument?.activeElement;
  if (frameElement && active === frameElement) return frameDocument?.activeElement;
  return active;
};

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
