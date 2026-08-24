"use client";

import type { Property, PropertyNumber } from "grapesjs";
import { useRef, useState } from "react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@repo/ui/components/ui/input-group";
import { cn } from "@repo/ui/lib/utils";
import type { BaseFieldProps } from "@repo/editor/types/base-field";

import { FIELD_H } from "../field-kind";
import { glyphFor } from "../property-glyphs";
import {
  formatValue,
  parseValueInput,
  stepFor,
  type ParsedValue,
} from "../value-input";

/**
 * One field for every value in the panel — Figma-shaped.
 *
 * `[glyph] free text`. The glyph is dim, sits in the leading addon, shows
 * `ew-resize`, and dragging it scrubs the number. The value is **free text**, so
 * the unit is part of it: `10px`, `50%`, `auto`, `calc(100% - 2rem)`.
 *
 * ## Why this replaces two components
 *
 * It used to be a bare number plus a unit dropdown, with a separate plain-text
 * `Input` for anything GrapesJS had no definition for (`z-index` and `rotate`,
 * which is most of what a designer reaches for after free positioning). Once the
 * value is free text those two stop differing: the only question left is whether
 * the *current* value parses as a number, which is what decides whether the glyph
 * is grabbable. One control, and the unit stops jumping out of the box into a
 * dropdown as you type it.
 *
 * ## The three write paths, and why there are three
 *
 * `PropertyNumber.parseValue` keeps a value only if it is a number with a unit
 * from `prop.getUnits()`, or a keyword from `prop.get('fixedValues')`. Anything
 * else it turns into `''` — which **deletes the declaration**. So:
 *
 * - a number or a listed keyword goes through `prop.upValue`, keeping the model,
 *   the unit and the breakpoint machinery consistent;
 * - an emptied box goes through `prop.clear()`, the only call that also resets a
 *   stack's layers and a composite's children;
 * - anything else — `calc()`, `var()`, an unknown unit, a keyword this property
 *   does not list — is written as a **raw declaration**, because handing it to
 *   the parser would silently destroy it.
 *
 * The raw path is the one place the Property model and the rule can disagree.
 * It is deliberately narrow, and it mirrors what `breakpoint/breakpoint-indicator.tsx`
 * already does for *copy here*.
 */
