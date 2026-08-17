# 0019 — Lottie is a curated asset, played by a vendored light build

- **Status:** Accepted
- **Date:** 2026-08-17
- **Extends:** [ADR 0015](./0015-animation-is-attributes-and-one-stylesheet.md) and
  [ADR 0018](./0018-the-loading-screen-is-markup-and-the-reveal-is-css.md), whose safety property
  this preserves by the same inversion 0018 used.
- **Source:** deep dive [`../features/lottie.md`](../features/lottie.md)

## Context

ADR 0015 gave the product motion: ten entrance presets, seven ambient loops, four exits, all from
one hand-authored stylesheet. What it deliberately could not give it is **illustrated** motion — a
flying dove, an opening envelope, a blooming flower. That is not reachable by extending the preset
taxonomy, because no set of CSS keyframes produces an illustration; it needs a designed artwork
with its own timeline. Lottie is the format every motion designer already exports from After
Effects, and it is vector, so it is a fraction of the weight of the video alternative.

Three constraints decided the shape.

1. **A published page has no React bundle.** It is one `dangerouslySetInnerHTML` of server-rendered
   markup plus a few inline `<script>` runtimes ([ADR 0005](./0005-shared-headless-renderer.md)).
   There is no chunk for an npm import to land in, so a player has to be a plain URL.
2. **A player cannot be inlined.** The two existing runtimes are serialized with `String(fn)` and
   stripped to ~10 KB. `lottie-web` is 46 KB gzipped; it is a dependency, not a runtime.
3. **The file is untrusted input, served without an access check.** `media`'s static route runs no
   session check by design — published invitations are read logged-out, so the randomized filename
   is the capability. Accepting `application/json` there widens what can be stored behind such a
   URL, and a Lottie document can additionally carry After Effects **expressions**: strings the
   full player evaluates as JavaScript.

## Decision

**A Lottie is a platform-curated `media` row, normalised to plain JSON at upload, rendered by a
self-hosted `lottie_light` build, over a still poster that is ordinary markup.**

Four parts, each load-bearing.

### The poster is the feature's floor

This is the one block whose artwork genuinely depends on JavaScript and on the network. ADR 0015's
rule — nothing may be hidden by something that can fail — cannot be honoured literally, so it is
honoured the way ADR 0018 honours it for the loading screen: by inverting which side the script
sits on.

| | animation (0015) | loading screen (0018) | Lottie |
|---|---|---|---|
| what is visible with no JS | everything | the splash, then the page | the **poster** |
| what the script does | reveals | dismisses sooner | *replaces* the still with motion |

The only rule in the stylesheet that hides the poster is gated on `data-srg-lottie-state="ready"`,
which nothing but the runtime writes and only after the player has drawn a first frame over the
top. A unit test asserts that every `opacity: 0` in the sheet carries that gate; an end-to-end test
with `javaScriptEnabled: false` asserts the outcome.

The poster is captured in the curator's browser after upload, from the stored document, and kept as
a `media-thumbnails` row — the same distinction `templates.thumbnailAsset` draws. It is also the
only picture an animation row has, since a JSON file gets no `sizes` from sharp.

### `lottie_light`, self-hosted, SVG

The light build **has no expression evaluator**. `parseLottieUpload` strips expressions at upload,
but a player that cannot execute them is a control that does not depend on the parser being
perfect. SVG rather than canvas because invitations are full-bleed on high-DPR phones; the WASM
alternative also costs a second binary fetch and would need `wasm-unsafe-eval` under any future CSP.

Vendored into `public/` by a `prebuild`/`predev` script rather than fetched from a CDN: ADR 0018
already names the third-party font CDN as a cost this product pays, and a wedding invitation should
not acquire a second external dependency on its critical path. If the script never runs the player
404s and every block stays on its poster — degraded, never broken.

The full build is not forbidden forever; it belongs to the *separate* animation-editor surface,
where it is an npm import into a panel bundle and never reaches a guest.

### `.lottie` is unpacked in the API, not the browser

A `.lottie` is a ZIP. Unpacking it on the published page would ship an inflate implementation to
every guest and require resolving archive-internal image references at play time. Doing it once, at
upload — extract the animation, inline its images as `data:` URIs, re-serialise — means the runtime
deals with exactly one format and the static route only ever serves `application/json`.

The hook runs in `beforeOperation`, which is **ahead of `generateFileData` and therefore ahead of
Payload's own `checkFileRestrictions`**. Two things follow: `Media.upload.mimeTypes` needs only
`application/json` added and never has to declare `application/zip` (so this does not open zip
upload to every caller as a side effect), and the hook can pin the stored mime type.

Pinning it is not optional. Payload sets `mimeType` from the **client's** `Content-Type` for any
non-image, and `file-type` cannot sniff text formats — so without the parser, a file named `x.json`
declared as `text/html` would be stored and served as HTML from the app's own origin, where the
`payload-token` cookie lives, with no CSP behind it. The collection stores only the re-serialised
output of its own parser.

### Curated, for now

Only an administrator may add an animation, and only to the platform library. That is the smallest
untrusted-input surface for a format the parser has not yet seen real-world files of, and it is one
condition in one hook to remove later.

The role is checked **explicitly**. Leaning on `Media.scope`'s field-level `create: isAdminField`
looked sufficient and was not: field access runs *after* `beforeOperation`, so a member posting
`scope: 'platform'` passed the check, had the field stripped a moment later, and got their
animation stored as an ordinary team asset. Caught by an integration test that now asserts the
absence of the leaked row, not merely the rejection.

## Consequences

- **The block is a content primitive, not a section.** It is placed inside a section the way an
  image is, so it satisfies no `blocks.role` and the generator cannot place one by role.
- **Configuration rides on attributes**, like animation's and the loader's, and for the first of
  their two reasons (`data` is closed at the top level) plus a second: the runtime is page-level and
  only ever sees serialized markup.
- **The aspect ratio is written as a component style** when the asset is picked, so the box is
  reserved with no JavaScript and no poster, and a designer's Style Manager sizing still wins. A
  block authored by hand or by a generator — which never runs the picker — falls back to `1 / 1`.
- **Playback is capped and paused off-screen.** Every playing Lottie is SVG rewritten each frame on
  the main thread; three at once is the ceiling.
- **An `IntersectionObserver` cannot be trusted for the first answer.** A tab that is not being
  rendered — where a WhatsApp link very often lands — may never deliver the initial callback, and
  the pane in a non-compositing browser never delivers one at all. There is a measured backstop, on
  the same reasoning as the animation runtime's timer backstop.
- **Nothing is inlined and nothing is bundled**, so a page with no animation ships byte-identical
  to how it shipped before this existed, and never requests the player.

## Alternatives rejected

**`@lottiefiles/dotlottie-web`** (WASM, canvas). Faster on heavy files and reads `.lottie`
natively, but a second fetch for a ~300 KB binary, a rasterised result on high-DPR phones, and a
CSP liability. The archive support it would have bought is bought more cheaply by unpacking once at
upload.

**The full `lottie-web` build.** It evaluates expressions out of a file somebody uploaded, on our
own origin. Not a trade worth making for the exotic exports it additionally supports.

**A component `script` per instance.** GrapesJS emits those once per type at the *end* of the
document, and every instance would independently need the shared player. One page-level manager
that fetches it once is strictly cheaper on the connection this product is opened over.

**Converting to animated WebP or GIF at upload.** Discards the reason to use the format: vector,
small, crisp at any size.
