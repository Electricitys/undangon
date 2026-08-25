import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { request, type APIRequestContext } from "@playwright/test";
import { assembleTemplate, EDITOR_SPEC } from "@repo/editor/spec";
// The specific module, never the `@repo/editor/plugins` barrel.
import { gallerySectionComponents, photoCard } from "@repo/editor/plugins/Gallery";
import {
  DRESSCODE_FIELD,
  DRESSCODE_FIELD_NAME,
  dresscodeRepeatDefinition,
  dresscodeSection,
} from "@repo/editor/plugins/Dresscode";
import { contentFieldToSchemaEntry } from "@repo/editor/content-fields";

// `apps/web` is an ESM package (`"type": "module"` upstream), so `__dirname`
// does not exist here. Derived rather than hardcoded so the path survives the
// file being moved.
const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * Seeds everything the specs need, over HTTP, before any browser starts.
 *
 * ## Why over the API and not through the UI
 *
 * Every spec would otherwise begin by logging in and building a guest list
 * through forms — seconds per test, and worse, a broken login would make all
 * five specs report as guest-list failures. Seeding here means each spec starts
 * from a known state and asserts exactly one journey. Logging in through the
 * form is itself a journey, and it is the one thing this file does *not* cover;
 * it is left to the app's own auth work rather than smuggled in as setup.
 *
 * ## Why two teams
 *
 * The free tier is not "the paid tier with a small number" — it is a different
 * surface (quick send, nothing stored, no cap). Asserting that needs a team whose
 * plan really has `maxGuests: 0`, and it must be its own team, because a plan is
 * resolved per team and the paid fixture would otherwise be dragged down with it.
 *
 * Fixtures are written to `fixtures.json` rather than exported, because Playwright
 * loads specs in separate module registries from global setup.
 */

/**
 * The web origin, and every call below prefixes `/api` itself.
 *
 * Not `baseURL: ".../api"`: Playwright resolves a request path with `new URL()`,
 * so a leading-slash path resolves against the *origin* and silently discards the
 * `/api` prefix — which shows up as a 404 rendered by Next rather than as a
 * configuration error.
 *
 * Deliberately the web origin rather than the API's own port, because the proxy
 * (`apps/web/proxy.ts`) is what makes the session cookie first-party. Logging in
 * through it is the only way `storageState` produces a cookie the browser will
 * actually send.
 */
const ORIGIN = process.env.E2E_BASE_URL || "http://localhost:3000";

const AUTH_DIR = path.join(here, ".auth");
const STATE_FILE = path.join(AUTH_DIR, "user.json");
/**
 * A second signed-in state, for the designer.
 *
 * The suite runs as the `paid` fixture everywhere else, and that user is
 * deliberately `roles: ["user"]` — a customer, which is what most journeys are
 * about. `/templates` and `/blocks` are gated on `DESIGNER_ROLES`, so a spec that
 * needs those opts in with `test.use({ storageState: DESIGNER_STATE_FILE })`
 * rather than the whole suite being promoted to a role it does not need.
 */
const DESIGNER_STATE_FILE = path.join(AUTH_DIR, "designer.json");
const FIXTURES_FILE = path.join(AUTH_DIR, "fixtures.json");

const stamp = () => Math.random().toString(36).slice(2, 8);

export type E2EFixtures = {
  paid: {
    username: string;
    invitationId: number;
    slug: string;
    guestCodes: string[];
    checkinCode: string;
  };
  free: {
    username: string;
    invitationId: number;
    slug: string;
  };
  /** A published invitation carrying a **cover** block, on the paid team. */
  cover: {
    invitationId: number;
    slug: string;
    guestCode: string;
  };
  /** A published invitation carrying the **wishes** wall, on the paid team. */
  wishes: {
    invitationId: number;
    slug: string;
  };
  /**
   * A published invitation carrying the **RSVP** block and no guests — the
   * code-less path, where an answer lands in `wishes` rather than `guests.rsvp`.
   */
  publicRsvp: {
    invitationId: number;
    slug: string;
  };
  /** A published invitation carrying the **kado digital** section. */
  gift: {
    invitationId: number;
    slug: string;
  };
  /**
   * Countdown, agenda, location and share on one published page. Together because none
   * of them overlays another, so one page proves four blocks render.
   */
  sections: {
    invitationId: number;
    slug: string;
  };
  /** The **gallery**, alone, because its lightbox is `fixed inset-0 z-50`. */
  gallery: {
    invitationId: number;
    slug: string;
  };
  /**
   * The **dresscode** palette, whose swatches are painted by an SVG `fill` and
   * therefore have to survive with JavaScript switched off.
   */
  dresscode: {
    invitationId: number;
    slug: string;
    /** The colours seeded into the field, so a spec asserts against real values. */
    colours: string[];
  };
  /** A published invitation styled with classes the Tailwind scanner cannot see. */
  utilities: {
    invitationId: number;
    slug: string;
  };
  /** A published invitation carrying **animation** on two elements. */
  animation: {
    invitationId: number;
    slug: string;
  };
  /** A published invitation with a **loading screen** over one animated element. */
  loader: {
    invitationId: number;
    slug: string;
  };
  /** A published invitation carrying a **Lottie** block with a poster. */
  lottie: {
    invitationId: number;
    slug: string;
    /** The normalised animation JSON's URL, so a spec can assert what was fetched. */
    assetUrl: string;
  };
  /** The worked example from `EDITOR_SPEC`, published. */
  specExample: {
    invitationId: number;
    slug: string;
  };
  /** Stage ④ output — `assembleTemplate`, published. */
  assembled: {
    invitationId: number;
    slug: string;
  };
  /**
   * A **template**, owned by a user with the `designer` role.
   *
   * The only fixture that is not an invitation, and the only one whose owner is a
   * designer — both because designer mode lives in the template and block editors
   * and nowhere else (`editor-config.tsx`), and those routes are gated on
   * `DESIGNER_ROLES`.
   */
  designerTemplate: {
    username: string;
    templateId: number;
    slug: string;
    /**
     * An invitation on the **same** team, so the negative assertion is meaningful.
     *
     * Designer mode is gated by resource, not by role: `PluginFreePosition` is in
     * the template and block plugin sets and not the invitation one. Asserting its
     * absence for a user who lacks the role would prove nothing; asserting it for a
     * designer who has it proves the gate is where we think it is.
     */
    invitationSlug: string;
  };
  /**
   * A **listed** marketplace template with content fields (two sections, two
   * half-width fields, one image field) — what the anonymous onboarding funnel
   * at `/start/[slug]` renders. Seeded through the real path: submitted by a
   * selling designer, approved by the admin.
   */
  startFunnel: {
    templateId: number;
    slug: string;
    title: string;
  };
};