export default function FieldValue({
  prop,
  ownValue = "",
  inheritedValue = "",
  defValue,
  onRaw,
  marked = false,
  trailing,
}: BaseFieldProps<Property> & {
  /**
   * The value is set on this breakpoint, so the glyph brightens.
   *
   * In the compact arrangement there is no label left to carry that signal — it
   * used to be `font-semibold italic` on the label text. The glyph is where the eye
   * already is, and a colour step is quieter than an italic.
   */
  marked?: boolean;
  /**
   * What rides in the trailing addon — the breakpoint indicator and the bind
   * button, when the row has no label row to hold them.
   */
  trailing?: React.ReactNode;
}) {

  /**
   * The text being typed, or `null` when the field is showing the stored value.
   *
   * The pattern `AnimationManager/animation-fields.tsx` already uses, and it is
   * what makes clearing possible at all: a controlled input driven straight off
   * the property fights the person typing, because emptying it re-reads a
   * property GrapesJS has just refilled from a wider breakpoint.
   */
  const [draft, setDraft] = useState<string | null>(null);
  const gesture = useRef<{ startX: number; base: number; unit: string } | null>(
    null,
  );
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null);

  const numeric = prop as PropertyNumber;
  const units: string[] =
    typeof numeric.getUnits === "function" ? numeric.getUnits() : [];
  const fixedValues = (prop.get("fixedValues") as string[] | undefined) ?? [];
  const max = prop.get("max");
  const currentUnit =
    typeof numeric.getUnit === "function" ? numeric.getUnit() : "";

  const parse = (text: string): ParsedValue =>
    parseValueInput(text, { units, fixedValues, currentUnit });

  const numberFrom = (text: string): { value: number; unit: string } | null => {
    const parsed = parse(text ?? "");
    return parsed.kind === "number"
      ? { value: parsed.value, unit: parsed.unit }
      : null;
  };

  /**
   * The stored number a gesture starts from, or `null` to refuse.
   *
   * **Read live off the property, not from the `ownValue` prop.** The prop is a
   * render-time snapshot, and the panel only re-renders on a debounced
   * `style:custom` — so two arrow presses in quick succession would both measure
   * from the same stale base and the second would undo the first. (That is
   * exactly how this was caught: up-then-down landed on 9px instead of 10px.)
   *
   * Falls through to the inherited value and then the default, so dragging a
   * field that is not set here starts from what the element actually renders at
   * rather than from zero.
   */
  const storedBase = (): { value: number; unit: string } | null =>
    numberFrom(String(prop.getFullValue() ?? "")) ??
    numberFrom(inheritedValue) ??
    numberFrom(defValue);

  /**
   * The base for a step. A half-typed number counts — pressing Up after typing
   * `24` should give 25 — but anything else defers to the stored value, which is
   * what makes `+8` mean "add 8 to what is there" rather than "add 8 to +8".
   */
  const stepBase = (): { value: number; unit: string } | null =>
    (draft !== null ? numberFrom(draft) : null) ?? storedBase();

  /**
   * The raw path is **injected**, not reached for.
   *
   * It needs the editor (to write a declaration the property model cannot hold),
   * and both `useEditor` and `useEditorMaybe` throw outside
   * `EditorInstanceProvider` — so a field that called either could not be
   * rendered on its own. Taking it as a prop keeps the write with the dispatcher
   * that already owns every other write, and leaves this component drivable by a
   * bare `Property`.
   */

  const write = (parsed: ParsedValue, opts: { partial?: boolean } = {}) => {
    switch (parsed.kind) {
      case "empty":
        // `clear()`, never `setValue("")` — see the ADR. On a composite the
        // latter leaves the children intact and the shorthand is then *derived*
        // back from them, which writes the old value straight back.
        prop.clear();
        return;
      case "number":
        prop.upValue(formatValue(parsed.value, parsed.unit), opts);
        return;
      case "relative": {
        const base = storedBase();
        if (!base) return;
        prop.upValue(
          formatValue(base.value + parsed.delta, parsed.unit || base.unit),
          opts,
        );
        return;
      }
      case "keyword":
        prop.upValue(parsed.value, opts);
        return;
      case "raw":
        onRaw?.(parsed.value);
        return;
    }
  };

  const commit = () => {
    if (draft === null) return;
    write(parse(draft));
    setDraft(null);
  };

  /**
   * Step the value and store it.
   *
   * ⚠️ **The commit has to differ from the last partial or there is no undo
   * entry at all.** `upValue` ends in a Backbone `set`, and an identical value
   * fires no `change`, so `__upTargets` never runs and the UndoManager records
   * nothing. GrapesJS' own number input solves it the same way — write
   * `value - step` with `avoidStore`, then write the real value
   * (`InputNumber.upIncrement`).
   */
  const step = (delta: number, opts: { partial?: boolean } = {}) => {
    const base = stepBase();
    if (!base) return;

    const next = base.value + delta;
    if (!opts.partial) {
      prop.upValue(formatValue(next - delta, base.unit), { partial: true });
    }
    prop.upValue(formatValue(next, base.unit), opts);
    setDraft(null);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      commit();
      event.currentTarget.blur();
      return;
    }
    if (event.key === "Escape") {
      setDraft(null);
      event.currentTarget.blur();
      return;
    }
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;

    const base = stepBase();
    // A keyword has no number to step. Silently turning `auto` into `312px`
    // because an arrow key was near Tab is the kind of edit nobody asked for.
    if (!base) return;

    event.preventDefault();
    const amount = stepFor(base.unit, {
      shift: event.shiftKey,
      alt: event.altKey,
      max,
    });
    step(event.key === "ArrowUp" ? amount : -amount);
  };

  /**
   * Wheel, and **only while focused**.
   *
   * On hover it would hijack the panel's own scrolling — you would reach for the
   * sector below and change a font size on the way past.
   */
  const onWheel = (event: React.WheelEvent<HTMLInputElement>) => {
    if (document.activeElement !== event.currentTarget) return;
    const base = stepBase();
    if (!base) return;

    event.preventDefault();
    const amount = stepFor(base.unit, {
      shift: event.shiftKey,
      alt: event.altKey,
      max,
    });
    // Partial while the wheel is turning, then one stored write once it stops,
    // so a flick is a single undo entry rather than forty.
    step(event.deltaY < 0 ? amount : -amount, { partial: true });
    if (idle.current) clearTimeout(idle.current);
    idle.current = setTimeout(() => step(0), 200);
  };

  const glyph = glyphFor(prop.getName());
  const scrubbable = storedBase() !== null;

  const onPointerDown = (event: React.PointerEvent<HTMLSpanElement>) => {
    const base = storedBase();
    if (!base) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = { startX: event.clientX, base: base.value, unit: base.unit };
  };

  const onPointerMove = (event: React.PointerEvent<HTMLSpanElement>) => {
    const active = gesture.current;
    if (!active) return;
    const amount = stepFor(active.unit, {
      shift: event.shiftKey,
      alt: event.altKey,
      max,
    });
    const next = active.base + (event.clientX - active.startX) * amount;
    prop.upValue(formatValue(next, active.unit), { partial: true });
    setDraft(null);
  };

  const onPointerUp = (event: React.PointerEvent<HTMLSpanElement>) => {
    const active = gesture.current;
    gesture.current = null;
    if (!active) return;
    event.currentTarget.releasePointerCapture(event.pointerId);

    const amount = stepFor(active.unit, {
      shift: event.shiftKey,
      alt: event.altKey,
      max,
    });
    const next = active.base + (event.clientX - active.startX) * amount;
    // Force a diff, then store — see `step`.
    prop.upValue(formatValue(next - amount, active.unit), { partial: true });
    prop.upValue(formatValue(next, active.unit));
  };

  return (
    <InputGroup className={FIELD_H}>
      <InputGroupAddon align="inline-start">
        <span
          role="presentation"
          data-scrub={scrubbable ? "true" : "false"}
          title={
            units.length
              ? `Drag to change. Units: ${units.join(", ")}`
              : "Drag to change"
          }
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className={cn(
            "flex size-4 select-none items-center justify-center text-[10px] font-medium tabular-nums touch-none",
            // `colors`, not `all`: the glyph is inside a field whose width tracks
            // the panel's, and transitioning that would lag the resize handle.
            // 150ms `ease` because a colour settling is not an entrance.
            "transition-colors duration-150 ease-in-out",
            marked ? "text-foreground" : "text-muted-foreground",
            scrubbable ? "cursor-ew-resize hover:text-foreground" : "cursor-default",
          )}
        >
          {"icon" in glyph ? <glyph.icon className="size-3" /> : glyph.text}
        </span>
      </InputGroupAddon>

      <InputGroupInput
        value={draft ?? ownValue}
        // The inherited value, dimmed — so an empty box means "not set here"
        // rather than "not set anywhere", and clearing visibly sticks.
        placeholder={inheritedValue || defValue}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={onKeyDown}
        onWheel={onWheel}
        className="h-full"
        /**
         * ⚠️ The field's accessible name, and the glyph is **not** it.
         *
         * The glyph stays `role="presentation"`: it is a two-character visual mark,
         * and "L" is not a name. Nothing in this panel had an accessible name before
         * — no `<label>`, no `htmlFor`, no `aria-label` anywhere — so the compact
         * arrangement is where that gets fixed rather than where it gets lost.
         */
        aria-label={prop.getLabel()}
      />

      {trailing && (
        <InputGroupAddon align="inline-end">{trailing}</InputGroupAddon>
      )}
    </InputGroup>
  );
}
