# Lottie — illustrated motion, without betting the page on a script

> The part most likely to be re-litigated: **the poster is not decoration.** It is an ordinary
> `<img>` in the markup, and it is the entire rendering of the block when the player is blocked,
> 404s, or is merely slow. If you ever find yourself removing it "because the animation covers it
> anyway", stop — that change publishes an empty box for every guest whose script did not run.

## The problem

[ADR 0015](../decisions/0015-animation-is-attributes-and-one-stylesheet.md) gave the product
motion, from a deliberately closed taxonomy: ten entrances, seven loops, four exits. What that
cannot express is **illustration** — a flying dove, an envelope that opens, a flower that blooms.
No arrangement of CSS keyframes produces one; it needs a designed artwork carrying its own
timeline.

Lottie is what motion designers already export from After Effects, it is vector, and it is a
fraction of the weight of the video alternative — which the product does not host anyway
([ROADMAP](../ROADMAP.md) — "Self-hosted video").

## What was built, and what was not

**Built.** An **Animation** block in the Blocks panel's *Basic* category. An admin uploads a
`.lottie` or `.json` to the platform library; anyone can then drop it into an invitation and set
loop, speed, direction, start trigger and fit. A still poster is captured at upload and ships in
the markup. The player is fetched once per page, lazily, and paused off-screen.

**Not built, deliberately.** Customer and designer upload (one condition in one hook — see below);
tap-to-play and scroll-scrubbed playback; a poster frame scrubber; recolouring a Lottie from the
design's palette. And **no animation authoring**: a full `lottie-web` build and an editor for it
are a separate surface, not the invitation runtime.

## The shape

### Where the configuration lives

Attributes, for the reason animation's and the loader's do — `data` is closed at the top level in
three schemas and the zod save schemas strip unknown keys *silently* — plus one more: the runtime
is **page-level** and only ever sees serialized markup, so there is no model to read props off.

```
data-srg-lottie                 (presence is what triggers the feature)
data-srg-lottie-src             = /api/media/file/dove-a3f2.json
data-srg-lottie-opts            = "lp:0,sp:150,tr:load,ft:cover"
data-srg-lottie-poster          (on the child <img>)
data-srg-lottie-mount           (on the empty child the player fills)
```

Only non-defaults are written, so a block left alone carries no options attribute at all.
`data-srg-lottie-state` is written by the runtime onto raw DOM and never reaches the model.

### The markup, and why every piece of it is there

```html
<div data-srg-lottie data-srg-lottie-src="…" class="srg-lottie w-full">
  <img data-srg-lottie-poster src="…webp" alt="">
  <div data-srg-lottie-mount data-srg-empty-ok></div>
</div>
```

- The poster is a **bare `img` tag, not `type: "image"`**. The core image type substitutes a
  placeholder `data:` URI when it has no `src` — which would publish a grey icon on any block whose
  asset has no poster — and it opens the asset picker on double-click, which here would let a
  designer replace the still with something that is not a frame of the animation. With no `src`
  attribute *at all* a browser renders nothing, which is why the sync removes the attribute rather
  than blanking it.
- The mount carries `data-srg-empty-ok` because it is permanently empty by design, and the
  empty-block affordance would otherwise draw its hairline over it.

### How it reaches a published page

`collectLottieAssets(html, { playerSrc })` scans the rendered markup, exactly like
`collectAnimationAssets` and `compileTailwindFor` and for the same reason: nothing scans the
database. It returns `null` when the page has no animation — and because the runtime is the only
thing that ever requests the player, such a page carries no script, no stylesheet, and no 46 KB
fetch.

`playerSrc` is a **parameter**, not a constant, so `packages/editor` stays free of any
`lottie-web` dependency: it is reachable from the API's server graph. `apps/web` supplies it from
`components/pages/public/lottie-player.ts`.

```
`${animation?.script}${loader?.script}${lottie?.script}` +
`<style>${utilities}${css}${animationCss}${loaderCss}${lottieCss}</style>` + html
```

