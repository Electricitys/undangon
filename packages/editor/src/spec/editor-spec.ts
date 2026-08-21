/**
 * The contract handed to a model that has to produce a valid `ProjectData`.
 *
 * ## Why this is a module and not a Markdown file
 *
 * It is a prompt, so it has to be importable at runtime — and it has to stay
 * true, which is the part that kills hand-maintained specs. The prose here is
 * hand-written; every **enumeration** is interpolated from the registry the
 * editor actually reads (`CONTENT_FIELD_CONTROLS`, `GUEST_FIELDS`,
 * `RENDERABLE_COMPONENT_TYPES`). Add a content-field control and this spec grows
 * a row on its own; `spec.test.ts` fails if one ever goes missing.
 *
 * That is the half of "generated, never hand-written" worth having. The prose —
 * *why* a rule exists, what breaks when it is ignored — is the part a generator
 * script could not have written and the part a model most needs.
 *
 * Deliberately dependency-free (no React, no `grapesjs`), like its neighbours, so
 * `apps/api` and a server component can both import it.
 */

import { CONTENT_FIELD_CONTROLS } from "../content-fields";
import { GUEST_FIELDS } from "../guest-fields";
import { BUILTIN_COMPONENT_TYPES, RUNTIME_BLOCK_TYPES } from "./component-types";

/**
 * Bumped when the contract changes in a way a previously-valid output would now
 * fail. Stored alongside a generated template so a stale one is identifiable.
 */
export const EDITOR_SPEC_VERSION = 1;

const controlRows = CONTENT_FIELD_CONTROLS.map(
  (c) => `| \`${c.value}\` | \`${c.type}\` | ${c.label} |`,
).join("\n");

const guestRows = GUEST_FIELDS.map(
  (f) => `| \`guest.values.${f.name}\` | \`${f.type}\` | ${f.label} |`,
).join("\n");

const builtinList = BUILTIN_COMPONENT_TYPES.map((t) => `\`${t}\``).join(", ");
const runtimeList = RUNTIME_BLOCK_TYPES.map((t) => `- \`${t}\``).join("\n");

/**
 * The spec, as Markdown.
 *
 * Ships as the cached prefix of a generation request — put it in the system
 * block with `cache_control`, and keep the mood/theme prompt after it.
 */
