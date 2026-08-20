# 0026 — The canvas element is the published element, and a source lives in one place

- **Status:** Accepted
- **Date:** 2026-08-20
- **Supersedes:** nothing. Constrains every component **view**, the way
  [ADR 0022](./0022-an-editor-affordance-loses-the-cascade.md) constrains every sheet on
  `canvasCss` and [ADR 0007](./0007-block-fragments-no-html-strings.md) constrains every block
  fragment. All three are the same seam: the canvas and the published page have to agree.

## Context

A designer reported two things about the video block, and they turned out to have one cause each,
both of them in the gap between what the editor draws and what a guest receives.

**The shape was different.** GrapesJS's `ComponentVideoView` pins its `tagName` to `'div'` and
appends the real media element *inside* it, while the **model**'s `tagName` — the only thing
`toHTML` and therefore a published page ever reads — is `iframe` or `video`. One component, two
shapes:

```html
canvas    <div class="w-full aspect-video"><iframe class="gjs-no-pointer" style="width:100%;height:100%"></iframe></div>
published <iframe class="w-full aspect-video" src="…"></iframe>
```

So the designer's classes sat on a wrapper in the editor and on the media element once published.
Any Tailwind selector written against what the editor showed — a child, a sibling, `[&>video]` —
matched in one surface and not the other. The same gap silently swallowed the `poster` trait, which
writes `attributes.poster` and so landed on the wrapper, never reaching the `<video>` at all.

**The provider was different.** `plugins/VideoEmbed/grapesjs-plugin.ts` wrote each resolved embed
URL into `attributes.src`, which reads as a harmless duplicate of the model's `src` prop. It is not,
because GrapesJS resolves the two in *opposite directions*:

- `ComponentImage.getAttrToHTML` — `ComponentVideo` extends `ComponentImage` — emits `attr.src` from
  the **prop**, so within an editing session the prop wins and everything looks right;
- `ComponentImage`'s **constructor** copies `attributes.src` **over** the prop on load, so on the way
  *in* the attribute wins.

The Video block seeds `provider: "ytnc"`, so merely dropping it baked a YouTube URL into the
attribute before the designer touched anything. Switching to self-hosted and picking an mp4 wrote the
prop and left that seed behind:

```
saved          {"attributes":{"src":"…youtube-nocookie.com/embed/?…"},"src":"/media/clip.mp4"}
that session   <video src="/media/clip.mp4">          ← what the designer saw
after a reload  <video src="…youtube-nocookie.com/…">  ← what guests got
```

A `<video>` element cannot play a YouTube embed URL, so the clip was simply gone. This is the trap
`components/Editor/helper/normalize-project-data.ts` already documents as *"the poisoned mirror"* for
bound images; video was never covered by it.

## Decision

**Two invariants, one per bug.**

### 1. A component's canvas element is the element it publishes

The view answers `tagName` from the model rather than inventing a host, and writes `src` and the
playback attributes onto `this.el`. There is no wrapper on either side, so a selector written in the
editor is the selector that ships.

**The canvas is what changed, not the published page.** Teaching `toHTML` to emit the wrapper would
have matched the two just as well and was rejected for a concrete reason: the cover block's
background music is a `provider: "so"` video carrying `class="media-player"`, and its runtime does
`dialog.querySelector(".media-player").play()`. A wrapper would hand it a `<div>`, whose `.play` is
`undefined` — silently, on every published invitation with music. It would also have changed the
markup of every invitation already published, for no gain.

### 2. A source lives on the model prop, never on an attribute

`resolveEmbedSrc` writes `component.set("src", …)` for the three embed providers and *clears*
`attributes.src` for all four, so there is exactly one place to read and nothing to go stale.
`render/normalize-video-src.ts` repairs documents already saved the other way, and it must run
**before `grapesjs.init`** — the constructor copy happens while the `Component` is being built, so
once one exists the designer's file is already gone. It runs on the editor's load path and on the
public render path, which is what makes a database migration unnecessary.

## Consequences

