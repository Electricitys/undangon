import type { ComponentDefinition } from "../blocks/types";
import type { ContentFieldDef } from "../content-fields";
import {
  CONTENT_DS_ID,
  CONTENT_RECORD_ID,
  contentFieldToSchemaEntry,
} from "../content-fields";
// The specific modules, never the plugin barrels: these are pure field declarations and
// must not drag a GrapesJS plugin into a path the API imports for validation.
import { AGENDA_FIELD } from "../plugins/Agenda/agenda-field";
import { EVENT_DATE_FIELD } from "../plugins/Countdown/event-date-field";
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
    // `contentFieldToSchemaEntry`, not a local copy. This function used to hand-roll the
    // same mapping and **omitted `fields`**, so a repeater declared through the assembler
    // silently lost its columns — and a column name is what every per-row resolver in an
    // agenda or a gallery is keyed on.
    schema[field.name] = contentFieldToSchemaEntry(field);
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
/**
 * The content fields a placed runtime block binds to, guaranteed present.
 *
 * A runtime block is placed as a **one-line type reference** — `{ "type":
 * "srg-comp-agenda-1" }` — so nothing in the generation pipeline ever looks inside it to
 * discover that it needs an `agenda` repeater or an `eventDate`. And it could not declare
 * them anyway: the generator's own `ContentFieldSchema` omits `repeater`, so a model
 * cannot ask for one.
 *
 * Without this, adding those roles to `RUNTIME_BLOCK_FOR_ROLE` would make every generated
 * template ship an agenda that publishes a heading over an empty list — plus the
 * `#<id>{display:none}` rule an empty collection mints — and a countdown frozen in its
 * no-date state. The role map and this table are one change; do not add to one without
 * the other.
 */
const RESERVED_FIELDS_FOR_TYPE: Readonly<Record<string, ContentFieldDef[]>> = {
  "srg-comp-countdown-1": [EVENT_DATE_FIELD],
  "srg-comp-agenda-1": [AGENDA_FIELD],
};

/** Every `type` string in a section tree, however deeply nested. */
const typesIn = (node: unknown, found: Set<string>): Set<string> => {
  if (!node || typeof node !== "object") return found;

  if (Array.isArray(node)) {
    node.forEach((child) => typesIn(child, found));
    return found;
  }

  const candidate = node as { type?: unknown; components?: unknown };
  if (typeof candidate.type === "string") found.add(candidate.type);
  if (candidate.components) typesIn(candidate.components, found);
  return found;
};

/**
 * The model's own fields, plus any a placed runtime block requires.
 *
 * A field the model already declared under the same name **wins** — it may have a better
 * label for this template's tone, and overwriting it would be the assembler second-
 * guessing the generator for no reason.
 */
export const withReservedFields = (
  fields: ContentFieldDef[],
  sections: ComponentDefinition[],
): ContentFieldDef[] => {
  const declared = new Set(fields.map((field) => field.name));
  const present = typesIn(sections, new Set<string>());
  const extra: ContentFieldDef[] = [];

  for (const type of present) {
    for (const field of RESERVED_FIELDS_FOR_TYPE[type] ?? []) {
      if (declared.has(field.name)) continue;
      declared.add(field.name);
      extra.push(field);
    }
  }

  return [...fields, ...extra];
};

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
  dataSources: [
    contentSource(withReservedFields(input.contentFields, input.sections)),
  ],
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
