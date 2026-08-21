"use client";

import { useEditor } from "@grapesjs/react";
import type { Property } from "grapesjs";
import { MonitorSmartphoneIcon, TriangleAlertIcon, XIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@repo/ui/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@repo/ui/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@repo/ui/components/ui/tooltip";
import { cn } from "@repo/ui/lib/utils";

import { DEVICE_ICONS } from "../../../constants/device-icons";
import { useBreakpointStyles } from "./breakpoint-styles-context";
import type { PropertyBreakpoint } from "./breakpoint-styles";
import { usePropertyBreakpoints } from "./use-property-breakpoints";

/** `≥ 768px`, or `base` for the unconditional breakpoint. */
const widthLabel = (widthMedia: string) =>
  widthMedia ? `≥ ${widthMedia}` : "base";

/**
 * Says that a property is set on a breakpoint you are not looking at.
 *
 * ## The problem it solves
 *
 * Every Style Manager edit lands in the selected device's media query, and since
 * ADR 0023 those queries are `min-width` with the phone as the unconditional
 * base. Nothing in the panel used to say so. You could type a value on Laptop,
 * switch to Mobile, and find the field empty — the value still there, one
 * viewport away. Worse, you could edit on Mobile and watch nothing happen,
 * because Laptop overrides that property and the cascade was quietly winning.
 *
 * ## Why it renders nothing most of the time
 *
 * This sits in the label row of *every* property, and the panel has upwards of
 * forty of them. A permanent strip of viewport dots would cost more attention
 * than it returns, so the button exists only when there is something to say —
 * and turns amber only for the case that actually misleads, which is a **wider**
 * breakpoint masking the value you are editing. A narrower one is just the
 * cascade working as designed.
 */
export function BreakpointIndicator({ prop }: { prop: Property }) {
  const editor = useEditor();
  const { current } = useBreakpointStyles();
  const { others, hasOthers, maskedBy } = usePropertyBreakpoints(prop);
  const [open, setOpen] = useState(false);

  if (!hasOthers) return null;

  const label = prop.getLabel();
  const summary = maskedBy
    ? `${maskedBy.breakpoint.media.name} overrides this`
    : `Also set on ${others.length} other breakpoint${others.length > 1 ? "s" : ""}`;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={`${label}: ${summary}`}
              className={cn(
                "font-normal not-italic",
                maskedBy ? "text-amber-500" : "text-muted-foreground",
              )}
            >
              <MonitorSmartphoneIcon />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>{summary}</TooltipContent>
      </Tooltip>

      <PopoverContent align="end" className="w-72 p-0 text-sm">
        <div className="px-3 py-2 border-b">
          <div className="font-medium capitalize">{label}</div>
          <div className="text-xs text-muted-foreground">
            {current
              ? `Editing ${current.media.name} · ${widthLabel(current.media.widthMedia)}`
              : "Also set on other breakpoints"}
          </div>
        </div>

        <ul className="max-h-[min(60vh,18rem)] overflow-y-auto py-1">
          {others.map((other) => (
            <BreakpointRow
              key={other.breakpoint.media.id}
              other={other}
              isNearestWider={other === maskedBy}
              onJump={() => {
                editor.setDevice(other.breakpoint.media.id);
                setOpen(false);
              }}
            />
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

function BreakpointRow({
  other,
  isNearestWider,
  onJump,
}: {
  other: PropertyBreakpoint;
  /** Spelled out on one row only — see below. */
  isNearestWider: boolean;
  onJump: () => void;
}) {
  const editor = useEditor();
  const { breakpoint, matchedKey, value, isShorthand, isWider } = other;
  const { media } = breakpoint;
  const Icon = DEVICE_ICONS[media.id];

  /**
   * Writes the declaration exactly as it was found, which is why it goes through
   * `addStyle` rather than `prop.upValue`: on a combined composite the value
   * lives under the shorthand, and `addStyle` targets the current media the same
   * way `fields/field-composite.tsx` does. The trigger is what tells the
   * debounced fields to re-read.
   */
  const copyHere = () => {
    const selected = editor.getSelected();
    if (!selected) return;
    const style = { [matchedKey]: value };
    selected.addStyle(style);
    editor.trigger(`component:styleUpdate:${matchedKey}`, selected, { style });
  };

  /**
   * Removes just this declaration from that breakpoint's rule. `setStyle`
   * replaces the object wholesale, so the rest of the rule is passed back
   * through — including GrapesJS' `__`-prefixed bookkeeping.
   */
  const clearThere = () => {
    const selected = editor.getSelected();
    if (!selected) return;
    const rule = editor.Css.getIdRule(selected.getId(), {
      mediaText: media.mediaText,
      state: editor.Selectors.getState() || "",
    });
    if (!rule) return;
    const style = rule.getStyle() as Record<string, unknown>;
    rule.setStyle(
      Object.fromEntries(
        Object.entries(style).filter(([key]) => key !== matchedKey),
      ),
    );
    editor.trigger(`component:styleUpdate:${matchedKey}`, selected, {
      style: { [matchedKey]: "" },
    });
  };

  return (
    <li className="px-1">
      <div className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent">
        <button
          type="button"
          onClick={onJump}
          className="flex min-w-0 grow items-center gap-2 text-left cursor-pointer"
          title={`Switch the canvas to ${media.name}`}
        >
          {Icon ? <Icon size={14} className="shrink-0" /> : null}
          <span className="min-w-0">
            <span className="flex items-center gap-1">
              <span className="truncate">{media.name}</span>
              <span className="text-xs text-muted-foreground shrink-0">
                {widthLabel(media.widthMedia)}
              </span>
              {isWider && (
                <TriangleAlertIcon
                  size={12}
                  className="text-amber-500 shrink-0"
                />
              )}
            </span>
            <span className="block truncate font-mono text-xs text-muted-foreground">
              {isShorthand ? `${matchedKey}: ${value}` : value}
            </span>
          </span>
        </button>

        <Button
          variant="ghost"
          size="xs"
          onClick={copyHere}
          title={`Copy \`${matchedKey}: ${value}\` to the current breakpoint`}
        >
          Copy
        </Button>

        <Button
          variant="ghost"
          size="icon-xs"
          onClick={clearThere}
          disabled={isShorthand}
          title={
            isShorthand
              ? `${media.name} sets the \`${matchedKey}\` shorthand — clear it from the ${matchedKey} field, or this would drop its other sides too`
              : `Remove \`${matchedKey}\` from ${media.name}`
          }
        >
          <XIcon />
        </Button>
      </div>

      {isNearestWider && (
        <p className="px-2 pb-1.5 text-xs text-amber-600 dark:text-amber-500">
          {media.name} overrides this — edits here stop applying at{" "}
          {media.widthMedia} and above.
        </p>
      )}
    </li>
  );
}
