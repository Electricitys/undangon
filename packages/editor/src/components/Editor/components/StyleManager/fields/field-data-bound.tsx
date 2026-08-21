"use client";

import { useRef, useState } from "react";
import {
  InputGroup,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/ui/input-group";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/ui/dropdown-menu";
import { Input } from "@repo/ui/components/ui/input";
import { CalendarIcon, XIcon } from "lucide-react";
import {
  DATE_FORMAT_PRESETS,
  DEFAULT_FORMAT_LOCALE,
  formatBoundValue,
  type ValueFormatSpec,
} from "../../../../../datetime/format-naive";
import type { ContentFieldControl } from "../../../../../content-fields";

/** Which controls store something a guest should not read verbatim. */
const DATE_CONTROLS: ReadonlySet<ContentFieldControl> = new Set([
  "date",
  "datetime",
]);

interface FieldDataBoundProps {
  path: string;
  onClear: () => void;
  /** The bound field's declared control, where the schema knows it. */
  control?: ContentFieldControl;
  /** The format on this binding, if the designer has chosen one. */
  format?: ValueFormatSpec;
  onFormatChange?: (format: ValueFormatSpec | null) => void;
  /** What the binding resolves to right now, so a choice can be previewed. */
  previewValue?: () => string;
}

/**
 * The row a bound trait shows in place of its input.
 *
 * Read-only by necessity — the value is owned by the data record, and typing here
 * would replace the resolver with a plain string and silently unbind.
 *
 * ## Why the format picker lives here and not in the bind dropdown
 *
 * `content-bind-button.tsx` is a menu: it closes on every click. A format is a
 * setting you change, look at, and change again, so a menu makes you reopen it
 * each time and never shows you the current answer. This row is the only UI that
 * exists for an *already-bound* field and it stays on screen, so it is where a
 * per-binding setting belongs. [ADR 0034].
 */
export default function FieldDataBound({
  path,
  onClear,
  control,
  format,
  onFormatChange,
  previewValue,
}: FieldDataBoundProps) {
  const canFormat = Boolean(onFormatChange) && DATE_CONTROLS.has(control!);

  return (
    <div className="flex w-full flex-col gap-1">
      <InputGroup>
        {/* Read-only: the value is owned by the data record, and typing here would
            replace the resolver with a plain string, silently unbinding. */}
        <InputGroupInput
          value={path || "Bound to DataSource"}
          readOnly
          onChange={() => {}}
          title={path}
        />
        <InputGroupButton onClick={onClear} title="Remove binding">
          <XIcon size={14} />
        </InputGroupButton>
      </InputGroup>

      {canFormat && (
        <FormatPicker
          control={control!}
          format={format}
          onChange={onFormatChange!}
          sample={previewValue?.() ?? ""}
        />
      )}
    </div>
  );
}

/**
 * Presets, previewed with the real value, and a custom pattern behind them.
 *
 * Presets exist because `DD` versus `D` versus `dd` is a coin flip without a
 * preview, and a typo in a pattern renders as literal text rather than failing —
 * so a designer would ship `Dd MMMM` and never know. Every row shows what *this*
 * binding would actually say, which turns the choice into recognition rather than
 * recall.
 *
 * The custom input is still there, because a preset list that cannot be escaped is
 * a list somebody is eventually blocked by.
 */
function FormatPicker({
  control,
  format,
  onChange,
  sample,
}: {
  control: ContentFieldControl;
  format?: ValueFormatSpec;
  onChange: (format: ValueFormatSpec | null) => void;
  sample: string;
}) {
  const [custom, setCustom] = useState<string | null>(null);
  /**
   * Set while the custom box is being revealed, so the menu closing does not yank
   * focus back to its trigger — see `onCloseAutoFocus` below.
   */
  const revealing = useRef(false);
  /**
   * The pattern the box opened with, so an untouched blur can be told from an
   * edit. Without it, focus being stolen by anything at all reads as "the designer
   * emptied the box" and silently clears their format.
   */
  const opened = useRef("");
  const locale = format?.locale || DEFAULT_FORMAT_LOCALE;

  /**
   * A `date` field has no clock, so a time preset would print `00.00` on every
   * row. Offering a choice that is always midnight is worse than not offering it.
   */
  const presets = DATE_FORMAT_PRESETS.filter(
    (preset) => !preset.timeOnly || control === "datetime",
  );

  const preview = (pattern: string): string => {
    const shown = formatBoundValue(sample, { kind: "date", pattern, locale });
    return typeof shown === "string" && shown ? shown : pattern;
  };

  const commit = (pattern: string) => {
    const trimmed = pattern.trim();
    // An emptied box means "stop formatting", which is the only way back to the
    // raw value without unbinding and rebinding.
    onChange(trimmed ? { kind: "date", pattern: trimmed, locale } : null);
    setCustom(null);
  };

  return (
    <div className="flex items-center gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild={true}>
          <InputGroupButton
            variant="ghost"
            className="text-muted-foreground h-7 justify-start gap-1 px-1 text-xs"
            title={
              format
                ? `Showing as: ${format.pattern}`
                : "Showing the stored value — pick a format"
            }
          >
            <CalendarIcon size={12} />
            <span className="truncate">
              {format ? preview(format.pattern) : "Format…"}
            </span>
          </InputGroupButton>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align="start"
          className="max-h-96 overflow-y-auto"
          /**
           * ⚠️ **Without this the custom box flashes and wipes the format.**
           *
           * Radix returns focus to the trigger when a menu closes. The box below
           * mounts `autoFocus`, so the restore blurs it on the same tick — and
           * `onBlur` commits. Measured: `custom` went `null → "" → null`, the box
           * vanished before a key could be pressed, and an existing format was
           * cleared on the way out.
           *
           * Only suppressed for the one item that opens something focusable;
           * every other close still returns focus where a keyboard user expects.
           */
          onCloseAutoFocus={(event) => {
            if (!revealing.current) return;
            event.preventDefault();
            revealing.current = false;
          }}
        >
          <DropdownMenuLabel className="text-xs font-normal">
            {sample
              ? `Showing “${sample}” as…`
              : "Fill the field in to preview these"}
          </DropdownMenuLabel>

          {presets.map((preset) => (
            <DropdownMenuItem
              key={preset.id}
              className={
                format?.pattern === preset.pattern ? "bg-accent" : undefined
              }
              onClick={() => commit(preset.pattern)}
            >
              <span className="grow">{preview(preset.pattern)}</span>
              <span className="text-muted-foreground ml-3 font-mono text-xs">
                {preset.pattern}
              </span>
            </DropdownMenuItem>
          ))}

          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => {
              const start = format?.pattern ?? "";
              revealing.current = true;
              opened.current = start;
              setCustom(start);
            }}
          >
            Custom…
          </DropdownMenuItem>
          {format && (
            <DropdownMenuItem variant="destructive" onClick={() => onChange(null)}>
              Show the stored value
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {custom !== null && (
        <Input
          /**
           * Focused on the **next tick**, not via `autoFocus`.
           *
           * Radix restores focus to the trigger when the menu closes, and it does
           * so on the same tick this mounts — so an `autoFocus` here is focused
           * and then immediately blurred. `onCloseAutoFocus` above suppresses that
           * restore in a real browser; deferring by a tick makes it correct
           * without depending on that, which matters because the failure is
           * invisible (the box appears, then vanishes) and jsdom reproduces it.
           */
          ref={(el) => {
            if (el && document.activeElement !== el) {
              setTimeout(() => el.focus(), 0);
            }
          }}
          className="h-7 font-mono text-xs"
          value={custom}
          placeholder="dddd, D MMMM YYYY"
          onChange={(event) => setCustom(event.target.value)}
          /**
           * Commit on blur and Enter, never per keystroke — the same cadence every
           * other bound input uses ([ADR 0033]), and here it also stops a
           * half-typed pattern reaching the document.
           *
           * **An untouched blur abandons instead of committing.** Blur is not
           * always the designer's doing: focus can be taken by a panel re-render,
           * a selection change, or the menu that opened this box. Committing an
           * unedited empty string would read as "clear the format", which is a
           * destructive action nobody asked for.
           */
          onBlur={() => {
            // Untouched: leave the box open and write nothing. Blur is not always
            // the designer's doing — a panel re-render, a selection change or the
            // menu that opened this can all take focus — and committing an unedited
            // empty string would read as "clear the format", which is destructive
            // and nobody asked for it. Escape is how you back out.
            if (custom === opened.current) return;
            commit(custom);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") commit(custom);
            if (event.key === "Escape") setCustom(null);
          }}
          title={custom ? preview(custom) : undefined}
        />
      )}
    </div>
  );
}
