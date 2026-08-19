import type { Component, Editor } from "grapesjs";
import { normalizeLegacyMediaRules } from "../render/normalize-legacy-media";
import type { FontFamily, StyleRule } from "./types";
import { fontKey } from "./types";
import { assertValidFragment } from "./validate";

/**
 * Dropping a saved block back into a project.
 *
 * The inverse of `serialize`, and much the smaller half: the fragment arrives
 * already namespaced, so there is nothing to rewrite. What is left is three
 * merges, each of which has to be idempotent because a customer will insert the
 * same block twice and expect two sections, not two stylesheets.
 */

/** Rules are identified by the selector they carry, plus their media context. */
const ruleKey = (rule: StyleRule): string =>
  [
    rule.selectorsAdd ?? "",
    (rule.selectors ?? []).map((s) => (typeof s === "string" ? s : (s as { name?: string })?.name)).join("|"),
    rule.mediaText ?? "",
    rule.atRuleType ?? "",
  ].join("::");

export type InsertOptions = {
  /** Where to put it. Defaults to the end of the current page's wrapper. */
  target?: Component;
  /** Index within the target. Defaults to appending. */
  at?: number;
};

/**
 * Merges a fragment's stylesheet into the project.
 *
 * **The host always wins on an exact collision.** If a rule with the same
 * selector and media context already exists, the incoming one is dropped rather
 * than overwriting: the existing rule is either this same block inserted earlier
 * (in which case they are identical and the write is pointless) or something the
 * designer has since edited (in which case overwriting would silently undo their
 * work the next time they dragged the block in).
 */
const mergeStyles = (editor: Editor, styles: StyleRule[]): void => {
  // A block saved before the breakpoints went mobile-first carries its rules in
  // `(max-width: 599px)`. `mediaText` is part of `ruleKey`, so an unrepaired
  // fragment would not collide with the repaired host rule — it would merge
  // alongside it as a second, dead copy. See `render/normalize-legacy-media.ts`.
  styles = normalizeLegacyMediaRules(styles) as StyleRule[];

  const existing = new Set(
    editor.Css.getRules().map((rule) =>
      ruleKey({
        selectorsAdd: rule.selectorsToString(),
        selectors: [],
        mediaText: (rule.toJSON() as StyleRule).mediaText,
        atRuleType: (rule.toJSON() as StyleRule).atRuleType,
      }),
    ),
  );

  const incoming = styles.filter((rule) => {
    const key = ruleKey(rule);
    if (existing.has(key)) return false;
    existing.add(key);
    return true;
  });

  if (incoming.length) editor.Css.addRules(incoming as never);
};

/**
 * Registers the block's fonts with whatever owns fonts in this editor.
 *
 * Fonts are **not** ours to write. `projectData.fontFamilies` is produced on
 * `project:get` by the font-picker plugin from its own in-memory map, so
 * assigning to the object `getProjectData()` returns changes nothing — the next
 * serialization overwrites it. The plugin's actual entry point is the
 * `font:selected` event, which registers the family, injects its `@font-face`
 * rules into the canvas and adds it to the Style Manager dropdown.
 *
 * Firing that event keeps `packages/editor` ignorant of the plugin (which lives
 * in `apps/web`): if no font plugin is mounted, the event goes nowhere and the
 * block falls back to whatever the host page already loads — degraded, but not
 * broken.
 */
const mergeFonts = (editor: Editor, fonts: FontFamily[]): void => {
  if (!fonts.length) return;

  const project = editor.getProjectData() as { fontFamilies?: FontFamily[] };
  const known = new Set((project.fontFamilies ?? []).map(fontKey).filter(Boolean));

  for (const font of fonts) {
    if (known.has(fontKey(font))) continue;
    editor.trigger("font:selected", font);
  }
};

/**
 * Everything a fragment needs in the project *except* its components.
 *
 * Split out for the drag path: a drop is performed by GrapesJS's own machinery,
 * which appends the components itself, so the stylesheet has to be in place
 * before the gesture starts or the block lands unstyled and then flickers. Safe
 * to call repeatedly — both merges are idempotent.
 */
export const prepareFragment = (editor: Editor, fragment: unknown): void => {
  assertValidFragment(fragment);
  mergeStyles(editor, fragment.styles ?? []);
  mergeFonts(editor, fragment.fontFamilies ?? []);
};

/**
 * Inserts a fragment and returns the components it created.
 *
 * Order matters: styles go in **before** the components, so the elements are
 * never painted unstyled for a frame. GrapesJS regenerates ids for every
 * incoming component — which is exactly why `serialize` moved the styling onto
 * classes and dropped the ids on the way out.
 */
export const insertBlockFragment = (
  editor: Editor,
  fragment: unknown,
  options: InsertOptions = {},
): Component[] => {
  assertValidFragment(fragment);

  mergeStyles(editor, fragment.styles ?? []);
  mergeFonts(editor, fragment.fontFamilies ?? []);

  const target = options.target ?? editor.Pages.getSelected()?.getMainComponent();
  if (!target) {
    throw new Error("Nowhere to insert a block: the editor has no selected page.");
  }

  const added = target.append(fragment.components as never, {
    ...(options.at !== undefined ? { at: options.at } : {}),
  });

  return Array.isArray(added) ? added : [added];
};
