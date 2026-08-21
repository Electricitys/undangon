/**
 * Which component a pointer event inside the canvas is about.
 *
 * `unknown` parameters narrowed inside, the way `plugins/Layers/drill.ts` is
 * ("deliberately loose about its parameter types"): these are called with live
 * GrapesJS objects in the app and with plain fakes in the tests, and a
 * structural parameter type would reject both — `Editor` has far more on it than
 * the one helper this reads, and a fake has far less.
 */

type NodeLike = {
  nodeType?: number;
  parentNode?: NodeLike | null;
  contains?: (node: unknown) => boolean;
  closest?: (selector: string) => unknown;
};

type ComponentLike = {
  getEl?: () => NodeLike | null | undefined;
  parent?: () => ComponentLike | null | undefined;
  get?: (key: string) => unknown;
};

type EditorLike = {
  Utils?: { helpers?: { getComponentModel?: (el?: unknown) => unknown } };
  getEditing?: () => ComponentLike | null | undefined;
};

const ELEMENT_NODE = 1;

/**
 * The component a DOM node inside the frame belongs to, or `undefined`.
 *
 * ## Why `Utils.helpers.getComponentModel` rather than a tree walk
 *
 * Because it is **the same function core's own click-select uses**.
 * `CommandSelectComponent.onClick` reads the model off the element and, failing
 * that, climbs `parentNode` — GrapesJS stamps the view onto the element itself
 * (`setViewEl`), so this is a lookup, not a search. Re-deriving it by walking
 * down from the wrapper comparing `getEl()?.contains(target)` would be a second
 * implementation of selection targeting that can disagree with what a left-click
 * picks, and it prunes at the first level where no child's element contains the
 * target — so one unmounted intermediate view returns a shallower, wrong answer
 * instead of the right one.
 *
 * The helper is read defensively because `Utils.helpers` is a typed bag rather
 * than a documented API surface: returning `undefined` here means "let the
 * browser's own menu happen", which is a far better failure than a thrown
 * `TypeError` inside a `contextmenu` handler. `resolve-component.test.ts` pins
 * that the helper still exists, so an upgrade that moves it fails loudly.
 *
 * ## The climb, and where it stops
 *
 * Unowned markup is normal: a `text` component's inner `<span>`s and `<b>`s
 * belong to no component of their own, so a right-click on a bold word has to
 * resolve to the text that owns it. The climb stops at the document
 * (`nodeType === 9`), which is also what stops it looping.
 */
export const componentAtNode = <T = unknown>(
  editor: unknown,
  node: unknown,
): T | undefined => {
  const lookup = (editor as EditorLike)?.Utils?.helpers?.getComponentModel;
  if (typeof lookup !== "function") return undefined;

  let current = node as NodeLike | null | undefined;
  while (current && current.nodeType === ELEMENT_NODE) {
    const found = lookup(current) as ComponentLike | undefined;
    if (found) return demoteTextnode(found) as T;
    current = current.parentNode;
  }

  return undefined;
};

/**
 * A `textnode` is never the answer.
 *
 * `setViewEl` is called for text-node views too, so a click on a bare string
 * inside a `text` can land on the textnode component. It has no toolbar, no
 * lock, nothing to wrap and nothing to save — every item in a menu built for it
 * would be a refusal, which by this repo's rule means an empty menu. Its parent
 * is the thing the designer means.
 */
const demoteTextnode = (component: ComponentLike): ComponentLike => {
  const type = component.get?.("type");
  return type === "textnode" ? (component.parent?.() ?? component) : component;
};

/**
 * The component currently being text-edited, **if the node is inside it**.
 *
 * Used to leave the browser's own menu alone while the RTE is open, so
 * spellcheck suggestions, Cut/Copy/Paste and "Add to dictionary" keep working —
 * the one place where the native menu is the right answer.
 *
 * ⚠️ Not `if (editor.getEditing())`, and not this alone either. `disableEditing`
 * is `async` — it awaits `getContent()` and `rte.disable()` before clearing the
 * flag — so the model is **unreliable in both directions** around a right-click:
 * stale for a task after editing ends, and *already cleared* by the time
 * `contextmenu` fires after the right-button `mousedown`. The second is the case
 * that was caught in the browser, with the menu opening over live editable text.
 * {@link isEditingAt} asks the DOM first for that reason; this is the fallback
 * for a configured RTE that puts `contenteditable` somewhere else.
 */
/**
 * Whether the browser should keep its own menu for this node.
 *
 * `contenteditable="true"` is the same signal Chrome reads to decide whether its
 * menu offers spellcheck suggestions and "Add to dictionary", so this asks the
 * same question of the same source — synchronously, which the model cannot do.
 * {@link editingComponentAt} backs it up for an RTE configured to put the
 * attribute somewhere this walk would not reach.
 */
export const isEditingAt = (editor: unknown, node: unknown): boolean => {
  const el = node as NodeLike | null | undefined;
  if (el?.closest?.('[contenteditable="true"]')) return true;
  return !!editingComponentAt(editor, node);
};

export const editingComponentAt = <T = unknown>(
  editor: unknown,
  node: unknown,
): T | undefined => {
  const editing = (editor as EditorLike)?.getEditing?.();
  const el = editing?.getEl?.();
  // Same guard as `plugins/FreePosition`: a textnode's `getEl()` is a DOM `Text`,
  // which has no `contains`.
  if (!el || el.nodeType !== ELEMENT_NODE || !node) return undefined;

  return el === node || el.contains?.(node) ? (editing as T) : undefined;
};
