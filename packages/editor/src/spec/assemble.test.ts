import { describe, expect, it } from "vitest";
import type { ContentFieldDef } from "../content-fields";
import {
  assembleTemplate,
  PROJECT_KEYS,
  validateProject,
  withReservedFields,
  type AssembleInput,
  type Palette,
} from "./index";

const palette: Palette = {
  bg: "#F5F1E8",
  surface: "#FFFDF8",
  ink: "#2E2A25",
  muted: "#5C554C",
  accent: "#4A5A3D",
  onAccent: "#FFFFFF",
};

const fields: ContentFieldDef[] = [
  {
    name: "brideName",
    label: "Bride's name",
    control: "text",
    type: "string",
    default: "Ayu",
    group: "Couple",
  },
  {
    name: "akadDate",
    label: "Akad date",
    control: "date",
    type: "date",
    default: "2026-11-14",
    group: "Event",
  },
];

const section = {
  tagName: "section",
  attributes: { class: "bg-[var(--bg)] text-[var(--ink)] p-6" },
  components: [
    {
      tagName: "h1",
      type: "text",
      components: [{ type: "textnode", content: "Ayu & Bima" }],
    },
  ],
};

const input: AssembleInput = {
  title: "Sage & Cream",
  palette,
  fonts: [
    { id: "cormorant-garamond", family: "Cormorant Garamond", category: "serif" },
  ],
  contentFields: fields,
  sections: [section, { type: "srg-comp-rsvp-1" }, { type: "srg-comp-gift-1" }],
};

describe("assembleTemplate", () => {
  const project = assembleTemplate(input);

  it("emits exactly the seven permitted keys", () => {
    expect(Object.keys(project).sort()).toEqual([...PROJECT_KEYS].sort());
  });

  it("never emits `assets`", () => {
    // A real column, but not part of the project — the editor strips it before
    // every save and the schema rejects the document if it is present.
    expect(project).not.toHaveProperty("assets");
  });

  it("always produces a draft", () => {
    // A generator that could emit "production" is one bug from putting
    // unreviewed output on a public URL.
    expect(project.state).toBe("draft");
  });

  it("puts the palette in exactly one `:root` rule", () => {
    expect(project.styles).toHaveLength(1);
    const rule = project.styles[0] as { selectorsAdd: string; style: Record<string, string> };
    expect(rule.selectorsAdd).toBe(":root");
    expect(rule.style["--ink"]).toBe(palette.ink);
    // Kebab-case on the wire, camelCase in the token type — the mapping is the
    // whole reason this is a function and not a spread.
    expect(rule.style["--on-accent"]).toBe(palette.onAccent);
  });

  it("builds the content source with both a schema and a values record", () => {
    const source = project.dataSources[0] as {
      id: string;
      records: Record<string, unknown>[];
      schema: Record<string, Record<string, unknown>>;
    };
    expect(source.id).toBe("content");

    // The schema drives the customer's form...
    expect(source.schema.brideName).toMatchObject({
      type: "string",
      control: "text",
      label: "Bride's name",
      group: "Couple",
    });

    // ...and the record is what renders before they have filled anything in.
    // Without it a fresh template shows blanks where the design expects words.
    expect(source.records[0]).toMatchObject({ id: "values", brideName: "Ayu" });
  });

  it("omits the `guest` source", () => {
    // Platform-owned and injected at render. Declaring it would be a second,
    // stale copy of a schema the backend owns.
    const ids = (project.dataSources as { id: string }[]).map((s) => s.id);
    expect(ids).not.toContain("guest");
  });

  it("puts the sections in the wrapper, in order", () => {
    const page = project.pages[0] as {
      frames: { component: { type: string; components: { type?: string }[] } }[];
    };
    const wrapper = page.frames[0]!.component;
    expect(wrapper.type).toBe("wrapper");
    expect(wrapper.components).toHaveLength(3);
    expect(wrapper.components[1]!.type).toBe("srg-comp-rsvp-1");
  });

  it("keeps the font `id`, not just the family", () => {
    expect(project.fontFamilies[0]).toMatchObject({
      id: "cormorant-garamond",
      family: "Cormorant Garamond",
    });
  });

  it("produces a project that passes every pure gate", () => {
    expect(validateProject(project)).toEqual([]);
  });
});