const json = async (res: Awaited<ReturnType<APIRequestContext["post"]>>) => {
  const body = await res.text();
  if (!res.ok()) {
    throw new Error(`${res.status()} ${res.url()}\n${body}`);
  }
  return body ? JSON.parse(body) : {};
};

/**
 * Logs in and returns a context whose cookie the API will actually honour.
 *
 * `Origin` is not decoration. Payload's `csrf` allowlist is what protects the
 * session cookie, and it **refuses cookie authentication outright when the
 * request carries no matching `Origin`** — the login succeeds, the cookie is
 * stored, and every subsequent call comes back `user: null`. A browser sets the
 * header for you; `request.newContext()` does not, so setting it here is what
 * makes this context behave like the browser the specs will use.
 *
 * (Confirmed against the API directly, not just through the proxy: the same
 * cookie works with `Origin` and fails without it.)
 */
const login = async (username: string, password: string) => {
  const ctx = await request.newContext({
    baseURL: ORIGIN,
    extraHTTPHeaders: { Origin: ORIGIN },
  });
  await json(
    await ctx.post("/api/users/login", { data: { username, password } }),
  );
  return ctx;
};

/**
 * Creates a user, gives their personal team a plan with exactly these features,
 * and returns a context already logged in as them.
 *
 * The plan is created per fixture rather than reusing a seeded tier: `free` is
 * `isDefault`, so an operator tuning it would silently change what these specs
 * assert. The same reasoning as `grantTeamPlan` in the integration suite.
 */
const seedUser = async (
  admin: APIRequestContext,
  features: Record<string, unknown>,
  roles: string[] = ["user"],
) => {
  const username = `e2e-${stamp()}`;
  const password = "changeme";

  await json(
    await admin.post("/api/users", {
      data: {
        username,
        email: `${username}@example.com`,
        password,
        roles,
      },
    }),
  );

  const ctx = await login(username, password);

  // `/teams/mine` provisions the personal space if it does not exist yet, so this
  // is both the lookup and the guarantee that there is something to bill.
  const mine = await json(await ctx.get("/api/teams/mine"));
  const teamId: number = mine.teams?.[0]?.id ?? mine.docs?.[0]?.id;
  if (!teamId) throw new Error(`No personal team for ${username}`);

  const plan = await json(
    await admin.post("/api/plans", {
      data: {
        slug: `e2e-plan-${stamp()}`,
        name: "E2E Plan",
        priceCents: 1000,
        isPublic: false,
        features: {
          maxInvitations: null,
          maxTemplates: null,
          storageMb: null,
          ...features,
        },
      },
    }),
  );

  await json(
    await admin.post("/api/subscriptions", {
      data: { team: teamId, plan: plan.doc?.id ?? plan.id, status: "active" },
    }),
  );

  return { ctx, username, teamId };
};

/**
 * A minimal GrapesJS project carrying the RSVP block.
 *
 * A bare `POST /invitations` leaves `data` empty, and an empty project renders an
 * empty page — so the RSVP spec would be asserting against nothing. The block is
 * placed by component type, which is how the editor stores it too: the plugin is
 * registered for `production` in `runtime-plugins.ts`, so the headless render
 * resolves the type and runs its script exactly as it would for a real design.
 */
/**
 * `dataSources` is a parameter because a gallery or an agenda fixture has to **declare
 * its content field** — a `data-collection` binds by field name, so with an empty
 * `dataSources` it resolves to nothing and the section publishes one ghost row.
 */
const projectWith = (components: unknown[], dataSources: unknown[] = []) => ({
  pages: [
    {
      id: "home",
      name: "Home",
      frames: [{ id: "frame", component: { type: "wrapper", components } }],
    },
  ],
  styles: [],
  symbols: [],
  dataSources,
});

const projectWithRsvp = () => projectWith([{ type: "srg-comp-rsvp-1" }]);

/**
 * The start-funnel fixture's design: a content-field contract with everything
 * the anonymous onboarding form has to handle — two half-width fields under a
 * described section, a date under a second section, and an image field, which
 * the form must *defer* (no asset library without a session) rather than render.
 *
 * `order` is stamped explicitly for the reason the panel always stamps it:
 * jsonb does not preserve key order.
 */
const projectWithContentFieldsForm = () =>
  projectWith(
    [{ type: "text", content: "Undangan" }],
    [
      {
        id: "content",
        records: [
          { id: "values", brideName: "Ayu", groomName: "Budi", eventDate: "2027-01-17" },
        ],
        schema: {
          brideName: {
            type: "string",
            control: "text",
            label: "Bride's name",
            group: "Couple",
            required: true,
            default: "Ayu",
            span: "half",
            order: 0,
          },
          groomName: {
            type: "string",
            control: "text",
            label: "Groom's name",
            group: "Couple",
            required: true,
            default: "Budi",
            span: "half",
            order: 1,
          },
          eventDate: {
            type: "date",
            control: "date",
            label: "Event date",
            group: "Event",
            default: "2027-01-17",
            order: 2,
          },
          couplePhoto: {
            type: "string",
            control: "image",
            label: "Couple photo",
            group: "Event",
            order: 3,
          },
          __layout: {
            groups: { Couple: { description: "Who is getting married" } },
          },
        },
      },
    ],
  );

/** A 1×1 transparent PNG — the smallest thing the listing gate accepts as a preview. */
const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

/**
 * A cover block on its own invitation.
 *
 * Kept apart from the RSVP fixture on purpose: a cover is `fixed inset-0 z-50`,
 * and putting one over the RSVP form would make every click in that spec depend
 * on the cover's own open/closed state.
 *
 * **Shipped open**, i.e. on the `initialValue` default. It was pinned to
 * `initialValue: false` "so the page is inspectable", but the spec that reads it
 * is `request.get`-only — no browser, nothing to obscure — so all that bought was
 * a fixture in the one state that carries no risk. Open is what real invitations
 * ship in, and it is the state whose markup has to already say `data-open="true"`:
 * shipping `"false"` and letting the trailing component script flip it is a flash
 * of the whole invitation followed by the cover fading in over it.
 *
 * This fixture exists for one reason — the cover block's markup used to be an
 * HTML string, and GrapesJS parses those through `DOMParser`, which does not
 * exist in Node. That made a placed cover a guaranteed 500 on the published page
 * and nothing caught it, because no test had ever put one on a page.
 */
