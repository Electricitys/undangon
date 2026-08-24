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
 * ⚠️ **Five traps, each of which has already cost a red suite.**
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
 * 4. **Design groups do not open.** They are flat `<section>`s now, not accordions —
 *    every field is on screen from the first paint, so there is nothing to click.
 *    `styleGroup` returns the header for assertions about it; use `styleGroupBody`
 *    to reach a field. In **CSS** mode the sectors are still accordions and still
 *    need opening, which is why `cssSector` is separate rather than a flag.
 * 5. **Never wait on something only one mode renders.** The chosen mode is kept in
 *    `localStorage`, so a run can arrive in either. A setup that waited on a Design
 *    section header before switching to CSS passed alone and failed in the suite,
 *    because in CSS mode that header never appears. Wait on the mode switcher, which
 *    both arrangements have.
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
    .locator("[data-style-header]")
    .filter({ hasText: new RegExp(`^${name}`) })
    .first();

/** A **CSS**-mode sector header, which is still an accordion trigger to click. */
export const cssSector = (page: Page, name: string): Locator =>
  stylePanel(page)
    .locator('[data-slot="accordion-trigger"]')
    .filter({ hasText: new RegExp(`^${name}`) })
    .first();

/**
 * A Design group's contents. Always present — nothing has to be opened first.
 *
 * Keyed on the section's `data-style-group` id rather than on its visible label,
 * because the label is what changes when someone renames a group and the id is
 * explicitly stable for exactly this reason.
 */
export const styleGroupBody = (page: Page, id: string): Locator =>
  stylePanel(page).locator(`[data-style-group="${id}"]`).first();
