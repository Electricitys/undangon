import { describe, expect, it } from "vitest";
import { CONTENT_DS_ID, CONTENT_RECORD_ID } from "../content-fields";
import { guestRecord } from "../guest-fields";
import {
  messageTokens,
  renderMessageTemplate,
  toMsisdn,
  usedTokens,
  whatsappLink,
} from "./index";

const ctx = {
  guest: guestRecord({
    name: "Budi",
    salutation: "Bapak",
    code: "abc123",
    link: "https://undangon.id/i/ayu-budi?to=abc123",
  }),
  content: { brideName: "Ayu", groomName: "Budi" },
  invitation: { title: "Ayu & Budi", url: "https://undangon.id/i/ayu-budi" },
};

describe("renderMessageTemplate", () => {
  it("substitutes guest, content and invitation paths", () => {
    const body =
      "Kepada {{guest.values.greeting}},\n" +
      "Kami {{content.values.brideName}} & {{content.values.groomName}} " +
      "mengundang Anda. Buka: {{guest.values.link}}";

    expect(renderMessageTemplate(body, ctx)).toBe(
      "Kepada Bapak Budi,\n" +
        "Kami Ayu & Budi mengundang Anda. " +
        "Buka: https://undangon.id/i/ayu-budi?to=abc123",
    );
  });

  it("renders an unknown token as empty, never literal", () => {
    // The rule that matters: a leaked `{{…}}` in a message already delivered to
    // three hundred phones cannot be taken back.
    expect(renderMessageTemplate("Halo {{content.values.nope}}!", ctx)).toBe(
      "Halo !",
    );
  });

  it("renders a path that runs off the end of the object as empty", () => {
    expect(renderMessageTemplate("{{guest.values.name.deeper.still}}", ctx)).toBe("");
  });

  it("tolerates whitespace inside the braces", () => {
    expect(renderMessageTemplate("{{ guest.values.name }}", ctx)).toBe("Budi");
  });

  it("leaves text that merely looks like a token alone", () => {
    expect(renderMessageTemplate("Bayar {{ 50% }} di muka", ctx)).toBe(
      "Bayar {{ 50% }} di muka",
    );
  });

  it("stringifies numbers rather than dropping them", () => {
    const withSeats = { ...ctx, guest: guestRecord({ name: "Budi", seats: 2 }) };
    expect(renderMessageTemplate("{{guest.values.seats}} tempat", withSeats)).toBe(
      "2 tempat",
    );
  });

  it("renders every token empty when there is no guest at all", () => {
    expect(
      renderMessageTemplate("Kepada {{guest.values.greeting}}", {
        guest: guestRecord(null),
      }),
    ).toBe("Kepada ");
  });

  it("substitutes a repeated token everywhere it appears", () => {
    expect(
      renderMessageTemplate("{{guest.values.name}}, ya {{guest.values.name}}?", ctx),
    ).toBe("Budi, ya Budi?");
  });
});

describe("usedTokens", () => {
  it("lists each referenced path once, in order", () => {
    expect(
      usedTokens("{{guest.values.name}} {{invitation.url}} {{guest.values.name}}"),
    ).toEqual(["guest.values.name", "invitation.url"]);
  });
});

describe("messageTokens", () => {
  const project = {
    pages: [],
    dataSources: [
      {
        id: CONTENT_DS_ID,
        records: [{ id: CONTENT_RECORD_ID }],
        schema: {
          brideName: { type: "string", control: "text", label: "Nama mempelai wanita" },
        },
      },
    ],
  };

  it("offers the designer's own field labels, so there is no second list to maintain", () => {
    const content = messageTokens(project).filter((t) => t.group === "content");

    expect(content).toEqual([
      {
        path: "content.values.brideName",
        label: "Nama mempelai wanita",
        group: "content",
      },
    ]);
  });

  it("offers guest and invitation tokens even for a template with no content fields", () => {
    const tokens = messageTokens({ pages: [] });

    expect(tokens.some((t) => t.path === "guest.values.name")).toBe(true);
    expect(tokens.some((t) => t.path === "invitation.url")).toBe(true);
    expect(tokens.some((t) => t.group === "content")).toBe(false);
  });

  it("emits paths that actually resolve against a real context", () => {
    for (const token of messageTokens(project)) {
      const rendered = renderMessageTemplate(`{{${token.path}}}`, ctx);
      expect(typeof rendered).toBe("string");
    }
  });
});

describe("toMsisdn", () => {
  it("replaces the national trunk zero with the country code", () => {
    expect(toMsisdn("0812-3456-7890")).toBe("6281234567890");
  });

  it("accepts an already-international number, with or without punctuation", () => {
    expect(toMsisdn("+62 812 3456 7890")).toBe("6281234567890");
    expect(toMsisdn("62812.3456.7890")).toBe("6281234567890");
  });

  it("leaves a foreign number as typed rather than prefixing 62 onto it", () => {
    expect(toMsisdn("60123456789")).toBe("60123456789");
  });

  it("returns null when there is nothing usable, so the caller can hide the button", () => {
    expect(toMsisdn(undefined)).toBeNull();
    expect(toMsisdn("")).toBeNull();
    expect(toMsisdn("-")).toBeNull();
    expect(toMsisdn("12345")).toBeNull();
  });
});

describe("whatsappLink", () => {
  it("percent-encodes the message, newlines included", () => {
    expect(whatsappLink("08123456789", "Halo Budi\nSampai jumpa")).toBe(
      "https://wa.me/628123456789?text=Halo%20Budi%0ASampai%20jumpa",
    );
  });

  it("returns null for an unusable number", () => {
    expect(whatsappLink(null, "Halo")).toBeNull();
  });
});