const projectWithCover = () => projectWith([{ type: "srg-comp-cover-1" }]);

/**
 * The wishes wall on its own invitation.
 *
 * Separate from the RSVP fixture because the wishes spec *posts* — it changes the
 * page it asserts on, and sharing an invitation with a spec that counts guest rows
 * would make each depend on the other's ordering.
 */
const projectWithWishes = () => projectWith([{ type: "srg-comp-wishes-1" }]);

/**
 * The five blocks that fill the rest of the invitation reading order, on one page.
 *
 * Together rather than one each, because none of them overlays another — unlike the cover
 * (`fixed inset-0 z-50`) and unlike the gallery's lightbox, which is why *that* one is on
 * its own below. One published page then proves five blocks render, which is the
 * assertion that would have caught the HTML-string 500.
 *
 * The agenda declares its repeater through `dataSources`: `collectionId` **is** the field
 * name, so without the declaration it resolves to nothing.
 */
const AGENDA_FIELD_SCHEMA = {
  type: "json",
  control: "repeater",
  label: "Rangkaian acara",
  itemLabel: "Acara",
  default: [
    {
      title: "Akad Nikah",
      startAt: "2026-11-14T09:00",
      endAt: "2026-11-14T10:30",
      place: "Masjid Agung",
      note: "",
    },
    {
      title: "Resepsi",
      startAt: "2026-11-14T11:00",
      endAt: "",
      place: "Gedung Serbaguna",
      note: "",
    },
  ],
  fields: [
    { name: "title", type: "string", control: "text", label: "Nama acara" },
    { name: "startAt", type: "date", control: "datetime", label: "Mulai" },
    { name: "endAt", type: "date", control: "datetime", label: "Selesai" },
    { name: "place", type: "string", control: "text", label: "Lokasi" },
    { name: "note", type: "string", control: "textarea", label: "Catatan" },
  ],
};

/** Far enough out that the countdown is still counting whenever this suite runs. */
const EVENT_DATE_SCHEMA = {
  type: "date",
  control: "datetime",
  label: "Tanggal acara",
  default: "2099-11-14T09:00",
};

const projectWithSections = () =>
  projectWith(
    [
      { type: "srg-comp-countdown-1" },
      { type: "srg-comp-agenda-1" },
      { type: "srg-comp-location-1", address: "Hotel Mulia, Jakarta" },
      { type: "srg-comp-share-1" },
      // The plain layout repeat, on this page rather than its own: it overlays nothing,
      // and the assertion that matters is simply that a published page renders `count`
      // copies — which is what catches a type missing from `runtime-plugins.ts`.
      { type: "srg-comp-repeat-1", count: 3 },
    ],
    [
      {
        id: "content",
        records: [{ id: "values" }],
        schema: { agenda: AGENDA_FIELD_SCHEMA, eventDate: EVENT_DATE_SCHEMA },
      },
    ],
  );

/**
 * The gallery on its own invitation, for the same reason the cover is: its lightbox is
 * `fixed inset-0 z-50`, so once opened it would swallow every click in a shared spec.
 *
 * Real image URLs, because the block **hides a card whose `src` is still GrapesJS's
 * placeholder** — a spec built on placeholders would assert against an empty grid.
 */
const projectWithGallery = () =>
  projectWith([
    {
      type: "srg-comp-gallery-1",
      /**
       * Built through the block's own `gallerySectionComponents`, **not** by hand.
       * Overriding `components` with just a grid drops the heading and — fatally — the
       * lightbox, so every interaction spec would run against a section that never had
       * one. Passing the cards in as grid children is the supported seam, and it is the
       * same call the runtime `Galeri:` panel entry makes.
       */
      components: gallerySectionComponents([
        // The block's **own** `photoCard`, not a hand-rolled copy. A local copy is how the
        // cards ended up without the `tabindex` that makes them keyboard-reachable, so the
        // spec was asserting against a card shape no real gallery has.
        photoCard("Lamaran", "https://placehold.co/600x400/eee/333?text=Satu"),
        photoCard("Prewedding", "https://placehold.co/600x400/ddd/333?text=Dua"),
      ]),
    },
  ]);

/** The palette the dresscode fixture publishes, in row order. */
export const DRESSCODE_COLOURS = ["#8a9a5b", "#c9a227", "#7d5a5a"];

/**
 * The dresscode section, on its own invitation.
 *
 * Built through the block's **own** builders — `dresscodeSection` plus
 * `dresscodeRepeatDefinition` — for the reason the gallery fixture gives: a
 * hand-rolled copy drifts from the shipped shape and the spec then asserts against
 * markup no real block has.
 *
 * The point of the fixture is narrow and unusual: this block declares
 * `environments: ["editor"]`, so **nothing of it is loaded at render time**. If a
 * swatch ever needed a script or a registered type, this page would publish grey
 * boxes and only a browser would notice.
 */
const projectWithDresscode = () =>
  projectWith(
    [
      dresscodeSection([
        dresscodeRepeatDefinition(DRESSCODE_FIELD),
      ]) as unknown as Record<string, unknown>,
    ],
    [
      {
        id: "content",
        records: [
          {
            id: "values",
            [DRESSCODE_FIELD_NAME]: DRESSCODE_COLOURS.map((colour, index) => ({
              colour,
              name: ["Sage", "Emas", "Dusty rose"][index],
            })),
          },
        ],
        // Derived from the block's own field definition rather than retyped, so a
        // column rename cannot leave the fixture declaring a shape the block does
        // not bind to.
        schema: {
          [DRESSCODE_FIELD_NAME]: contentFieldToSchemaEntry(DRESSCODE_FIELD),
        },
      },
    ],
  );

/**
 * The digital gift section, placed by component type with no children — so the
 * type's own defaults (two account cards, a QRIS slot) are what gets rendered.
 * That is the point: the spec asserts the *shipped* block survives a headless
 * render, which is the only thing that catches an HTML-string `components`.
 */
const projectWithGift = () => projectWith([{ type: "srg-comp-gift-1" }]);

