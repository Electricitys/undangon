import type { Locator, Page } from "@playwright/test";

/**
 * Locators for the Style panel, in one place.
 *
 * They live here rather than in each spec because of how they came to exist: the
 * panel gained a **Design** arrangement and made it the default, and every spec
 * that reached into it by CSS sector name went red at once — `font-picker` and
 * `dresscode`, neither of which is about the panel at all. One home means the next
 * arrangement change is one edit rather than a hunt.
 *
 * ⚠️ **Three things about the group header, each of which has already cost a red
 * suite.**
 *
 * 1. **The names.** The panel opens in Design mode (`PANEL_MODE_DEFAULT`), whose
 *    groups are Position / Size / Auto layout / In its parent / Text / Fill /
 *    Stroke / Effects / More. The CSS sector names — *Typography*, *Decorations* —
 *    exist only behind the CSS tab. `font-family` and `color` are in **Text**;
 *    `background-color` is in **Fill**.
 * 2. **The name grows once anything is set.** `sectorMark` appends "Set on this
 *    breakpoint" or "Set on another breakpoint" to the trigger, so the accessible
 *    name becomes `Text Set on this breakpoint` the moment a font is picked. An
 *    exact match passes on a clean fixture and fails on the very next test — green
 *    in isolation, red in the run, which is exactly how it presented. Hence the
 *    prefix match.
 * 3. **Never reach for a field by DOM order.** `.first()` inside the panel used to
 *    find a bound `background-color`; under Design mode it finds Position's *Left*
 *    box, because Position is now the first group. Ask for the group, then for the
 *    field inside it.
 */

/** The panel root. Everything here is scoped to it. */
export const stylePanel = (page: Page): Locator =>
  page.locator(".gjs-custom-style-manager");

/**
 * A group's header button, matched on its label **prefix** — see note 2 above.
 *
 * Scoped to accordion triggers, so a field elsewhere in the panel whose label
 * happens to start with the same word cannot collide.
 */
export const styleGroup = (page: Page, name: string): Locator =>
  stylePanel(page)
    .locator('[data-slot="accordion-trigger"]')
    .filter({ hasText: new RegExp(`^${name}`) })
    .first();

/**
 * A group's contents — the region the trigger discloses.
 *
 * Radix labels the content by its trigger, so the region's accessible name is the
 * trigger's and carries the same marker suffix; matched on the prefix for the same
 * reason. Use this to reach a field, rather than indexing into the panel.
 */
export const styleGroupBody = (page: Page, name: string): Locator =>
  page.getByRole("region", { name: new RegExp(`^${name}`) }).first();
