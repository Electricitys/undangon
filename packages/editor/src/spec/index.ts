/**
 * The editor specification — what a machine may emit as `ProjectData`.
 *
 * Two halves that must not drift apart: {@link EDITOR_SPEC}, the contract a model
 * is given, and the validators that check what comes back. Both read the same
 * registries the editor reads, so a new content-field control or runtime block
 * shows up in the prompt and in the allowlist at once.
 *
 * Pure and dependency-free, like `blocks` and `content-fields`, so the API and a
 * server component can both import it.
 */

export {
  BUILTIN_COMPONENT_TYPES,
  findUnrenderableTypes,
  isRenderableComponentType,
  RENDERABLE_COMPONENT_TYPES,
  RUNTIME_BLOCK_FOR_ROLE,
  RUNTIME_BLOCK_TYPES,
  runtimeBlockForRole,
  type RenderableComponentType,
  type UnrenderableType,
} from "./component-types";

export { EDITOR_SPEC, EDITOR_SPEC_VERSION } from "./editor-spec";

export {
  contrastRatio,
  isHexColour,
  paletteProblems,
  relativeLuminance,
  type Palette,
  type PaletteProblem,
} from "./palette";

export {
  assembleTemplate,
  withReservedFields,
  type AssembledProject,
  type AssembleFont,
  type AssembleInput,
} from "./assemble";

export {
  PROJECT_KEYS,
  validateProject,
  type ProjectProblem,
} from "./validate-project";
