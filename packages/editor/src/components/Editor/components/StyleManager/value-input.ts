/**
 * Reading what a designer typed into a style field, and what a scrub should step by.
 *
 * Pure — no DOM, no editor, no GrapesJS. `fields/field-value.tsx` owns the
 * gestures; this owns the arithmetic, which is the half a node test can reach.
 * The same split `plugins/SelectionHandle/rotation.ts` keeps.
 *
 * ## The field is free text, and that is a decision with a cost
 *
 * A CSS value is not a number: it is `10px`, `50%`, `auto`, `calc(100% - 2rem)`.
 * Figma can afford a bare numeric input because Figma has no units and no
 * keywords; a CSS editor cannot. So the value is one free-text box and the unit
 * is part of it — see [ADR 0031].
 *
 * The cost is that GrapesJS will destroy anything it does not recognise.
 * `PropertyNumber.parseValue` → `InputNumber.validateInputValue` keeps a value
 * **only** if it is a number carrying a unit from that property's `units`, or a
 * keyword from its `fixedValues`; everything else becomes `''`, and `''` deletes
 * the declaration. That is why {@link parseValueInput} takes both lists and
 * classifies against them rather than guessing: the caller has to know whether a
 * value can survive the property, and route the ones that cannot down the raw
 * path instead of handing them to a parser that will silently eat them.
 */

/** Every shape a typed style value can take, once classified. */
export type ParsedValue =
  /** The box was emptied. The caller clears the property. */
  | { kind: "empty" }
  /** A number the property can hold, with a unit it accepts (or none). */
  | { kind: "number"; value: number; unit: string }
  /** `+8` / `-4` — adjust rather than replace. */
  | { kind: "relative"; delta: number; unit: string }
  /** A keyword this property lists in `fixedValues`. */
  | { kind: "keyword"; value: string }
  /**
   * Anything else: `calc(…)`, `var(…)`, an unknown unit, an unlisted keyword.
   * The property's own parser would turn this into `''` and delete the
   * declaration, so the caller writes it as a raw declaration instead.
   */
  | { kind: "raw"; value: string };

/** `-12.5rem` → `["-12.5", "rem"]`. Anchored, so `10px 20px` is not a number. */
const NUMBER_UNIT = /^([+-]?(?:\d+\.?\d*|\.\d+))\s*([a-z%]*)$/i;

/** A leading sign with no other operator: an adjustment, not an expression. */
const RELATIVE = /^([+-])\s*((?:\d+\.?\d*|\.\d+))\s*([a-z%]*)$/i;

/** Only these characters can appear in something we are willing to evaluate. */
const ARITHMETIC = /^[\d\s+\-*/().]+$/;

/**
 * Evaluate simple arithmetic, or return `null`.
 *
 * `100/2`, `48 + 8`, `(320 - 16) / 2`. This is the one detail of Figma's inputs
 * people mention unprompted, and it is worth the thirty lines.
 *
 * **Hand-written recursive descent, never `eval` or `new Function`.** The string
 * comes from a text box in a document that can arrive from a template, a
 * marketplace block, or an AI generator, and it is concatenated into a stylesheet
 * afterwards — the same threat model `layout/vocabulary.ts`'s `safeColor` is
 * written against. A character allowlist alone is not enough (`1/0`, `(((`), so
 * the parser also has to refuse anything it cannot fully consume.
 */
export const evaluateExpression = (text: string): number | null => {
  const source = text.trim();
  if (!source || !ARITHMETIC.test(source)) return null;
  // A bare number is not an expression; the caller handles those so the unit
  // survives. Refusing here keeps one job in one place.
  if (!/[+\-*/]/.test(source.slice(1))) return null;

  let at = 0;
  const skip = () => {
    while (at < source.length && source[at] === " ") at += 1;
  };

  /** number | `(` expr `)` — no sign, so a sign cannot repeat. */
  const atom = (): number | null => {
    skip();

    if (source[at] === "(") {
      at += 1;
      const inner = expression();
      skip();
      if (inner === null || source[at] !== ")") return null;
      at += 1;
      return inner;
    }

    const match = /^(?:\d+\.?\d*|\.\d+)/.exec(source.slice(at));
    if (!match) return null;
    at += match[0].length;
    return parseFloat(match[0]);
  };

  /**
   * At most **one** leading sign, then an atom.
   *
   * Recursing into itself here would accept `--10` as `-(-10) = 10`. That is a
   * typo in every case that matters, and `--` is also how a CSS custom property
   * starts — so reading it as arithmetic is worse than refusing it.
   */
  const primary = (): number | null => {
    skip();
    const char = source[at];

    if (char === "+" || char === "-") {
      at += 1;
      const operand = atom();
      if (operand === null) return null;
      return char === "-" ? -operand : operand;
    }

    return atom();
  };

  const term = (): number | null => {
    let left = primary();
    if (left === null) return null;

    for (;;) {
      skip();
      const op = source[at];
      if (op !== "*" && op !== "/") return left;
      at += 1;
      const right = primary();
      if (right === null) return null;
      // Division by zero is `Infinity`, which would be written into a
      // stylesheet as `Infinitypx`. Refuse the whole expression instead.
      if (op === "/" && right === 0) return null;
      left = op === "*" ? left * right : left / right;
    }
  };

  const expression = (): number | null => {
    let left = term();
    if (left === null) return null;

    for (;;) {
      skip();
      const op = source[at];
      if (op !== "+" && op !== "-") return left;
      at += 1;
      const right = term();
      if (right === null) return null;
      left = op === "+" ? left + right : left - right;
    }
  };

  const result = expression();
  skip();
  // Trailing junk means we understood only part of it, which is worse than
  // understanding none: `10px+2` must not silently become `12`.
  if (result === null || at !== source.length) return null;
  return Number.isFinite(result) ? result : null;
};

