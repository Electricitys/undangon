import type { Component } from "grapesjs";

/**
 * The prop GrapesJS reads *first* in `Component.getName()` — ahead of the
 * component's own `name`, its tag and its type. Writing it is what
 * `Layers.setName` does, and it is the only name a designer can author.
 */
export const CUSTOM_NAME_PROP = "custom-name";

/**
 * Long enough for "Bride & groom photo strip", short enough that the row still
 * truncates rather than the panel growing a horizontal scrollbar. Enforced here
 * rather than only as the input's `maxLength`, so a paste cannot smuggle a
 * kilobyte of text into every saved project and every block sold from it.
 */
export const LAYER_NAME_MAX = 64;

/**
 * Rename a layer row — or, given nothing, hand the name back to GrapesJS.
 *
 * Two things make this worth a function rather than a `Layers.setName` call at
 * the click site.
 *
 * **Clearing is an `unset`, not an empty string.** `custom-name` is not among
 * `Component`'s defaults, so `avoidDefaults` cannot strip it: written as `""` it
 * would persist into `invitations.data` and — through `serializeBlock` — into
 * every block sold on the marketplace, one dead key per node the designer ever
 * opened the rename box on. Unsetting leaves the document exactly as it was, and
 * `getName()`'s fallback chain takes over again, which is precisely what an
 * emptied box should mean.
 *
 * **It reports whether anything changed**, so a box that opens and is dismissed
 * unedited writes nothing at all — no model event, no `data` churn, nothing for
 * the next save to pick up.
 *
 * One honest limitation: Cmd+Z does not take a name back. GrapesJS' undo restores
 * a component by `set`-ing its previous attributes and never unsets, so an
 * attribute that did not exist before the change cannot be removed again — and
 * `custom-name` is exactly that. The inverse is the rename box itself: clearing
 * it restores the derived name, which is the same end state undo would reach.
 */
export const renameLayer = (component: Component, value: string): boolean => {
  const trimmed = value.trim().slice(0, LAYER_NAME_MAX);
  const current = (component.get(CUSTOM_NAME_PROP) as string | undefined) ?? "";
  // Typing back the name GrapesJS would have picked anyway is not an override —
  // it is a reset. Which is what makes it safe for the box to open *prefilled*:
  // a designer who opens it, thinks better of it and presses Enter leaves the
  // document untouched instead of freezing "Cover" in as a literal custom name.
  const derived = String(component.getName({ noCustom: true }) ?? "");
  const next = trimmed === derived ? "" : trimmed;
  if (next === current) return false;

  if (!next) component.unset(CUSTOM_NAME_PROP);
  else component.set(CUSTOM_NAME_PROP, next);

  return true;
};