- **An embedded video is no longer selectable by clicking it on the canvas.** The wrapper was doing a
  second job nobody wrote down: catching pointer events, because a cross-origin iframe swallows every
  click over its area and core gives its inner element `gjs-no-pointer` for exactly that reason. With
  no wrapper the iframe opts out of hit testing instead (`plugins/VideoEmbed/video-canvas-css.ts`,
  layered per ADR 0022 so a designer can override it), and it is selected from the Layer Manager.
  Once selected, the badge, toolbar and resizer live in `.gjs-cv-tools` outside the frame, so moving
  and resizing are unaffected. A self-hosted `<video>` is a normal element in the frame's own
  document and stays clickable — which is the case this ADR is mostly about. Recorded in
  [`RISKS.md`](../RISKS.md).
- **A provider switch now rebuilds the element**, because `so ↔ any embed` crosses `video ↔ iframe`
  and Backbone reads `tagName` only once. `yt ↔ ytnc ↔ vi` are all `iframe` and deliberately do not
  rebuild. The rebuild has to go through `renderAttributes` and not `updateAttributes`: the latter
  strips *every* attribute including `class`, and the runtime classes — `gjs-selected` above all —
  come back only from `updateClasses` → `updateStatus`. Calling the inner one deselected the
  component the designer was editing, which is a mistake this codebase made once and caught in
  `video-canvas.e2e.spec.ts`.
- **The `poster` trait works on the canvas for the first time.** It is attribute-backed, so it now
  reaches the real `<video>`. The view must therefore *not* assign `poster` from the model prop the
  way core does — the prop is always empty, and writing it would wipe the attribute.
- **Vimeo's `color` re-resolves.** It feeds `getVimeoSrc` but had no `component:update:color`
  listener, so the canvas repainted while the saved URL kept the old value. Fixed here because it is
  the same bug at a smaller scale.
- **The canvas shape is now covered by tests that can see it.** The headless suite never constructs a
  view, so `video-canvas.e2e.spec.ts` asserts the canvas DOM inside `iframe.gjs-frame` directly. It
  is the only place this invariant is observable, and it is where the deselection bug above was
  found.
- **`sources: []` remains dead.** Core declares it and references it nowhere, so self-hosted video is
  single-`src`; there are no `<source>` children to support.
- **`autoplay` and `muted` are coupled, for the same reason as everything above.** A follow-up found
  a template with Autoplay ticked that never played: the published tag was `<video … loop autoplay>`
  with no `muted`, and no browser autoplays audible media. `MEDIA_MODE_PRESET.video` says
  `muted: true` and the trait even labels that mode *"Video (muted loop)"* — but the preset runs only
  when a designer **switches** the mode, and `video` is the *default* mode, so anyone who accepted the
  default and ticked Autoplay by hand never passed through it. The panel and the model disagreed, and
  the browser sided with the model. `__srgMuteForAutoplay` sets `muted` on the **model** rather than
  deriving it in `getAttrToHTML`, precisely so the panel, the canvas and the published page keep giving
  one answer; deriving it at serialization would have re-created this ADR's own bug one layer up. The
  coupling holds for every provider, only spelled differently — an embed reads the same prop to decide
  whether to write `&mute=1` into its URL. Verified empirically in a fresh browser context: `autoplay`
  alone is refused with `readyState: 4`, `autoplay muted` plays.
- **A self-hosted video also publishes `playsinline`, and no longer publishes `allowfullscreen`.**
  Without `playsinline` iOS Safari refuses *inline* playback and takes over the screen, so a muted
  background loop does not run on an iPhone — and invitations are read on phones. It is not a trait:
  no invitation wants the fullscreen takeover, and a designer has no way to know the attribute exists.
  `allowfullscreen` is the reverse — core seeds it on every `ComponentVideo` for an embed frame and it
  means nothing on a `<video>`, where it had been shipping unnoticed. (The `playsinline` behaviour is
  Apple's documented requirement; it is **not** covered by our suite, because Chromium device
  emulation is not WebKit and WebKit is not installed here.)