/**
 * Utility classes that appear **nowhere in the codebase** — the whole point.
 *
 * Tailwind's build-time scanner reads source files. A class a designer typed into
 * the canvas, or a generator produced, exists only in the database, so the
 * scanner never sees it: the page rendered correctly on the canvas (which runs
 * the browser JIT) and published unstyled. `tailwind-runtime.ts` compiles these
 * on the server at render time.
 *
 * If any of these ever gets hard-coded into a component, the test still passes
 * and stops proving anything. Pick values no designer would type by hand.
 */
export const UNSCANNED_CLASSES = {
  tracking: "tracking-[0.47em]",
  bg: "bg-[#a3b18a]",
  rotate: "rotate-[7deg]",
  /**
   * An **arbitrary variant**, which is a strictly harder case than the three
   * above and was broken on its own.
   *
   * `getHtml()` escapes attribute values, so this serialises as
   * `[&amp;>*]:tracking-[0.31em]`. The candidate scanner used to hand Tailwind
   * that literal string, which is not a valid arbitrary variant, so it compiled
   * nothing — while the canvas, where the browser JIT reads the un-escaped live
   * DOM, rendered it perfectly. `@repo/editor/render/class-candidates`
   * entity-decodes to close that gap.
   *
   * The `>` matters as much as the `&`: both are escaped, and the decode order
   * has to handle them without double-decoding.
   */
  arbitraryVariant: "[&>*]:tracking-[0.31em]",
} as const;

/**
 * The worked example out of `EDITOR_SPEC`, parsed straight from the prompt text.
 *
 * That example teaches a model more than all the prose around it, because a model
 * copies its shape exactly. So it is the worst possible place for a mistake — and
 * asserting it "looks right" is not enough. Seeding it as a real invitation and
 * publishing it proves the thing that actually matters: **the example in the
 * prompt renders.**
 *
 * `spec.test.ts` already checks it statically (seven keys, no HTML strings, only
 * renderable types, legal control/type pairs). This is the other half — the
 * headless renderer, the runtime plugins, and the Tailwind compiler, on the real
 * published route.
 */
const projectFromSpecExample = () => {
  const blocks = [...EDITOR_SPEC.matchAll(/```json\n([\s\S]*?)```/g)].map(
    (match) => match[1]!,
  );
  const largest = blocks.sort((a, b) => b.length - a.length)[0]!;
  return JSON.parse(largest) as Record<string, unknown>;
};

/**
 * Stage ④ of the generator, exercised without a model.
 *
 * `assembleTemplate` is the deterministic half — sections in, `ProjectData` out —
 * and a bug in it would be reproduced in every template ever generated. Its unit
 * tests cover the shape; this covers the thing that actually matters, which is
 * that the shape it produces **publishes**.
 *
 * The sections here stand in for stage ③'s output: one authored section using
 * palette tokens and a content binding, and one interactive block placed by
 * reference. That is the mix every real plan produces.
 */
const projectFromAssembler = () =>
  assembleTemplate({
    title: "Assembled Fixture",
    palette: {
      bg: "#F5F1E8",
      surface: "#FFFDF8",
      ink: "#2E2A25",
      muted: "#5C554C",
      accent: "#4A5A3D",
      onAccent: "#FFFFFF",
    },
    fonts: [
      { id: "cormorant-garamond", family: "Cormorant Garamond", category: "serif" },
    ],
    contentFields: [
      {
        name: "brideName",
        label: "Bride's name",
        control: "text",
        type: "string",
        default: "Ayu",
        group: "Couple",
      },
    ],
    sections: [
      {
        tagName: "section",
        attributes: {
          class: "bg-[var(--bg)] text-[var(--ink)] px-6 py-16 text-center",
        },
        components: [
          {
            tagName: "p",
            type: "text",
            attributes: { class: "text-[var(--muted)] tracking-[0.29em]" },
            components: [{ type: "textnode", content: "Assembled Section" }],
          },
          {
            tagName: "h1",
            type: "text",
            editable: false,
            attributes: { class: "text-4xl" },
            content: {
              type: "data-variable",
              path: "content.values.brideName",
              defaultValue: "",
            },
          },
        ],
      },
      { type: "srg-comp-gift-1" },
      // Seeded the way a designer's editor saves it: `provider` + `videoId` and
      // **no resolved src**, because GrapesJS writes the embed URL to the canvas
      // DOM only. So this is the legacy/hard case — if `PluginVideoEmbed` does not
      // run at render time, the published page emits an iframe with nothing to
      // load and the guest sees an empty box.
      {
        type: "video",
        provider: "ytnc",
        videoId: "aqz-KE-bpKQ",
        rel: 0,
        modestbranding: 1,
        classes: ["w-full", "aspect-video"],
      },
      /**
       * A self-hosted video, seeded in the **broken** shape a real document was
       * saved in: the mp4 on the `src` prop, and a leftover embed URL on
       * `attributes.src` from when the block still had its default `ytnc`
       * provider.
       *
       * `ComponentImage`'s constructor copies `attributes.src` over the prop on
       * load, so without `normalizeVideoSrc` running before `grapesjs.init` this
       * publishes as a `<video>` pointing at YouTube — a designer's clip replaced
       * by an embed URL that a `<video>` element cannot play. Stored broken on
       * purpose: a repair that only works on freshly authored documents would
       * pass a clean fixture and fail every real one.
       */
      {
        type: "video",
        provider: "so",
        src: "/media/e2e-clip.mp4",
        attributes: {
          src: "https://www.youtube-nocookie.com/embed/?&rel=0&modestbranding=1",
        },
        classes: ["w-full", "aspect-video"],
      },
      /**
       * A background video with **Autoplay ticked and no `muted`** — the shape a
       * real template was found saved in, and the shape no browser will play.
       *
       * `MEDIA_MODE_PRESET.video` would have set `muted`, but it only runs when a
       * designer *switches* the "Plays as" mode and `video` is the default, so
       * accepting the default and ticking Autoplay by hand produces exactly this.
       * Stored unrepaired on purpose: `normalizeVideoSrc` has to fix it at render,
       * or the published page emits an `autoplay` that does nothing.
       */
      {
        type: "video",
        provider: "so",
        src: "/media/e2e-loop.mp4",
        autoplay: true,
        loop: true,
        controls: false,
        classes: ["srg-e2e-autoplay", "w-full", "h-full", "object-cover"],
      },
    ],
  });