/**
 * Classify what was typed, against what this property can actually hold.
 *
 * `units` and `fixedValues` come from the GrapesJS property
 * (`prop.getUnits()` / `prop.get('fixedValues')`), so the answer is per-property:
 * `auto` is a keyword on `top` and **raw** on `font-size`, because `font-size`
 * does not list it and its parser would delete the declaration.
 *
 * `currentUnit` is what a bare number inherits — so typing `24` over `24px`
 * stays `px` rather than losing the unit.
 */
export const parseValueInput = (
  text: string,
  opts: {
    units?: readonly string[];
    fixedValues?: readonly string[];
    currentUnit?: string;
  } = {},
): ParsedValue => {
  const source = String(text ?? "").trim();
  if (!source) return { kind: "empty" };

  const units = opts.units ?? [];
  const fixed = opts.fixedValues ?? [];

  // Exact keyword match, case-insensitively. **Not** GrapesJS' own
  // `'^' + fixed.join('|')`, which anchors only the first alternative and so
  // turns `22inherit` into `inherit`.
  const keyword = fixed.find(
    (candidate) => candidate.toLowerCase() === source.toLowerCase(),
  );
  if (keyword) return { kind: "keyword", value: keyword };

  const relative = RELATIVE.exec(source);
  if (relative) {
    const unit = relative[3] ?? "";
    if (!unit || units.includes(unit)) {
      const delta = parseFloat(relative[2]!);
      if (Number.isFinite(delta)) {
        return {
          kind: "relative",
          delta: relative[1] === "-" ? -delta : delta,
          unit: unit || opts.currentUnit || "",
        };
      }
    }
  }

  const numeric = NUMBER_UNIT.exec(source);
  if (numeric) {
    const value = parseFloat(numeric[1]!);
    const unit = numeric[2] ?? "";
    // An unknown unit is raw, not a number with the unit thrown away — dropping
    // it is how `24vmin` would silently become `24px`.
    if (Number.isFinite(value) && (!unit || units.includes(unit))) {
      return { kind: "number", value, unit: unit || opts.currentUnit || "" };
    }
    return { kind: "raw", value: source };
  }

  const evaluated = evaluateExpression(source);
  if (evaluated !== null) {
    return { kind: "number", value: evaluated, unit: opts.currentUnit || "" };
  }

  return { kind: "raw", value: source };
};

/**
 * How much one arrow press or one pixel of scrub should move the value.
 *
 * **Derived from the unit, not from `prop.getStep()`.** A step of 1 is right for
 * `px` and wrong for everything else: `1rem` is a sixteenfold jump, and `1` on
 * `opacity` covers the entire range in a single press. Figma only needs the
 * modifiers because Figma has no units; this is the part a CSS editor has to add.
 *
 * Shift multiplies by ten and Alt divides by ten, which is Figma's big-nudge /
 * fine-nudge pair.
 */
export const stepFor = (
  unit: string,
  opts: { shift?: boolean; alt?: boolean; max?: number } = {},
): number => {
  const fractional =
    typeof opts.max === "number" && Number.isFinite(opts.max) && opts.max <= 1;

  let base: number;
  if (fractional) base = 0.01;
  else if (unit === "rem" || unit === "em") base = 0.1;
  else if (unit === "s") base = 0.1;
  else base = 1;

  if (opts.shift) base *= 10;
  if (opts.alt) base /= 10;

  return base;
};

/**
 * A number and its unit, as a declaration value.
 *
 * Rounded to four decimals before formatting, because repeated stepping by 0.1
 * accumulates float error and `0.30000000000000004rem` would otherwise reach the
 * stylesheet — the same trap `rotation.ts` documents, one unit along.
 */
export const formatValue = (value: number, unit = ""): string => {
  if (!Number.isFinite(value)) return "";
  const rounded = Math.round(value * 10000) / 10000;
  return `${rounded}${unit}`;
};

/**
 * A composite's children joined into the shorthand it writes.
 *
 * ⚠️ **Only the parts that have something in them.** `PropertyComposite.getValues`
 * stringifies every child (`"" + prop.__getFullValue()`), so a fully cleared
 * `margin` joins to `"   "` — three spaces, which is **truthy**. That reached
 * `addStyle({ margin: "   " })`, and `StyleableModel.setStyle` only deletes a
 * value that is exactly `''`, so whitespace was written into the stylesheet and
 * kept.
 */
export const joinComposite = (values: unknown[]): string =>
  values
    .map((part) => String(part ?? "").trim())
    .filter(Boolean)
    .join(" ");
