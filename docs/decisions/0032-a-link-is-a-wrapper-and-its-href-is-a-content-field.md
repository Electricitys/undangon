# 0032 — A link is a wrapper, and its `href` is a content field

- **Status:** Accepted
- **Date:** 2026-08-21
- **Supersedes:** nothing. Extends the bindable-trait vocabulary that `ContentBinding` owns, and adds
  the first **security** boundary on the render path (`environments: ["editor","preview","production"]`
  for a reason other than reconciling props).

## Context

The editor shipped an `srg-link-1` block from the start — core GrapesJS `type: "link"`, dropped into
the Basic category. Two things were missing, and each made the other worse.

**Nothing else could be a link.** A designer who wanted a tappable button, image or card had exactly
one option: the link block, which is an `<a>` with a text child. Everything else — the button block,
the gallery, a styled box that reads *Konfirmasi kehadiran* — was inert. The alternative would have
been a `href` trait on every block type that might want one, which is a trait on everything.

**The `href` was a literal.** `content` and `src` were bindable; `href` was not. So the one thing on
an invitation most likely to differ per customer — the venue's Maps URL, the couple's gift link,
the RSVP form — could only be changed by opening the editor. That is one of the two arguments that
removed the `map` primitive, recorded above its grave in `plugins/Blocks/grapesjs-plugin.tsx`: a
value a *customer* owns does not belong in the component tree.

## Decision

**Make the anchor a wrapper, make `href` the fourth bindable trait, and sanitise on the render
path.**

### 1. One command, two behaviours, chosen by what it is

`core:wrap-in-link` **wraps** a plain element and **converts** an interactive one.

The split is not a nicety. `<a>` may not contain interactive content — the spec forbids it, and a
nested control has no defined click target, takes two tab stops, and is announced wrong by a screen
reader. Browsers parse `<a><button>` silently, which is exactly why it ships. So a `button`, `input`,
`select`, `label`, `details`, `iframe`, `audio` or `video` is rebuilt *as* an `<a>`; everything else
gets one around it.

The refusals mirror `canWrapInBox` for the reason `plugins/Box` gives — a button that yields an
invalid tree is worse than no button — plus one of its own: **something already inside a link is
refused**, because nesting anchors is the invalid case the command exists to avoid.

### 2. `href` binds through `attributes`, not through a prop

The other three bindable traits go through props: `content` is a prop, and `src` is a prop that
`ComponentImage` mirrors into an attribute. `href` has no prop to mirror — `ComponentLink`'s traits
are all attribute traits — so the resolver is written straight into `attributes`.

That turns out to be the *simplest* of the four appliers rather than a special case, because GrapesJS
resolves attribute resolvers natively: `getValueOrResolver('attributes', …)` is what `getAttributes`,
`getAttrToHTML` and `toJSON` all read. There is no applier cleverness at all — one `addAttributes`
call, and one read from the right bag.

### 3. The sanitiser lives in `getAttrToHTML`, on the production path

An `href` is the one bindable value that is also an **instruction to the browser**. `javascript:`,
`data:text/html`, `vbscript:` and a scheme split by control characters all execute; a
protocol-relative `//evil.example` silently leaves the site.

So `safeHref` runs in `getAttrToHTML` — the last point before markup reaches a guest — and the plugin
declares `production`. Not at the trait input, because the value can also arrive from a **bound
content field a customer filled in**, from an imported project, or from the AI generator, none of
which pass through that input. Editor-only sanitisation would clean the canvas and publish the raw
value, which is the worst possible split.

A refused value **drops the attribute entirely** rather than being cleaned. The anchor renders as
inert text: visible, and fixable. A half-cleaned `href` that still executes is not.

`target="_blank"` gets `rel="noopener noreferrer"` unconditionally. Modern browsers imply `noopener`,
but "modern" is not a guarantee to make on somebody else's phone, and `noreferrer` additionally stops
the invitation's URL leaking to whatever was linked.

## Consequences

- **Any component can be a link**, and only the anchor knows about links. No block type grows a
  `href` trait.
- **A customer can change where a link points** from the content fields, without the editor.
- **An unresolvable binding publishes an inert anchor**, never a raw `[object Object]` — `safeHref`
  refuses a non-string, so an unresolved resolver object drops the attribute.
- **The conversion had to learn two GrapesJS facts the hard way**, both recorded in `docs/RISKS.md`:
  `Component.toJSON()` is a **shallow** clone, so `json.components` is the *live* collection and
  `remove()` empties it ({#tojson-is-shallow}); and `remove()` **destroys the component's `#id` CSS
  rules**, so preserving the id preserves nothing on its own ({#remove-destroys-id-rules}). Both
  produced components that looked right in the tree and wrong on screen.
- **`safeHref` is an allowlist, so it will refuse something legitimate eventually.** `https`, `http`,
  `mailto`, `tel`, a fragment, a root-relative path and a scheme-less relative path are allowed;
  anything else with a `:` is not. `whatsapp:`, `intent:` and `geo:` are the plausible next asks, and
  each is a one-line addition with a deliberate decision attached.
- **The block-level `href` and the bound `href` are the same attribute**, so a designer who types a
  literal and a customer who binds a field are competing for one slot. Last write wins, and the
  trait input shows which.

## Alternatives rejected

**A `href` trait on every linkable block type.** It is the obvious shape and it does not scale: every
new block would have to remember, the trait would need duplicating into each type's defaults, and
nothing would stop two of them disagreeing about sanitisation. The wrapper puts the behaviour in one
component.

**Sanitise at the trait input.** Cheaper, and wrong for the reason above — the input is one of four
ways a value arrives.

**Rewrite an unsafe `href` to `#`.** Considered, and rejected because it is indistinguishable from a
link that was authored badly. Dropping the attribute makes the anchor visibly inert, which is a
prompt to fix it.

**Convert by `set('tagName', 'a')` instead of rebuilding.** Does not work: a component's *type* is
fixed at construction, so the model would stay `ComponentDefault` with an `a` tag — no `href` trait,
no sanitiser, no bind button. The rebuild is what makes it a real link.
