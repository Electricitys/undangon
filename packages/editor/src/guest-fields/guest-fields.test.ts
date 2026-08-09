import { describe, expect, it } from "vitest";
import { CONTENT_DS_ID, CONTENT_RECORD_ID, withContentValues } from "../content-fields";
import {
  GUEST_DS_ID,
  GUEST_FIELDS,
  GUEST_RECORD_ID,
  GUEST_SCHEMA,
  guestFieldPath,
  guestRecord,
  withGuestValues,
} from "./index";

const project = () => ({
  pages: [{ name: "Home page" }],
  dataSources: [
    { id: "globalData", records: [], schema: { id: { type: "string" } } },
    {
      id: CONTENT_DS_ID,
      records: [{ id: CONTENT_RECORD_ID }],
      schema: { brideName: { type: "string", control: "text", label: "Bride" } },
    },
  ],
});

const source = (pd: any, id: string) =>
  pd.dataSources.find((d: any) => d.id === id);

const record = (pd: any) => source(pd, GUEST_DS_ID)?.records?.[0];

describe("guestRecord", () => {
  it("fills every declared field, so no binding resolves to undefined", () => {
    const values = guestRecord({ name: "Budi" });

    for (const field of GUEST_FIELDS) {
      expect(values, `missing ${field.name}`).toHaveProperty(field.name);
    }
  });

  it("derives greeting from salutation + name", () => {
    expect(guestRecord({ salutation: "Bapak", name: "Budi" }).greeting).toBe(
      "Bapak Budi",
    );
  });

  it("leaves no stray space when there is no salutation", () => {
    expect(guestRecord({ name: "Budi" }).greeting).toBe("Budi");
  });

  it("renders an unaddressed page as empty strings, never undefined", () => {
    const values = guestRecord(null);
    expect(values.name).toBe("");
    expect(values.greeting).toBe("");
    expect(values.link).toBe("");
  });

  it("trims, so a pasted name does not greet with a leading space", () => {
    expect(guestRecord({ name: "  Budi  ", salutation: " Ibu " }).greeting).toBe(
      "Ibu Budi",
    );
  });
});

describe("withGuestValues", () => {
  it("creates the reserved source with its schema when absent", () => {
    const next: any = withGuestValues(project(), { name: "Budi" });
    const ds = source(next, GUEST_DS_ID);

    expect(ds).toBeDefined();
    expect(ds.schema).toEqual(GUEST_SCHEMA);
    expect(record(next).name).toBe("Budi");
    expect(record(next).id).toBe(GUEST_RECORD_ID);
  });

  it("does not mutate the project it was given", () => {
    const original = project();
    const before = JSON.stringify(original);

    withGuestValues(original, { name: "Budi" });

    expect(JSON.stringify(original)).toBe(before);
  });

  it("shares `pages` by reference — the cheap half must stay cheap", () => {
    const original = project();
    const next: any = withGuestValues(original, { name: "Budi" });

    expect(next.pages).toBe(original.pages);
  });

  it("replaces the record rather than appending, so nothing stale survives", () => {
    const once: any = withGuestValues(project(), { name: "Budi" });
    const twice: any = withGuestValues(once, { name: "Ayu" });

    expect(source(twice, GUEST_DS_ID).records).toHaveLength(1);
    expect(record(twice).name).toBe("Ayu");
  });

  it("leaves the content source untouched", () => {
    const withContent: any = withContentValues(project(), { brideName: "Ayu" });
    const next: any = withGuestValues(withContent, { name: "Budi" });

    expect(source(next, CONTENT_DS_ID).records[0].brideName).toBe("Ayu");
    expect(source(next, CONTENT_DS_ID).schema.brideName.label).toBe("Bride");
  });

  it("still produces a record for a project that has no dataSources at all", () => {
    const next: any = withGuestValues({ pages: [] }, { name: "Budi" });
    expect(record(next).name).toBe("Budi");
  });
});

describe("guestFieldPath", () => {
  it("matches the shape the binding picker and the message tokens use", () => {
    expect(guestFieldPath("name")).toBe(`${GUEST_DS_ID}.${GUEST_RECORD_ID}.name`);
  });
});