Lottie's script goes **after** the loader's — the loader disarms its own CSS failsafe as its first
act and nothing should be scheduled ahead of that — and its CSS goes **last**, so the rule that
fades a poster out is not reachable by an entrance preset a designer put on the same block.

### The player

`lottie-web`'s `lottie_light` build, SVG renderer, copied out of `node_modules` into
`public/vendor/` by `apps/web/scripts/vendor-lottie.mjs` on `predev` and `prebuild`.

The *light* build specifically, because it has **no expression evaluator**. A Lottie document can
carry After Effects expressions as strings and the full build runs them; `parseLottieUpload` strips
them at upload, but a player that cannot execute them is a control that does not depend on the
parser being perfect. → [ADR 0019](../decisions/0019-lottie-is-a-curated-asset-and-a-light-player.md)

The vendoring script asserts that `lottie-player.ts` names the path it just wrote, so the constant
and the file cannot drift into a URL nothing serves. If the script never runs at all, the player
404s and every block stays on its poster.

### Upload, and why the parser is a security control

`Media.upload.mimeTypes` now includes `application/json`. That is safe only because
`normalizeLottieUpload` gets there first — it is a `beforeOperation` hook, which runs **ahead of
`generateFileData`** and therefore ahead of Payload's own `checkFileRestrictions`. It:

1. Detects a ZIP by magic bytes, unpacks it with `fflate` (filtered and budgeted, so an over-large
   member is never decompressed — the zip-bomb guard), reads `manifest.json`, takes the first
   animation, and inlines `images/*` as `data:` URIs.
2. Refuses anything that is not shaped like a Lottie: canvas size, frame rate, out point, layer
   list. *"Parses as JSON"* cannot be the bar for a file served from a route that runs no access
   check.
3. Strips expressions.
4. Caps the **normalised** document at 2 MB.
5. Rewrites `req.file` — data, size, name (`.json`) and **mime type**.

Two consequences of the ordering are worth stating plainly.

- The collection never has to declare `application/zip`. Widening it would have opened zip upload
  to every caller as a side effect of supporting one animation format.
- **The mime pin closes a stored-XSS hole.** Payload sets `mimeType` from the *client's*
  `Content-Type` for any non-image (`generateFileData.js:184`) and `file-type` cannot sniff text
  formats, so without the parser a file named `x.json` declared as `text/html` would be stored and
  served as HTML from the app's own origin — where the `payload-token` cookie lives, with no CSP
  behind it. Pinned in `lottie.int.spec.ts`.

### Curated, for now

Only an administrator may upload an animation, and only to the platform library.

**The role is checked explicitly, and that is the fix for a real bug.** Leaning on `Media.scope`'s
field-level `create: isAdminField` looked sufficient: require `scope === 'platform'`, and only an
admin can set it. Field access runs *after* `beforeOperation`, so a member posting
`scope: 'platform'` passed the check, had the field stripped a moment later, and got their
animation stored as an ordinary team asset. The spec now asserts the absence of the row, not merely
the rejection.

Opening this up later is deleting that block.

### Behaviour rules

| # | Rule |
|---|---|
| L1 | Nothing plays while a `.srg-dialog[data-open="true"]` is open — the same cover contract the loading screen and the animation runtime share (animation rule C1). |
| L2 | An off-screen block never plays, whatever its trigger. A `load`-triggered animation twelve sections down is paid for on every frame and seen on none. |
| L3 | At most three play at once. Off-screen instances are paused first; a non-looping one gives its slot back on `complete`. |
| L4 | `prefers-reduced-motion: reduce` returns in the runtime's first statement — the poster is already a complete rendering, and the guest is spared the download. |
| L5 | Every failure — script 404, JSON error, malformed file — leaves the poster and logs nothing. |
| L6 | The canvas does not autoplay; `[data-env]` absent means editor, defaulting to `"editor"`. |

## The traps