describe("validateProject", () => {
  const good = assembleTemplate(input) as unknown as Record<string, unknown>;

  it("passes an assembled project", () => {
    expect(validateProject(good)).toEqual([]);
  });

  it("names `assets` specifically, because that is the one a model adds", () => {
    const [problem] = validateProject({ ...good, assets: [] });
    expect(problem!.gate).toBe("envelope");
    expect(problem!.message).toContain("`assets`");
    expect(problem!.message).toContain("database relationship");
  });

  it("rejects any other extra top-level key", () => {
    expect(validateProject({ ...good, version: 2 })[0]!.message).toContain("`version`");
  });

  it("rejects a non-draft state", () => {
    const problems = validateProject({ ...good, state: "production" });
    expect(problems.some((p) => p.message.includes('must be "draft"'))).toBe(true);
  });

  it("catches an HTML string anywhere in the tree", () => {
    const broken = assembleTemplate({
      ...input,
      sections: [{ tagName: "div", components: "<p>nope</p>" }],
    });
    const problems = validateProject(broken);
    expect(problems.some((p) => p.gate === "html-string")).toBe(true);
    expect(problems.find((p) => p.gate === "html-string")!.message).toContain("DOMParser");
  });

  it("catches a component type that would degrade to a bare div", () => {
    const broken = assembleTemplate({
      ...input,
      sections: [{ type: "srg-comp-carousel-1" }],
    });
    const problems = validateProject(broken);
    expect(problems.some((p) => p.gate === "component-type")).toBe(true);
  });

  it("catches a font missing its Fontsource id", () => {
    // The upstream failure is a log line and a system-font fallback — nothing
    // raised, nothing visible until someone looks at the page closely.
    const problems = validateProject({
      ...good,
      fontFamilies: [{ family: "Cormorant Garamond" }],
    });
    expect(problems.some((p) => p.gate === "font")).toBe(true);
  });

  it("catches an illegal control/type pairing", () => {
    const broken = assembleTemplate({
      ...input,
      contentFields: [
        { name: "akadDate", label: "Akad", control: "date", type: "string" } as ContentFieldDef,
      ],
    });
    const problems = validateProject(broken);
    expect(problems.some((p) => p.gate === "content-field")).toBe(true);
    expect(problems.find((p) => p.gate === "content-field")!.message).toContain("stores");
  });

  it("catches a field name that is not an identifier", () => {
    const broken = assembleTemplate({
      ...input,
      contentFields: [
        { name: "bride.name", label: "Bride", control: "text", type: "string" } as ContentFieldDef,
      ],
    });
    expect(
      validateProject(broken).some((p) => p.message.includes("plain identifier")),
    ).toBe(true);
  });

  it("flags a template with no content fields at all", () => {
    const broken = assembleTemplate({ ...input, contentFields: [] });
    const problems = validateProject(broken);
    expect(problems.some((p) => p.gate === "content-field")).toBe(true);
  });

  it("reports every problem in one pass, not the first", () => {
    // A generator repairs a whole document per round-trip; one failure at a time
    // would cost a model call each.
    const broken = assembleTemplate({
      ...input,
      sections: [{ type: "bogus-a" }, { type: "bogus-b" }],
    });
    const problems = validateProject({ ...(broken as object), assets: [] } as Record<string, unknown>);
    expect(problems.length).toBeGreaterThanOrEqual(3);
  });

  it("degrades on garbage rather than throwing", () => {
    expect(validateProject(null)[0]!.gate).toBe("envelope");
    expect(validateProject("nope")[0]!.gate).toBe("envelope");
  });
});

/**
 * The half of `RUNTIME_BLOCK_FOR_ROLE` that is easy to forget.
 *
 * A runtime block is placed as a one-line type reference, so nothing in the generation
 * pipeline looks inside it to discover which content fields it binds to — and the
 * generator's own `ContentFieldSchema` omits `repeater`, so a model could not declare an
 * agenda even if it knew to. Without this seeding, adding those roles to the map would
 * make every generated template ship a heading over an empty list.
 */
describe("withReservedFields", () => {
  const countdown = { type: "srg-comp-countdown-1" };
  const agenda = { type: "srg-comp-agenda-1" };

  it("declares the field a placed countdown binds to", () => {
    const [field] = withReservedFields([], [countdown]);
    expect(field?.name).toBe("eventDate");
    expect(field?.control).toBe("datetime");
  });

  it("declares the repeater a placed agenda binds to, columns and all", () => {
    // The column names are what every per-row resolver in the block is keyed on, so
    // losing them would render an agenda of blank rows.
    const [field] = withReservedFields([], [agenda]);
    expect(field?.control).toBe("repeater");
    expect(field?.fields?.map((column) => column.name)).toContain("startAt");
    expect(field?.default).toHaveLength(2);
  });

  it("finds a block nested inside an authored section", () => {
    // A model may wrap a placed block in its own layout, so the walk cannot look at the
    // top level only.
    const nested = { tagName: "section", components: [{ tagName: "div", components: [countdown] }] };
    expect(withReservedFields([], [nested]).map((f) => f.name)).toEqual(["eventDate"]);
  });

  it("adds nothing when no runtime block needs it", () => {
    expect(withReservedFields([], [section, { type: "srg-comp-rsvp-1" }])).toEqual([]);
  });

  it("leaves a field the model already declared alone", () => {
    // The model may have a better label for this template's tone, and the assembler has
    // no business second-guessing it.
    const own = {
      name: "eventDate",
      label: "Hari bahagia",
      control: "datetime" as const,
      type: "date" as const,
    };
    const result = withReservedFields([own], [countdown]);
    expect(result).toHaveLength(1);
    expect(result[0]?.label).toBe("Hari bahagia");
  });

  it("is what makes a placed agenda actually declare its field end to end", () => {
    const project = assembleTemplate({ ...input, sections: [agenda] });
    const schema = (project.dataSources[0] as { schema: Record<string, unknown> }).schema;

    expect(schema).toHaveProperty("agenda");
    // And the columns survive the schema round trip — the bug the old hand-rolled
    // serializer in `contentSource` had, which dropped `fields` entirely.
    expect((schema.agenda as { fields?: unknown[] }).fields).toHaveLength(5);
  });
});
