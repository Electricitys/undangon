import type { ComponentDefinition } from "../blocks/types";
import type { ContentFieldDef } from "../content-fields";
import { CONTENT_DS_ID, CONTENT_RECORD_ID } from "../content-fields";
import type { Palette } from "./palette";

/**
 * Sections in, `ProjectData` out. Deterministic, pure, no model call.
 *
 * This is the half of generation that must never be left to a model. A model is
 * good at "what should this section look like" and bad at remembering that the
 * envelope takes exactly seven keys, that `assets` is forbidden, that the content
 * source's record id is `values`, or that the palette belongs in one `:root` rule.
 * Every one of those is a fixed fact, so a bug here is fixed once for every
 * template ever generated — which is not true of anything in a prompt.
 *
 * It is also the single place that knows the envelope shape, so the spec's worked
 * example and the generator's output cannot drift into disagreeing.
 */

/** A Fontsource family. `id` is the slug the `@font-face` URL is built from. */
export type AssembleFont = {
  id: string;
  family: string;
  category?: string;
};

export type AssembleInput = {
  title: string;
  palette: Palette;
  /** Heading and body faces. At most two; more is a design smell, not an error. */
  fonts: AssembleFont[];
  /** What the customer will fill in. `default` seeds the placeholder. */
  contentFields: ContentFieldDef[];
  /** One entry per section, in page order. Already generated or hand-authored. */
  sections: ComponentDefinition[];
};

/** The seven keys, and nothing else. */
export type AssembledProject = {
  title: string;
  state: "draft";
  dataSources: unknown[];
  pages: unknown[];
  fontFamilies: unknown[];
  styles: unknown[];
  symbols: unknown[];
};

/**
 * The palette as one `:root` rule.
 *
 * One rule, not forty class strings, is what keeps a generated template
 * *editable*: recolouring is a single edit, and sections generated independently
 * stay coherent because they all reference the same variables rather than each
 * inventing its own beige.
 *
 * `selectorsAdd` is GrapesJS's raw-selector escape hatch — `selectors` holds
 * parsed class/id tokens and cannot express `:root`.
 */
const paletteRule = (palette: Palette) => ({
  selectors: [],
  selectorsAdd: ":root",
  style: {
    "--bg": palette.bg,
    "--surface": palette.surface,
    "--ink": palette.ink,
    "--muted": palette.muted,
    "--accent": palette.accent,
    "--on-accent": palette.onAccent,
  },
});

/**
 * The reserved `content` source: definitions on `schema`, placeholders on the
 * single `values` record.
 *
 * Both halves are required. The schema is what the customer's form is built from;
 * the record is what renders before they have filled anything in, and without it
 * a fresh template shows blanks where the design expects words.
 */
const contentSource = (fields: ContentFieldDef[]) => {
  const schema: Record<string, Record<string, unknown>> = {};
  const values: Record<string, unknown> = { id: CONTENT_RECORD_ID };

  for (const field of fields) {
    schema[field.name] = {
      type: field.type,
      control: field.control,
      label: field.label,
      ...(field.default !== undefined && { default: field.default }),
      ...(field.group && { group: field.group }),
      ...(field.placeholder && { placeholder: field.placeholder }),
      ...(field.helpText && { helpText: field.helpText }),
      ...(field.required !== undefined && { required: field.required }),
      ...(field.options && { options: field.options }),
      ...(field.order !== undefined && { order: field.order }),
    };
    if (field.default !== undefined) values[field.name] = field.default;
  }

  return { id: CONTENT_DS_ID, records: [values], schema };
};

/**
 * Build the project.
 *
 * `state` is always `"draft"`. Publishing is a separate, deliberate operation —
 * a generator that could emit `"production"` would be one bug away from putting
 * unreviewed output on a public URL.
 *
 * The `guest` source is deliberately absent: it is platform-owned and injected at
 * render time, so declaring it here would be a second, stale copy of a schema the
 * backend owns.
 */
export const assembleTemplate = (input: AssembleInput): AssembledProject => ({
  title: input.title,
  state: "draft",
  fontFamilies: input.fonts.map((font) => ({
    id: font.id,
    family: font.family,
    ...(font.category && { category: font.category }),
  })),
  styles: [paletteRule(input.palette)],
  symbols: [],
  dataSources: [contentSource(input.contentFields)],
  pages: [
    {
      id: "home",
      name: "Home",
      frames: [
        {
          id: "frame",
          component: { type: "wrapper", components: input.sections },
        },
      ],
    },
  ],
});
