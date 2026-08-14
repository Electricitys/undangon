/**
 * The block fragment module.
 *
 * Everything here is pure and free of runtime GrapesJS imports (the editor is
 * always passed in, never constructed), so the Payload API can import the format
 * and its validator without pulling a browser library into the server bundle —
 * the same arrangement `content-fields` uses.
 */

export {
  BLOCK_FRAGMENT_VERSION,
  emptyFragment,
  fontKey,
  fontNames,
  type BlockFragment,
  type ComponentDefinition,
  type FontFamily,
  type FragmentAsset,
  type StyleRule,
} from "./types";

export { serializeBlock, type SerializeOptions } from "./serialize";
export {
  insertBlockFragment,
  prepareFragment,
  type InsertOptions,
} from "./deserialize";

export {
  assertNoHtmlStrings,
  assertNoHtmlStringsInPages,
  assertValidFragment,
  fragmentProblem,
  InvalidFragmentError,
} from "./validate";

export {
  BLOCK_CATEGORIES,
  BLOCK_CATEGORY_BASIC,
  BLOCK_CATEGORY_CONTENT,
  BLOCK_CATEGORY_LAYOUT,
  BLOCK_CATEGORY_SECTIONS,
  blockCategoryOrder,
  JIT_CATEGORY_ID,
} from "./categories";

export {
  closestGroupBoundary,
  groupChildren,
  isGroupBoundary,
  isSubtreeLocked,
  lockDefinitions,
  LOCK_PROPS,
  setSubtreeLocked,
  SRG_GROUP_PROP,
} from "./lock";
