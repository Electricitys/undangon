/**
 * Rescues the rules that were written into a media query nobody has.
 *
 * ## What went wrong
 *
 * GrapesJS writes every Style Manager edit into `em.getCurrentMedia()`, which is
 * `(<mediaCondition>: <selected device's widthMedia>)`. The default
 * `mediaCondition` is `max-width`, the default device was `mobile-small` with
 * `widthMedia: 599px`, and **no UI ever switched device** — so every rule any
 * designer has ever written was saved as:
 *
 * ```css
 * @media (max-width: 599px) { #component-id { … } }
 * ```
 *
 * It round-trips perfectly through `styles[]`, block serialize/deserialize and
 * `getCss({ keepUnusedStyles: true })`. It just does not apply to anybody
 * holding a screen 600px or wider. The design looks right on the canvas — the
 * canvas iframe *is* 375px — and publishes half-styled.
 *
 * ## Why a rewrite rather than a compatibility shim
 *
 * The devices are now mobile-first (`mediaCondition: 'min-width'`, phone as the
 * unconditional base). `CssGenerator.sortMediaObject` orders ascending only when
 * **every** query in the sheet is `min-width`; one surviving `max-width` rule
 * flips the whole stylesheet to descending order, so the two conventions cannot
 * simply coexist.
 *
 * And the rewrite is what the author meant. `(max-width: 599px)` was never a
 * choice — it was the only device reachable, i.e. the base design. Promoting it
 * to base is a repair, not a reinterpretation: rules that render on no desktop
 * today start rendering everywhere.
 *
 * ## Where this runs, and why in three places
 *
 * - `normalize-project-data.ts` — on editor load, so the next save persists it.
 * - `render-project-data.ts` — on the public render path, so a document that is
 *   already published and never reopened is repaired too. That is what makes a
 *   database migration unnecessary.
 * - `blocks/deserialize.ts` — a marketplace block was authored in the same
 *   editor under the same default, and its `mediaText` participates in
 *   `ruleKey`, so an unrepaired fragment would merge as a *separate* rule
 *   alongside the repaired host one.
 *
 * **Only `(max-width: 599px)` is touched.** The other two configured devices
 * were unreachable without a switcher, so a rule in one of their queries is
 * something else entirely — hand-written, imported, or from a future the author
 * of this comment cannot see — and guessing at it would be the kind of silent
 * rewrite this function exists to undo. Everything else, including
 * `prefers-reduced-motion`, is left exactly as it is.
 *
 * Idempotent by construction: the second run finds nothing to match.
 */

/** The one query the old default device produced. */
export const LEGACY_MOBILE_MEDIA = "(max-width: 599px)";

type StyleLike = { mediaText?: string; [key: string]: unknown };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

/**
 * One rule, repaired. Returns the same object when there is nothing to do, so a
 * caller can cheaply tell whether anything changed.
 *
 * `delete` rather than `mediaText: ""`: an empty string and an absent key mean
 * the same thing to GrapesJS, but only the absent key matches what a rule
 * written at base actually serializes to — and `ruleKey` in
 * `blocks/deserialize.ts` normalises both to `""`, so a repaired fragment rule
 * still collides with an equivalent host rule the way it should.
 */
const normalizeRule = <T extends StyleLike>(rule: T): T => {
  if (rule.mediaText !== LEGACY_MOBILE_MEDIA) return rule;
  const next = { ...rule };
  delete next.mediaText;
  return next;
};

/** A list of style rules, repaired. Returns the same array when unchanged. */
export const normalizeLegacyMediaRules = <T extends StyleLike>(
  rules: readonly T[],
): T[] | readonly T[] => {
  let changed = false;
  const next = rules.map((rule) => {
    if (!isRecord(rule)) return rule;
    const normalized = normalizeRule(rule);
    if (normalized !== rule) changed = true;
    return normalized;
  });
  return changed ? next : rules;
};

/**
 * A whole project, repaired.
 *
 * Shallow-copies only when something changed, because both callers pass data
 * that is memoized upstream (`normalizeProjectData`'s `useMemo`, Next's fetch
 * cache) and a needless new identity would re-run an editor init.
 */
export const normalizeLegacyMedia = <T extends { styles?: unknown }>(
  data: T,
): T => {
  const styles = data?.styles;
  if (!Array.isArray(styles)) return data;

  const next = normalizeLegacyMediaRules(styles as StyleLike[]);
  return next === styles ? data : { ...data, styles: next };
};
