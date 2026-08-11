import type { BlockFragment, ComponentDefinition } from "./types";
import { BLOCK_FRAGMENT_VERSION } from "./types";

/**
 * Thrown when a fragment would break the published page. Carries the path to the
 * offending node so the message names *where*, not just *that*.
 */
export class InvalidFragmentError extends Error {
  readonly path: string;

  constructor(message: string, path: string) {
    super(`${message} (at ${path})`);
    this.name = "InvalidFragmentError";
    this.path = path;
  }
}

/**
 * **The invariant that keeps published pages alive.**
 *
 * GrapesJS parses a string `components` lazily, through `ParserHtml` → `DOMParser`.
 * `DOMParser` does not exist in Node. So a component whose `components` is an HTML
 * string renders perfectly in the editor canvas — where there is a DOM — and throws
 * the moment the headless renderer instantiates it on the server. Nothing parses a
 * type that is never instantiated, which is why the failure hides until a real
 * customer drops the block onto a real page and the published route 500s.
 *
 * The rule therefore is not "prefer definitions"; it is that a string here is
 * *unrepresentable*. Checked recursively, because the trap is just as fatal six
 * levels down as it is at the root.
 *
 * `content` is deliberately **not** checked: a `textnode`'s content is a plain
 * string by design, and a data-bound node's content is a `{ type: 'data-variable' }`
 * object. Neither goes through the HTML parser.
 */
export const assertNoHtmlStrings = (
  components: unknown,
  path = "components",
): void => {
  if (typeof components === "string") {
    throw new InvalidFragmentError(
      "A block's `components` is an HTML string. GrapesJS parses that with DOMParser, " +
        "which does not exist in Node, so the published page would fail to render. " +
        "Use component definition objects instead",
      path,
    );
  }

  if (!Array.isArray(components)) return;

  components.forEach((child, index) => {
    if (!child || typeof child !== "object") return;
    const node = child as ComponentDefinition;
    if ("components" in node) {
      assertNoHtmlStrings(node.components, `${path}[${index}].components`);
    }
  });
};

/** A page, in either shape GrapesJS round-trips. */
type PageLike = {
  /** Input shape: `{ name, component }`, where `component` may be a whole tree. */
  component?: unknown;
  /** Serialized shape: `{ id, name, frames: [{ id, component }] }`. */
  frames?: unknown;
  [key: string]: unknown;
};

/**
 * The same invariant, applied to a whole **project** rather than a block fragment.
 *
 * Blocks have been guarded since the marketplace shipped; templates and invitations
 * never were, which left the identical landmine armed on the bigger surface — and
 * the one a generator writes to. Verified rather than assumed: rendering each of the
 * three shapes below through `renderProjectData` at `production` throws
 * `DOMParser is not defined`.
 *
 * Both page shapes have to be walked, because GrapesJS accepts both and only ever
 * emits the second:
 *
 * - `{ name, component: "<section>…</section>" }` — the *input* shape. The editor's
 *   own bootstrap default is written this way, so it looks idiomatic and is fatal
 *   the moment it reaches the server.
 * - `{ id, name, frames: [{ id, component: { type: "wrapper", components: [...] } }] }`
 *   — what a save produces.
 *
 * Tolerant of anything malformed: a page that is not an object, or frames that are
 * not an array, is skipped rather than thrown on. This runs on a write path, and its
 * job is to catch the one failure it knows how to name — not to become a second,
 * stricter schema that rejects documents the editor would have loaded fine.
 */
export const assertNoHtmlStringsInPages = (
  pages: unknown,
  path = "data.pages",
): void => {
  if (!Array.isArray(pages)) return;

  pages.forEach((page, index) => {
    if (!page || typeof page !== "object") return;
    const node = page as PageLike;
    const at = `${path}[${index}]`;

    // The input shape. A string here is a whole page of markup.
    if ("component" in node) {
      assertNoHtmlStrings(node.component, `${at}.component`);
      if (node.component && typeof node.component === "object") {
        assertNoHtmlStrings(
          (node.component as ComponentDefinition).components,
          `${at}.component.components`,
        );
      }
    }

    if (!Array.isArray(node.frames)) return;

    node.frames.forEach((frame, frameIndex) => {
      if (!frame || typeof frame !== "object") return;
      const component = (frame as { component?: unknown }).component;
      const frameAt = `${at}.frames[${frameIndex}].component`;

      assertNoHtmlStrings(component, frameAt);
      if (component && typeof component === "object") {
        assertNoHtmlStrings(
          (component as ComponentDefinition).components,
          `${frameAt}.components`,
        );
      }
    });
  });
};

/**
 * Structural check with a readable message, used by the API and the serializer.
 *
 * A `function` declaration rather than an arrow: TypeScript refuses to honour an
 * assertion signature reached through an imported `const`, so the arrow form
 * compiles here and fails at every call site.
 */
export function assertValidFragment(
  fragment: unknown,
): asserts fragment is BlockFragment {
  if (!fragment || typeof fragment !== "object") {
    throw new InvalidFragmentError("A block fragment must be an object", "fragment");
  }

  const candidate = fragment as Partial<BlockFragment>;

  if (typeof candidate.version !== "number") {
    throw new InvalidFragmentError("A block fragment needs a numeric `version`", "version");
  }
  // Refuse rather than guess. A fragment written by a newer client may rely on a
  // key this build strips, and silently inserting a half-understood block is
  // worse than telling the designer to reload.
  if (candidate.version > BLOCK_FRAGMENT_VERSION) {
    throw new InvalidFragmentError(
      `This block was saved by a newer version of the editor (format ${candidate.version}, ` +
        `this build understands ${BLOCK_FRAGMENT_VERSION}). Reload the page`,
      "version",
    );
  }
  if (!Array.isArray(candidate.components)) {
    throw new InvalidFragmentError("`components` must be an array", "components");
  }

  assertNoHtmlStrings(candidate.components);
}

/** Non-throwing form, for call sites that want to report rather than fail. */
export const fragmentProblem = (fragment: unknown): string | null => {
  try {
    assertValidFragment(fragment);
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : "Invalid block fragment";
  }
};
