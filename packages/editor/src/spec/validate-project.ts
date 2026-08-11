import { assertNoHtmlStringsInPages, InvalidFragmentError } from "../blocks/validate";
import { CONTENT_FIELD_CONTROLS } from "../content-fields";
import { findUnrenderableTypes } from "./component-types";

/**
 * The gates a generated project passes before anything is written down.
 *
 * Ordered cheapest-first, and every one of them exists because the failure it
 * catches is **silent**: a project that violates any of these looks correct in
 * the editor and misbehaves only once a customer publishes. The point of a
 * gauntlet rather than a schema is that most of what makes a project *correct*
 * is invariant, not shape — `TemplateDataSchema` types `pages` as
 * `array<object>` and would pass almost anything.
 *
 * The real gate — a headless render at `production` — is not here, because it
 * needs `grapesjs` and the runtime plugins and this module is pure. It runs in
 * `apps/web`, where those live. Everything below is what can be checked without
 * booting an editor, and it catches the failures worth catching early.
 *
 * Returns problems rather than throwing: a generator repairs a whole document per
 * round-trip, so surfacing one failure at a time would cost a model call each.
 */

/** The only keys a project may carry. `additionalProperties: false` upstream. */
export const PROJECT_KEYS = [
  "title",
  "state",
  "dataSources",
  "pages",
  "fontFamilies",
  "styles",
  "symbols",
] as const;

const REQUIRED_KEYS = ["dataSources", "pages"] as const;

export type ProjectProblem = {
  /** Written to be handed straight back to a model as a repair instruction. */
  message: string;
  gate: "envelope" | "html-string" | "component-type" | "content-field" | "font";
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const checkEnvelope = (project: Record<string, unknown>): ProjectProblem[] => {
  const problems: ProjectProblem[] = [];
  const allowed = new Set<string>(PROJECT_KEYS);

  for (const key of Object.keys(project)) {
    if (!allowed.has(key)) {
      problems.push({
        gate: "envelope",
        // `assets` is the one a model reaches for, because it is a real column —
        // just not part of the project. Worth naming rather than listing.
        message:
          key === "assets"
            ? "Remove `assets` from the project. Uploads are a database relationship, not part of `data`; the editor strips it before every save and the schema rejects the document."
            : `Remove the top-level key \`${key}\`. Only ${PROJECT_KEYS.map((k) => `\`${k}\``).join(", ")} are permitted.`,
      });
    }
  }

  for (const key of REQUIRED_KEYS) {
    if (!Array.isArray(project[key])) {
      problems.push({
        gate: "envelope",
        message: `\`${key}\` is required and must be an array.`,
      });
    }
  }

  if (project.state !== undefined && project.state !== "draft") {
    problems.push({
      gate: "envelope",
      message: `\`state\` must be "draft". Publishing is a separate operation, never a field on a generated document.`,
    });
  }

  return problems;
};

const checkContentFields = (project: Record<string, unknown>): ProjectProblem[] => {
  const problems: ProjectProblem[] = [];
  const sources = Array.isArray(project.dataSources) ? project.dataSources : [];
  const content = sources.find(
    (source) => isRecord(source) && source.id === "content",
  );

  if (!content || !isRecord(content)) {
    problems.push({
      gate: "content-field",
      message:
        "No `content` data source. A template with no content fields is one a customer cannot edit — declare the fields a couple would change and bind to them.",
    });
    return problems;
  }

  const schema = isRecord(content.schema) ? content.schema : {};

  if (!Object.keys(schema).length) {
    problems.push({
      gate: "content-field",
      message: "The `content` source declares no fields.",
    });
  }

  for (const [name, raw] of Object.entries(schema)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
      problems.push({
        gate: "content-field",
        message: `Field name \`${name}\` is not a plain identifier. Resolution is a path lookup, so a dot or dash silently resolves to nothing.`,
      });
    }
    if (!isRecord(raw)) continue;

    const control = CONTENT_FIELD_CONTROLS.find((c) => c.value === raw.control);
    if (!control) {
      problems.push({
        gate: "content-field",
        message: `Field \`${name}\` has unknown control \`${String(raw.control)}\`.`,
      });
    } else if (raw.type !== control.type) {
      problems.push({
        gate: "content-field",
        message: `Field \`${name}\`: control \`${control.value}\` stores \`${control.type}\`, not \`${String(raw.type)}\`.`,
      });
    }
  }

  return problems;
};

const checkFonts = (project: Record<string, unknown>): ProjectProblem[] => {
  const fonts = Array.isArray(project.fontFamilies) ? project.fontFamilies : [];
  return fonts.flatMap((font, index) => {
    if (!isRecord(font) || !font.id || !font.family) {
      // Silent by design upstream: the font plugin logs "Invalid font data
      // received" and moves on, so the page falls back to a system face with
      // nothing raised. Caught here instead.
      return [
        {
          gate: "font" as const,
          message: `\`fontFamilies[${index}]\` needs both \`id\` (the Fontsource slug) and \`family\`. Without \`id\` no @font-face is emitted and the family silently does not load.`,
        },
      ];
    }
    return [];
  });
};

/**
 * Every problem in a generated project, cheapest gate first.
 *
 * A clean result does **not** mean the project renders — that needs the headless
 * render, which lives in `apps/web`. It means nothing here can be ruled out
 * without booting an editor.
 */
export const validateProject = (project: unknown): ProjectProblem[] => {
  if (!isRecord(project)) {
    return [{ gate: "envelope", message: "The project is not an object." }];
  }

  const problems = [
    ...checkEnvelope(project),
    ...checkFonts(project),
    ...checkContentFields(project),
  ];

  try {
    assertNoHtmlStringsInPages(project.pages);
  } catch (error) {
    if (error instanceof InvalidFragmentError) {
      problems.push({
        gate: "html-string",
        message: `${error.message}. Use component definition objects — GrapesJS parses a string with DOMParser, which does not exist on the server, so this 500s the published page.`,
      });
    } else {
      throw error;
    }
  }

  for (const { path, type } of findUnrenderableTypes(project.pages)) {
    problems.push({
      gate: "component-type",
      message: `\`${type}\` at ${path} is not a component type that renders in production. It would silently degrade to a bare div, losing its styling and behaviour.`,
    });
  }

  return problems;
};