/** An invitation styled entirely with classes the Tailwind scanner cannot see. */
const projectWithUnscannedUtilities = () =>
  projectWith([
    {
      tagName: "div",
      attributes: {
        class: `${UNSCANNED_CLASSES.bg} ${UNSCANNED_CLASSES.rotate} ${UNSCANNED_CLASSES.arbitraryVariant} p-6`,
      },
      components: [
        {
          tagName: "h1",
          type: "text",
          attributes: { class: `${UNSCANNED_CLASSES.tracking} text-[13px]` },
          components: [{ type: "textnode", content: "Unscanned Utilities" }],
        },
      ],
    },
    /**
     * The snap deck lives on this fixture rather than its own, because it *is* a
     * Tailwind-parity case: the block ships no runtime JS at all, so every part
     * of it that a guest can perceive is a class that had to survive the compile.
     *
     * Written as the one-line generator form on purpose — that also proves the
     * type is registered in `production`, since without it `panels: 2` would
     * publish as a bare `<div>` with no panels and nothing to assert.
     */
    { type: "srg-comp-snap-1", panels: 2 },
  ]);

/**
 * Animation on its own invitation.
 *
 * Its own page because animated elements move, and a spec that clicks or counts
 * would otherwise depend on this one's timing.
 *
 * The tall spacer is the point of the fixture: it puts the second element well
 * below the fold, so "it arrives when the guest scrolls to it" is a real
 * assertion rather than an accident of viewport height. Durations are short so
 * the specs wait on state rather than on a clock.
 *
 * The *trailing* spacer is not decoration. The runtime's IntersectionObserver
 * uses `rootMargin: "0px 0px -12% 0px"`, so an element only counts as arrived
 * once it is ~12% of the viewport above the bottom edge. Without room below it,
 * the page bottom clamps the scroll: at 1280×720 the last element came to rest
 * at 640–720px with the observer's edge at 633.6px, so it could never intersect
 * and stayed `pending` forever — a fixture too short to express its own
 * assertion, which read as a runtime bug.
 */
const projectWithAnimation = () =>
  projectWith([
    {
      tagName: "div",
      attributes: {
        class: "p-6 text-2xl",
        "data-anim-trigger": "load",
        "data-anim-in": "fade",
        "data-anim-in-opts": "d:150",
      },
      components: [{ type: "textnode", content: "Right Away" }],
    },
    { tagName: "div", attributes: { class: "h-[150vh]" } },
    {
      tagName: "div",
      attributes: {
        class: "p-6 text-2xl",
        "data-anim-trigger": "view",
        "data-anim-in": "rise",
        "data-anim-in-opts": "d:150",
      },
      components: [{ type: "textnode", content: "Scrolled Into View" }],
    },
    { tagName: "div", attributes: { class: "h-[150vh]" } },
    /**
     * A plain container that staggers its children — not a repeat.
     *
     * The runtime has always staggered any container's animated descendants; only
     * the panel restricted it to repeat rows ([ADR 0046]). This is the shape that
     * proves it end to end: three hand-authored siblings, one interval on the
     * parent, no per-child delay anywhere.
     *
     * `load` so the assertion needs no scrolling — the delays are what is under
     * test, not the IntersectionObserver.
     */
    {
      tagName: "div",
      attributes: { id: "e2e-anim-stagger", "data-anim-stagger": "120" },
      components: [
        {
          tagName: "div",
          attributes: {
            id: "e2e-stagger-1",
            class: "p-2",
            "data-anim-trigger": "load",
            "data-anim-in": "fade",
          },
          components: [{ type: "textnode", content: "Domino One" }],
        },
        {
          tagName: "div",
          attributes: {
            id: "e2e-stagger-2",
            class: "p-2",
            "data-anim-trigger": "load",
            "data-anim-in": "fade",
          },
          components: [{ type: "textnode", content: "Domino Two" }],
        },
        {
          tagName: "div",
          attributes: {
            id: "e2e-stagger-3",
            class: "p-2",
            "data-anim-trigger": "load",
            "data-anim-in": "fade",
          },
          components: [{ type: "textnode", content: "Domino Three" }],
        },
      ],
    },
  ]);

/**
 * A loading screen on its own invitation, with one `load`-triggered animation
 * behind it.
 *
 * Its own page because the overlay is `fixed inset-0` and would cover every
 * other spec's assertions for as long as it is up.
 *
 * The animated element is the point of the fixture, not decoration: the loader
 * and the animation runtime meet through the `.srg-dialog[data-open]` cover
 * contract, and that meeting is invisible when it works and catastrophic when it
 * does not — an entrance held `pending` is *invisible*, so a splash that never
 * dismisses takes the content down with it. `min:0` so the spec waits on state
 * rather than on a clock.
 */
/**
 * A minimal but genuinely valid Lottie: one ellipse that pulses.
 *
 * Real, not a stub — `parseLottieUpload` refuses anything that does not carry a
 * canvas, a frame rate, an out point and a layer list, which is the whole point
 * of that gate. `lottie_light` also has to be able to render it, or the spec
 * would be asserting against a player that quietly gave up.
 */