export const EDITOR_SPEC = `# Undangon editor contract (v${EDITOR_SPEC_VERSION})

You produce **ProjectData**: the JSON an Undangon invitation is stored as. The
editor loads it, and a headless renderer turns it into the published page. Output
that violates this contract does not fail loudly — it usually renders in the
editor and breaks only once a customer publishes. Follow it exactly.

## 1. The envelope — exactly seven keys

\`\`\`json
{
  "title": "string",
  "state": "draft",
  "dataSources": [],
  "pages": [],
  "fontFamilies": [],
  "styles": [],
  "symbols": []
}
\`\`\`

\`dataSources\` and \`pages\` are required. The others are optional but always emit
them as arrays.

**No other top-level key is permitted.** The schema sets
\`additionalProperties: false\`, so one extra key rejects the whole document. In
particular there is **no \`assets\` key** — uploads are a database relationship, not
part of the project. Never add \`assets\`, \`version\`, \`meta\`, \`devices\` or
\`pagesConfig\`.

Always emit \`"state": "draft"\`. Publishing is a separate operation.

## 2. Page shape

One page. Use the serialized form:

\`\`\`json
{
  "id": "home",
  "name": "Home",
  "frames": [{ "id": "frame", "component": { "type": "wrapper", "components": [] } }]
}
\`\`\`

Every section you author is an entry in that \`wrapper\`'s \`components\` array.

## 3. Component vocabulary — a closed list

Built-in: ${builtinList}. A node with **no \`type\`** is also valid and is the normal
case for a plain element — \`{ "tagName": "div" }\`.

Undangon's runtime blocks, each a **one-line reference**:

${runtimeList}

\`\`\`json
{ "type": "srg-comp-gift-1" }
\`\`\`

That single object yields the entire digital-gift section — heading, bank and
e-wallet cards, QRIS slot — already styled and locked. **Never author the insides
of a runtime block.** Place it and move on. The same is true of the cover, RSVP
and wishes blocks.

Any other \`type\` string **silently degrades to a bare div** on the published page:
styling, traits and behaviour all disappear, with no error anywhere. Emit only
what is listed above.

## 4. Three rules that break the published page

### 4.1 \`components\` is never an HTML string

GrapesJS parses a string with \`DOMParser\`, which does not exist on the server. The
canvas has a DOM and renders it fine; the published page returns a 500.

\`\`\`json
// WRONG — 500s the published page
{ "tagName": "section", "components": "<h1>Ayu & Bima</h1>" }

// RIGHT
{
  "tagName": "section",
  "components": [
    {
      "tagName": "h1",
      "type": "text",
      "components": [{ "type": "textnode", "content": "Ayu & Bima" }]
    }
  ]
}
\`\`\`

This applies at **every depth**, and to a page's \`component\` as well as a node's
\`components\`.

### 4.2 A bound node has no children and is not editable

Binding replaces a node's content with a resolver. If the node still has children,
they win and the binding never shows.

\`\`\`json
// WRONG — the textnode shadows the binding
{
  "tagName": "p", "type": "text",
  "content": { "type": "data-variable", "path": "content.values.brideName" },
  "components": [{ "type": "textnode", "content": "Ayu" }]
}

// RIGHT
{
  "tagName": "p", "type": "text", "editable": false,
  "content": { "type": "data-variable", "path": "content.values.brideName", "defaultValue": "" }
}
\`\`\`

For an image, bind \`src\` the same way and omit any \`src\` attribute.

### 4.3 A bound date needs a format, or it publishes an ISO string

A \`date\`/\`datetime\` field stores \`"2026-11-14"\` or \`"2026-11-14T09:00"\`, and a
binding renders that **verbatim** unless you say otherwise. Add \`srgFormat\` to the
resolver:

\`\`\`json
{
  "tagName": "p", "type": "text", "editable": false,
  "content": {
    "type": "data-variable",
    "path": "content.values.eventDate",
    "defaultValue": "",
    "srgFormat": { "kind": "date", "pattern": "dddd, D MMMM YYYY", "locale": "id" }
  }
}
\`\`\`

Patterns are dayjs-style: \`YYYY MMMM MMM MM M DD D dddd ddd HH mm ss A a\`, with
\`[literal]\` for words that contain token letters (\`[pukul] HH.mm\`). \`locale\`
defaults to \`id\`.

**The format belongs on each binding, not on the field** — that is how one date
renders as \`DD\` in a cover and \`dddd, D MMMM YYYY\` in a details line.

⚠️ **Only on text.** Never put \`srgFormat\` on a bound **attribute**: those are
parsed as machine values by block scripts, and formatting one breaks the block.

### 4.4 A field \`name\` is an identifier, and permanent

Must match \`/^[A-Za-z_][A-Za-z0-9_]*$/\`. No dots, no dashes, no spaces — resolution
goes through a path lookup, so \`bride.name\` silently resolves to nothing. \`id\` and
\`__p\` are reserved. A name cannot be changed later without orphaning every binding
that uses it.

## 5. The two data sources

### \`content\` — what the customer fills in

Declare the fields, then bind to them. Definitions live on the source's \`schema\`;
placeholder values live on the \`values\` record.

\`\`\`json
{
  "id": "content",
  "records": [{ "id": "values", "brideName": "Ayu", "groomName": "Bima" }],
  "schema": {
    "brideName": { "type": "string", "control": "text", "label": "Bride's name", "default": "Ayu" },
    "groomName": { "type": "string", "control": "text", "label": "Groom's name", "default": "Bima" }
  }
}
\`\`\`

Bind with \`content.values.<fieldName>\`.

\`control\` is how it is edited; \`type\` is how it is stored. **The pairing is fixed** —
these are the only valid combinations:

| \`control\` | \`type\` | Edited as |
|---|---|---|
${controlRows}

\`control: "select"\` additionally requires \`options: string[]\`. Optional on any
field: \`group\` (a form section heading), \`placeholder\`, \`helpText\`, \`required\`,
\`order\`. A \`date\`/\`datetime\` field should be bound with an \`srgFormat\` — see
§4.3.

Declare a field for anything a couple would change: names, dates, venue, times,
photos. That form is how a non-technical customer edits their invitation, so a
template with no content fields is a template nobody can use.

### \`guest\` — who is reading it

Platform-owned and **read-only**. Do not declare it in \`dataSources\`; it is injected
at render time. Bind to it exactly like a content field:

| Path | Type | Meaning |
|---|---|---|
${guestRows}

\`guest.values.greeting\` is the one to reach for — it is salutation plus name, and
it is what makes "Kepada Bapak Budi Santoso" work. When the page is opened without
a personal link every guest value is an empty string, so the line degrades to
"Kepada " rather than showing a raw token. Never write a literal \`{{name}}\`.

## 6. Styling — Tailwind classes, driven by tokens

Style with Tailwind utility classes in \`attributes.class\`. They are compiled
server-side from the classes you emit, so arbitrary values work:
\`text-[13px]\`, \`tracking-[0.3em]\`, \`bg-[#a3b18a]\`.

**Define the palette once as CSS variables** and reference them everywhere. Emit a
single entry in \`styles\`:

\`\`\`json
{
  "selectorsAdd": ":root",
  "style": {
    "--bg": "#F5F1E8", "--surface": "#FFFDF8", "--ink": "#3F3A34",
    "--muted": "#8A8078", "--accent": "#7C8B6F", "--on-accent": "#FFFFFF"
  }
}
\`\`\`

Then: \`class="bg-[var(--surface)] text-[var(--ink)]"\`.

This is not a style preference. It is what makes the result **editable**: recolouring
the invitation becomes one rule instead of forty class strings, and every section
stays visually coherent. Do not hard-code hex values on individual nodes.

Design **mobile-first**. The default canvas is 375×667; the breakpoints are
\`md\` (768px) and one tablet step above it. Unprefixed classes are the phone layout;
add \`md:\` only where a wider screen genuinely needs it. An invitation is opened on a
phone.

## 7. Fonts

Every family you use goes in \`fontFamilies\`, and **\`id\` is required alongside
\`family\`**. \`id\` is the Fontsource slug — the family name lowercased with hyphens —
and it is what the \`@font-face\` URL is built from.

\`\`\`json
// WRONG — rejected as invalid font data; no @font-face is emitted and the
// family silently falls back to a system font on the published page
{ "family": "Cormorant Garamond" }

// RIGHT
{
  "id": "cormorant-garamond",
  "family": "Cormorant Garamond",
  "category": "serif",
  "subsets": ["latin"],
  "weights": [400, 600],
  "styles": ["normal"]
}
\`\`\`

Only \`id\` and \`family\` are required; \`subsets\`, \`weights\` and \`styles\` default to
\`["latin"]\`, \`["400"]\` and \`["normal"]\`. Declare the weights you actually use —
an undeclared weight is synthesised by the browser and looks wrong.

Apply a family with a \`font-family\` declaration in a \`styles\` rule, or a Tailwind
arbitrary value: \`font-['Cormorant_Garamond',serif]\`.

Use **at most two** — one display face for headings, one readable face for body.
Only families that exist on Fontsource will load.

## 8. A complete, valid example

\`\`\`json
{
  "title": "Ayu & Bima",
  "state": "draft",
  "fontFamilies": [
    {
      "id": "cormorant-garamond",
      "family": "Cormorant Garamond",
      "category": "serif",
      "subsets": ["latin"],
      "weights": [400, 600],
      "styles": ["normal"]
    }
  ],
  "symbols": [],
  "styles": [
    {
      "selectorsAdd": ":root",
      "style": {
        "--bg": "#F5F1E8", "--surface": "#FFFDF8", "--ink": "#3F3A34",
        "--muted": "#8A8078", "--accent": "#7C8B6F", "--on-accent": "#FFFFFF"
      }
    }
  ],
  "dataSources": [
    {
      "id": "content",
      "records": [{ "id": "values", "brideName": "Ayu", "groomName": "Bima", "akadDate": "2026-11-14" }],
      "schema": {
        "brideName": { "type": "string", "control": "text", "label": "Bride's name", "default": "Ayu" },
        "groomName": { "type": "string", "control": "text", "label": "Groom's name", "default": "Bima" },
        "akadDate": { "type": "date", "control": "date", "label": "Akad date", "default": "2026-11-14" }
      }
    }
  ],
  "pages": [
    {
      "id": "home",
      "name": "Home",
      "frames": [
        {
          "id": "frame",
          "component": {
            "type": "wrapper",
            "components": [
              {
                "tagName": "section",
                "attributes": { "class": "bg-[var(--bg)] text-[var(--ink)] px-6 py-16 text-center" },
                "components": [
                  {
                    "tagName": "p",
                    "type": "text",
                    "attributes": { "class": "text-[var(--muted)] tracking-[0.3em] text-[11px] uppercase" },
                    "components": [{ "type": "textnode", "content": "The Wedding Of" }]
                  },
                  {
                    "tagName": "h1",
                    "type": "text",
                    "editable": false,
                    "attributes": { "class": "text-4xl md:text-5xl mt-4" },
                    "content": { "type": "data-variable", "path": "content.values.brideName", "defaultValue": "" }
                  },
                  {
                    "tagName": "p",
                    "type": "text",
                    "attributes": { "class": "text-[var(--muted)] mt-8 text-sm" },
                    "components": [{ "type": "textnode", "content": "Kepada Yth." }]
                  },
                  {
                    "tagName": "p",
                    "type": "text",
                    "editable": false,
                    "attributes": { "class": "text-[var(--ink)] text-base" },
                    "content": { "type": "data-variable", "path": "guest.values.greeting", "defaultValue": "" }
                  }
                ]
              },
              { "type": "srg-comp-rsvp-1" },
              { "type": "srg-comp-gift-1" }
            ]
          }
        }
      ]
    }
  ]
}
\`\`\`

## 9. Before you answer

- Exactly seven top-level keys, no \`assets\`.
- Every \`components\` is an array, never a string, at every depth.
- Every \`type\` is from the list in §3.
- Every bound node has \`editable: false\` and no children.
- Every field \`name\` is a plain identifier, and its \`control\`/\`type\` pair is in the table.
- Colours come from \`var(--…)\`, not hard-coded hex on nodes.
- Content fields exist for everything a couple would want to change.
`;