- **`Component.find("[data-attr]")` does not work.** GrapesJS does not resolve a bare attribute
  selector against the model tree — it returns an empty array, silently. That cost the poster its
  `src` on every block: the markup was right, the prop was set, and nothing joined them.
  `findByAttribute` walks instead.
- **An `IntersectionObserver` cannot be trusted for the *first* answer.** A tab that is not being
  rendered — where an invitation opened from a WhatsApp link very often lands — can go a long time
  without a callback, and a non-compositing browser never sends one. There is a measured backstop
  (`measure()`), on the same reasoning as the animation runtime's 60 ms timer backstop. Without it
  nothing above the fold ever moved.
- **The poster's `object-fit` and the player's `preserveAspectRatio` must agree**, or the handover
  from still to motion visibly jumps. The runtime knows the option, but the poster is on screen
  long before the runtime is — so the stylesheet selects on the encoded value directly
  (`[data-srg-lottie-opts*="ft:cover"]`), with the token derived from the encoder's own key table.
- **The aspect ratio is a component style, not a rule in the sheet.** Emitting it from
  `lottie-css.ts` would be one shared rule, after the project's own, beating every designer's Style
  Manager sizing at once. A block authored by hand or by a generator never runs the picker and so
  falls back to `1 / 1`.
- **`removeAttributes` destroys `data-variable` resolvers** on the same node unless passed
  `{ skipWatcherUpdates: true }` — the same trap `writeAnimation` and the loader document.
- **A capture must not fail an upload.** The poster is rendered in the curator's browser *after*
  the row exists; a canvas that will not paint costs a still, not the asset.

## Where things are

| Path | What |
|---|---|
| `apps/api/src/collections/Media/lottie.ts` | The parser, the shape gate, the expression strip |
| `apps/api/src/collections/Media/hooks.ts` | `normalizeLottieUpload`, `deriveAnimationKind` |
| `packages/editor/src/lottie/vocabulary.ts` | Attributes, options encoding, bounds |
| `packages/editor/src/lottie/lottie-css.ts` | The block's rules and the poster's crossfade |
| `packages/editor/src/lottie/runtime.ts` | The serialized page runtime |
| `packages/editor/src/lottie/collect.ts` | What a rendered page needs, or `null` |
| `packages/editor/src/plugins/Lottie/` | The component type, its traits, the picker command |
| `apps/web/scripts/vendor-lottie.mjs` | Copies the player into `public/vendor/` |
| `apps/web/components/pages/public/lottie-player.ts` | The URL the runtime is handed |
| `apps/web/components/asset-library/capture-lottie-poster.ts` | The still, rendered in the browser |
| `apps/web/components/asset-library/lottie-preview.tsx` | Play-on-hover in the library grid |
| `apps/web/components/pages/public/render-public-project.tsx` | The injection point |

## Tests

```bash
pnpm --filter @repo/editor test        # src/lottie/lottie.test.ts
pnpm --filter api test                 # tests/int/lottie.int.spec.ts
pnpm --filter web test:e2e -- lottie   # tests/e2e/lottie.e2e.spec.ts
```

The two to keep: `lottie.test.ts` asserts that **every** `opacity: 0` in the stylesheet is gated on
a runtime-written state (the no-JavaScript guard, pinned in CSS rather than only in the runtime),
and that the serialized runtime still parses after stripping. The e2e spec's
`javaScriptEnabled: false` case is the one that proves the outcome rather than the mechanism.

## Not built, deliberately

- **Customer and designer upload.** One condition in `normalizeLottieUpload`. Worth doing once the
  parser has seen real-world files; consider a per-plan cap at the same time.
- **The animation editor**, with the full `lottie-web` build — a separate surface, npm-imported,
  never on the invitation runtime path.
- **Interactivity** — tap to play/pause, scroll-scrubbed playback, segment ranges. Scroll-scrub is
  already deferred for CSS animation in ADR 0015 and needs its own ADR either way.
- **Recolouring from the design's palette.** A real differentiator, and it means rewriting colour
  arrays inside the document; it belongs with the editor.