const lottieDocument = () => ({
  v: "5.7.4",
  fr: 30,
  ip: 0,
  op: 60,
  w: 400,
  h: 400,
  nm: "Pulse",
  ddd: 0,
  assets: [],
  layers: [
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: "circle",
      sr: 1,
      ao: 0,
      ip: 0,
      op: 60,
      st: 0,
      bm: 0,
      ks: {
        o: { a: 0, k: 100 },
        r: { a: 0, k: 0 },
        p: { a: 0, k: [200, 200, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: {
          a: 1,
          k: [
            { t: 0, s: [40, 40, 100], i: { x: [0.4], y: [1] }, o: { x: [0.6], y: [0] } },
            { t: 30, s: [110, 110, 100], i: { x: [0.4], y: [1] }, o: { x: [0.6], y: [0] } },
            { t: 60, s: [40, 40, 100] },
          ],
        },
      },
      shapes: [
        {
          ty: "gr",
          nm: "g",
          it: [
            { ty: "el", p: { a: 0, k: [0, 0] }, s: { a: 0, k: [200, 200] }, nm: "e" },
            { ty: "fl", c: { a: 0, k: [0.85, 0.36, 0.45, 1] }, o: { a: 0, k: 100 }, nm: "f" },
            {
              ty: "tr",
              p: { a: 0, k: [0, 0] },
              a: { a: 0, k: [0, 0] },
              s: { a: 0, k: [100, 100] },
              r: { a: 0, k: 0 },
              o: { a: 0, k: 100 },
            },
          ],
        },
      ],
    },
  ],
});

/**
 * Uploads an animation to the platform library, as an admin.
 *
 * Admin because that is the whole access rule for now: `normalizeLottieUpload`
 * refuses an animation from anyone else, and refuses one that is not
 * platform-scope. A fixture seeded any other way would not be testing the path
 * a real curator takes.
 */
const seedLottieAsset = async (admin: APIRequestContext) => {
  const body = JSON.stringify(lottieDocument());
  const created = await json(
    await admin.post("/api/media", {
      multipart: {
        file: {
          name: `e2e-pulse-${stamp()}.json`,
          mimeType: "application/json",
          buffer: Buffer.from(body, "utf8"),
        },
        _payload: JSON.stringify({ alt: "E2E pulse", scope: "platform" }),
      },
    }),
  );
  const doc = created.doc ?? created;
  return { id: doc.id as number, url: doc.url as string };
};

/**
 * An animation with a poster, on its own invitation.
 *
 * The poster is the point of the fixture. A Lottie needs a third-party player
 * fetched over the network, so it is the one block whose artwork genuinely
 * depends on JavaScript — and ADR 0015's rule is that a page whose script never
 * runs must still render complete. A `data:` poster keeps the fixture
 * self-contained: what is being asserted is that a still survives with
 * JavaScript off, not which bytes it holds.
 */
const POSTER_DATA_URI =
  "data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==";

const projectWithLottie = (src: string) =>
  projectWith([
    {
      type: "srg-comp-lottie-1",
      src,
      poster: POSTER_DATA_URI,
      // `load`, so the spec waits on state rather than on a scroll position.
      trigger: "load",
    },
    {
      tagName: "p",
      attributes: { class: "p-6" },
      components: [{ type: "textnode", content: "Below The Animation" }],
    },
  ]);

const projectWithLoader = () =>
  projectWith([
    { type: "srg-comp-loader-1", min: 0, fade: 100 },
    {
      tagName: "div",
      attributes: {
        class: "p-6 text-2xl",
        "data-anim-trigger": "load",
        "data-anim-in": "fade",
        "data-anim-in-opts": "d:150",
      },
      components: [{ type: "textnode", content: "Behind The Splash" }],
    },
  ]);

/** An invitation that is already live, so `/i/[slug]` renders it. */
/**
 * A Box holding one heading, both in normal flow.
 *
 * The starting point designer mode is meant to act on: a container that is *not*
 * yet a positioning frame, and a child that is *not* yet out of flow. The spec
 * asserts what the "Free position" action does to exactly this shape, so neither
 * node may carry a `position` of its own — a `relative` here would mean the test
 * passed because the fixture had already done the interesting half.
 */
/**
 * ⚠️ `constrained` is **opt-in**, and adding its elements unconditionally is a
 * regression waiting to happen: `layers-hotkeys.e2e.spec.ts` asserts the layer tree
 * has exactly four rows and indexes into it by position. Three more elements in the
 * shared project broke all seven of its tests. The constrained shapes are therefore
 * seeded onto the **template** only, which is the one `free-position.e2e.spec.ts`
 * drives; the invitation built from the same builder stays the four-row tree the
 * Layers specs describe.
 */
const projectWithBoxedHeading = ({ constrained = false } = {}) => ({
  ...projectWith([
    {
      tagName: "div",
      attributes: { id: "e2e-frame", class: "p-8" },
      components: [
        {
          tagName: "h1",
          type: "text",
          attributes: { id: "e2e-heading" },
          components: [{ type: "textnode", content: "Move me" }],
        },
        {
          tagName: "h2",
          type: "text",
          attributes: { id: "e2e-px" },
          components: [{ type: "textnode", content: "Authored in px" }],
        },
        ...(constrained
          ? [
              {
                tagName: "h2",
                type: "text",
                attributes: { id: "e2e-docked" },
                components: [{ type: "textnode", content: "Docked right" }],
              },
              {
                tagName: "h2",
                type: "text",
                attributes: { id: "e2e-scaled" },
                components: [{ type: "textnode", content: "Scaled" }],
              },
              {
                tagName: "h2",
                type: "text",
                attributes: { id: "e2e-centred" },
                components: [{ type: "textnode", content: "Centred" }],
              },
            ]
          : []),
      ],
    },
    /**
     * A pure **layout** container ([ADR 0047]) — no `position` style and no
     * `data-srg-freeform` attribute, so it is layout by attribute AND by
     * derivation, and a drag inside it goes through the flow Sorter.
     *
     * `#e2e-flow-b` carries `mt-8` deliberately: it is the margined element the
     * conversion-fidelity tests free and measure, because CSS `left` offsets the
     * margin edge and the old conversion dropped such an element 32px.
     */
    ...(constrained
      ? [
          {
            tagName: "div",
            attributes: { id: "e2e-flow", class: "p-4" },
            components: [
              {
                tagName: "h3",
                type: "text",
                attributes: { id: "e2e-flow-a" },
                components: [{ type: "textnode", content: "First" }],
              },
              {
                tagName: "div",
                attributes: { id: "e2e-flow-b", class: "mt-8" },
                components: [{ type: "textnode", content: "Second" }],
              },
              {
                tagName: "h3",
                type: "text",
                attributes: { id: "e2e-flow-c" },
                components: [{ type: "textnode", content: "Third" }],
              },
            ],
          },
        ]
      : []),
  ]),
  /**
   * `#e2e-px` arrives already positioned **in pixels**, which is what a designer
   * who typed `40px` into the field would have.
   *
   * ⚠️ Written as `selectors: [{ name, type: 2 }]` — a real id selector — and
   * **not** as `selectorsAdd: "#e2e-px"`. `Css.getIdRule` resolves through the
   * SelectorManager, so a `selectorsAdd`-shaped rule has an empty `selectors`
   * collection and is invisible to it. `dragUnitFor` reads exactly that call, so
   * the wrong shape here would make the fixture render in px while the drag saw
   * no unit at all — a test that passes for the wrong reason, or fails for an
   * unrelated one. (It is the same asymmetry `blocks/serialize.ts` relies on
   * deliberately, one direction along.)
   *
   * The frame is given `position: relative` for the same reason the *Free
   * position* action does: an absolute child needs a positioned ancestor, or it
   * resolves against the page.
   */
  styles: [
    {
      selectors: [{ name: "e2e-frame", type: 2 }],
      style: { position: "relative", "min-height": "300px" },
    },
    {
      selectors: [{ name: "e2e-px", type: 2 }],
      style: { position: "absolute", left: "40px", top: "40px" },
    },
    /**
     * The three constrained shapes, one per mode a drag has to *preserve*
     * ([ADR 0042]). Each is exactly what `constraintStyleFor` writes, so
     * `readConstraint` recovers the mode from the fixture itself rather than from
     * anything the test sets up — which is the claim under test.
     *
     * `left: auto` on the docked one is not decoration: without it the element is
     * over-constrained and the browser keeps both edges, so it would read as a
     * stretch and the test would pass for the wrong reason.
     */
    ...(constrained
      ? [
    {
      selectors: [{ name: "e2e-docked", type: 2 }],
      style: {
        position: "absolute",
        right: "40px",
        left: "auto",
        top: "80px",
        width: "120px",
      },
    },
    {
      selectors: [{ name: "e2e-scaled", type: 2 }],
      style: {
        position: "absolute",
        left: "10%",
        right: "60%",
        top: "140px",
        width: "auto",
      },
    },
    {
      selectors: [{ name: "e2e-centred", type: 2 }],
      style: {
        position: "absolute",
        left: "0",
        right: "0",
        "margin-inline": "auto",
        top: "200px",
        width: "80px",
      },
    },
        ]
      : []),
  ],
});

/**
 * A template owned by a designer, which is the only editor designer mode is in.
 *
 * `POST /templates` then the editor's own save endpoint, for the reason
 * `seedInvitation` gives: writing `data` around that endpoint would skip the zod
 * schema every real save goes through.
 */
const seedTemplate = async (
  ctx: APIRequestContext,
  title: string,
  project: unknown,
) => {
  const created = await json(
    await ctx.post("/api/templates", { data: { title, category: "wedding" } }),
  );
  const template = created.doc ?? created;

  // The template save schema requires the full project envelope — `title`,
  // `state` and `fontFamilies` alongside the four keys `projectWith` builds. The
  // invitation endpoint is looser, which is why `seedInvitation` gets away with
  // less.
  await json(
    await ctx.patch(`/api/templates/update-template/${template.id}`, {
      data: {
        data: {
          title,
          state: "draft",
          fontFamilies: [],
          ...(project as Record<string, unknown>),
        },
      },
    }),
  );

  return { id: template.id as number, slug: template.slug as string };
};

const seedInvitation = async (
  ctx: APIRequestContext,
  title: string,
  project: unknown = projectWithRsvp(),
) => {
  const created = await json(
    await ctx.post("/api/invitations", { data: { title } }),
  );
  const invitation = created.doc ?? created;

  if (project) {
    // The editor's own save path, so the fixture exercises the same zod schema
    // real saves go through rather than writing `data` around it.
    await json(
      await ctx.patch(`/api/invitations/update-invitation/${invitation.id}`, {
        data: { data: project },
      }),
    );
  }

  // Publishing is a dedicated endpoint — `data.state` is pinned by a hook and
  // this is its only writer, so a fixture cannot shortcut it. The body is
  // `{ published }`, not a state string: the state name is the API's business.
  await json(
    await ctx.patch(`/api/invitations/publish/${invitation.id}`, {
      data: { published: true },
    }),
  );

  return { id: invitation.id as number, slug: invitation.slug as string };
};

async function globalSetup() {
  const admin = await login(
    process.env.SEED_ADMIN_USERNAME || "admin",
    process.env.SEED_ADMIN_PASSWORD || "changeme",
  );

  // --- The paid fixture: a saved guest list, RSVP and check-in ---------------
  const paid = await seedUser(admin, { maxGuests: 50, guestCheckin: true });
  const paidInvitation = await seedInvitation(paid.ctx, `E2E Wedding ${stamp()}`);

  const bulk = await json(
    await paid.ctx.post("/api/invitations/guests/bulk", {
      data: {
        invitationId: paidInvitation.id,
        guests: [
          { name: "Budi Santoso", phone: "081234567890", group: "Kantor" },
          { name: "Ayu Lestari", phone: "081311112222", group: "Keluarga" },
        ],
      },
    }),
  );

  const checkin = await json(
    await paid.ctx.post(`/api/invitations/${paidInvitation.id}/checkin-code`, {
      data: {},
    }),
  );

  // --- A cover block on its own page, on the same paid team ------------------
  const coverInvitation = await seedInvitation(
    paid.ctx,
    `E2E Cover ${stamp()}`,
    projectWithCover(),
  );

  const coverGuest = await json(
    await paid.ctx.post("/api/invitations/guests/bulk", {
      data: {
        invitationId: coverInvitation.id,
        guests: [{ name: "Budi Santoso", salutation: "Bapak" }],
      },
    }),
  );

  // --- The wishes wall, on its own page ------------------------------------
  const wishesInvitation = await seedInvitation(
    paid.ctx,
    `E2E Wishes ${stamp()}`,
    projectWithWishes(),
  );

  // --- The RSVP block with nobody to address it to --------------------------
  //
  // The default project already *is* the RSVP block, so this differs from the `paid`
  // fixture in exactly one way that matters: it is given **no guests**, so there is
  // no `?to=` code to be had and every reader takes the code-less path.
  //
  // Its own invitation rather than a reuse, for the same reason the wishes fixture
  // is: this spec *posts*, and what it posts lands in `wishes` — sharing with the
  // wishes spec would have each asserting on rows the other created.
  const publicRsvpInvitation = await seedInvitation(
    paid.ctx,
    `E2E Public RSVP ${stamp()}`,
  );

  // --- Countdown, agenda, location and share on one page --------------------
  const sectionsInvitation = await seedInvitation(
    paid.ctx,
    `E2E Sections ${stamp()}`,
    projectWithSections(),
  );

  // --- The gallery, alone, because its lightbox covers the viewport ----------
  const galleryInvitation = await seedInvitation(
    paid.ctx,
    `E2E Gallery ${stamp()}`,
    projectWithGallery(),
  );

  // --- The dresscode palette, whose whole claim is that it needs no script ---
  const dresscodeInvitation = await seedInvitation(
    paid.ctx,
    `E2E Dresscode ${stamp()}`,
    projectWithDresscode(),
  );

  // --- The kado digital section, on its own page ----------------------------
  const giftInvitation = await seedInvitation(
    paid.ctx,
    `E2E Gift ${stamp()}`,
    projectWithGift(),
  );

  // --- Tailwind parity: classes that exist only in the database --------------
  const utilitiesInvitation = await seedInvitation(
    paid.ctx,
    `E2E Utilities ${stamp()}`,
    projectWithUnscannedUtilities(),
  );

  // --- Loading screen: a splash, and an animation gated behind it ------------
  const loaderInvitation = await seedInvitation(
    paid.ctx,
    `E2E Loader ${stamp()}`,
    projectWithLoader(),
  );

  // --- Lottie: a curated animation with the still that covers for it ---------
  const lottieAsset = await seedLottieAsset(admin);
  const lottieInvitation = await seedInvitation(
    paid.ctx,
    `E2E Lottie ${stamp()}`,
    projectWithLottie(lottieAsset.url),
  );

  // --- Animation: one element on load, one below the fold --------------------
  const animationInvitation = await seedInvitation(
    paid.ctx,
    `E2E Animation ${stamp()}`,
    projectWithAnimation(),
  );

  // --- The spec's own worked example, published -----------------------------
  const specExampleInvitation = await seedInvitation(
    paid.ctx,
    `E2E Spec Example ${stamp()}`,
    projectFromSpecExample(),
  );

  // --- Stage 4 of the generator, without a model ----------------------------
  const assembledInvitation = await seedInvitation(
    paid.ctx,
    `E2E Assembled ${stamp()}`,
    projectFromAssembler(),
  );

  // --- The free fixture: no saved list, unlimited quick send -----------------
  const free = await seedUser(admin, { maxGuests: 0, guestCheckin: false });
  const freeInvitation = await seedInvitation(free.ctx, `E2E Free ${stamp()}`);

  // --- The designer fixture: the only one that owns a template ---------------
  // `designer` alongside `user`, because `/templates` and `/blocks` are gated on
  // `DESIGNER_ROLES` and designer mode is registered only in those two editors.
  const designer = await seedUser(admin, {}, ["user", "designer"]);
  const designerTemplate = await seedTemplate(
    designer.ctx,
    `E2E Designer ${stamp()}`,
    projectWithBoxedHeading({ constrained: true }),
  );
  const designerInvitation = await seedInvitation(
    designer.ctx,
    `E2E Designer Invitation ${stamp()}`,
    projectWithBoxedHeading(),
  );

  // --- The start-funnel fixture: a LISTED template with content fields -------
  // The anonymous onboarding form reads from `GET /marketplace/:slug/content-fields`,
  // which only serves listed rows — so this fixture walks the whole real path:
  // a selling designer, a published template with a description and a preview,
  // a submission, an admin approval.
  const funnelDesigner = await seedUser(admin, { canSellTemplates: true }, [
    "user",
    "designer",
  ]);
  const funnelTitle = `E2E Funnel ${stamp()}`;
  const funnelTemplate = await seedTemplate(
    funnelDesigner.ctx,
    funnelTitle,
    projectWithContentFieldsForm(),
  );
  // The listing gate wants a description and a generated preview; the editor's
  // save path accepts both, so the fixture uses it rather than writing around it.
  await json(
    await funnelDesigner.ctx.patch(
      `/api/templates/update-template/${funnelTemplate.id}`,
      {
        data: {
          description: "A wedding invitation for the funnel journey.",
          thumbnailAsset: TINY_PNG,
        },
      },
    ),
  );
  await json(
    await funnelDesigner.ctx.patch(`/api/templates/publish/${funnelTemplate.id}`, {
      data: { published: true },
    }),
  );
  await json(
    await funnelDesigner.ctx.patch(`/api/templates/listing/${funnelTemplate.id}`, {
      data: { status: "pending", model: "free" },
    }),
  );
  await json(
    await admin.patch(`/api/templates/listing/${funnelTemplate.id}`, {
      data: { status: "listed" },
    }),
  );

  const fixtures: E2EFixtures = {
    paid: {
      username: paid.username,
      invitationId: paidInvitation.id,
      slug: paidInvitation.slug,
      guestCodes: (bulk.guests as { code: string }[]).map((g) => g.code),
      checkinCode: checkin.checkinCode,
    },
    free: {
      username: free.username,
      invitationId: freeInvitation.id,
      slug: freeInvitation.slug,
    },
    cover: {
      invitationId: coverInvitation.id,
      slug: coverInvitation.slug,
      guestCode: (coverGuest.guests as { code: string }[])[0]!.code,
    },
    wishes: {
      invitationId: wishesInvitation.id,
      slug: wishesInvitation.slug,
    },
    publicRsvp: {
      invitationId: publicRsvpInvitation.id,
      slug: publicRsvpInvitation.slug,
    },
    gift: {
      invitationId: giftInvitation.id,
      slug: giftInvitation.slug,
    },
    sections: {
      invitationId: sectionsInvitation.id,
      slug: sectionsInvitation.slug,
    },
    gallery: {
      invitationId: galleryInvitation.id,
      slug: galleryInvitation.slug,
    },
    dresscode: {
      invitationId: dresscodeInvitation.id,
      slug: dresscodeInvitation.slug,
      colours: DRESSCODE_COLOURS,
    },
    utilities: {
      invitationId: utilitiesInvitation.id,
      slug: utilitiesInvitation.slug,
    },
    animation: {
      invitationId: animationInvitation.id,
      slug: animationInvitation.slug,
    },
    loader: {
      invitationId: loaderInvitation.id,
      slug: loaderInvitation.slug,
    },
    lottie: {
      invitationId: lottieInvitation.id,
      slug: lottieInvitation.slug,
      assetUrl: lottieAsset.url,
    },
    specExample: {
      invitationId: specExampleInvitation.id,
      slug: specExampleInvitation.slug,
    },
    designerTemplate: {
      username: designer.username,
      templateId: designerTemplate.id,
      slug: designerTemplate.slug,
      invitationSlug: designerInvitation.slug,
    },
    startFunnel: {
      templateId: funnelTemplate.id,
      slug: funnelTemplate.slug,
      title: funnelTitle,
    },
    assembled: {
      invitationId: assembledInvitation.id,
      slug: assembledInvitation.slug,
    },
  };

  await mkdir(AUTH_DIR, { recursive: true });
  // The paid user is the default identity for every spec; the free spec logs in
  // as its own user explicitly, because that is the difference it is testing.
  await paid.ctx.storageState({ path: STATE_FILE });
  await designer.ctx.storageState({ path: DESIGNER_STATE_FILE });
  await writeFile(FIXTURES_FILE, JSON.stringify(fixtures, null, 2));

  await admin.dispose();
  await free.ctx.dispose();
  await paid.ctx.dispose();
}

export default globalSetup;
