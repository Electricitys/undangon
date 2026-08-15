import { Label } from "@repo/ui/components/ui/label";
import { Slider } from "@repo/ui/components/ui/slider";
import { Switch } from "@repo/ui/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@repo/ui/components/ui/toggle-group";
import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpIcon,
} from "lucide-react";
import { useState } from "react";
import { clampToRange, type DirectionId, type Range } from "../../../../animation";

/**
 * The panel's widgets.
 *
 * Deliberately plain wrappers rather than reuse of the Style Manager's field
 * components: those take a GrapesJS `Property` and read their range, options and
 * value off it. Animation has no `Property` — it is attributes on a component —
 * so reusing them would mean fabricating a fake Property per control. These take
 * a value and a range, which is what the vocabulary already provides.
 *
 * The numeric readout is the one thing the Style Manager's slider lacks and that
 * this panel cannot do without: a duration you cannot read is a guess.
 */

/**
 * The sidebar is 280px. Every row here is `min-w-0` and every fixed part is
 * `shrink-0`, because a single child that refuses to shrink pushes the whole
 * panel wider than the viewport — and the viewport clips rather than scrolls,
 * so whatever is on the right simply becomes unreachable. That is how the
 * remove button ended up off-screen.
 */
export const FieldRow = ({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) => (
  <div className="flex min-w-0 items-center gap-2 px-2 py-1">
    <Label className="w-16 shrink-0 truncate text-xs font-normal text-muted-foreground">
      {label}
    </Label>
    <div className="min-w-0 grow">{children}</div>
  </div>
);

/**
 * The typed half of a numeric field.
 *
 * A slider snaps to its step — 50ms for a duration, 4px for a distance — so
 * there was no way to ask for 725ms at all. This keeps its own draft string
 * while the field has focus, because a controlled input that reformats on every
 * keystroke fights the person typing: clearing it to type a new number would
 * immediately snap back to the clamped minimum.
 *
 * The draft is committed on blur and on Enter, discarded on Escape, and clamped
 * with the same `clampToRange` storage uses — a field that accepted a value
 * `decodeOpts` would clamp away would be showing a number that quietly changes
 * when the document is reopened.
 */
const ValueInput = ({
  value,
  range,
  onChange,
}: {
  value: number;
  range: Range;
  onChange: (value: number) => void;
}) => {
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    if (draft === null) return;
    const parsed = Number(draft.trim());
    if (draft.trim() !== "" && Number.isFinite(parsed)) {
      onChange(clampToRange(parsed, range));
    }
    setDraft(null);
  };

  return (
    <span className="flex shrink-0 items-center gap-0.5">
      <input
        type="text"
        inputMode="numeric"
        aria-label={`Value, ${range.min} to ${range.max}`}
        value={draft ?? String(value)}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            commit();
            event.currentTarget.blur();
          }
          if (event.key === "Escape") {
            setDraft(null);
            event.currentTarget.blur();
          }
          // The slider owns the arrow keys everywhere else in this panel; here
          // they should nudge the typed value instead of moving focus.
          if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            const base = draft === null ? value : Number(draft);
            if (!Number.isFinite(base)) return;
            const step = event.shiftKey ? range.step * 10 : range.step;
            setDraft(null);
            onChange(
              clampToRange(
                base + (event.key === "ArrowUp" ? step : -step),
                range,
              ),
            );
          }
        }}
        className="w-10 rounded border border-transparent bg-transparent px-1 py-0.5 text-right text-[11px] tabular-nums text-muted-foreground hover:border-input focus:border-input focus:bg-background focus:text-foreground focus:outline-none"
      />
      {range.unit && (
        <span className="text-[10px] text-muted-foreground">{range.unit}</span>
      )}
    </span>
  );
};

export const SliderField = ({
  label,
  value,
  range,
  onChange,
}: {
  label: string;
  value: number;
  range: Range;
  onChange: (value: number) => void;
}) => (
  <FieldRow label={label}>
    <div className="flex min-w-0 items-center gap-1">
      <Slider
        className="min-w-0 grow"
        value={[value]}
        min={range.min}
        max={range.max}
        step={range.step}
        onValueChange={([next]) => onChange(next ?? value)}
      />
      <ValueInput value={value} range={range} onChange={onChange} />
    </div>
  </FieldRow>
);

export const SelectField = <T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { id: T; label: string }[];
  onChange: (value: T) => void;
}) => (
  <FieldRow label={label}>
    <Select value={value} onValueChange={(next) => onChange(next as T)}>
      <SelectTrigger className="h-8 w-full min-w-0 text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.id} value={option.id} className="text-xs">
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  </FieldRow>
);

export const SwitchField = ({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) => (
  <FieldRow label={label}>
    <Switch checked={checked} disabled={disabled} onCheckedChange={onChange} />
  </FieldRow>
);

const DIRECTION_ICON = {
  up: ArrowUpIcon,
  down: ArrowDownIcon,
  left: ArrowLeftIcon,
  right: ArrowRightIcon,
} as const;

/**
 * Arrows point where the element **goes**, not where it starts.
 *
 * That is the only reading a non-technical user guesses right, and it is why
 * `DirectionId` is documented as the direction of travel — an entrance starts
 * opposite it, an exit ends along it, and the arrow means the same thing in both.
 */
export const DirectionField = ({
  value,
  onChange,
}: {
  value: DirectionId;
  onChange: (value: DirectionId) => void;
}) => (
  <FieldRow label="Direction">
    <ToggleGroup
      type="single"
      size="sm"
      value={value}
      onValueChange={(next) => next && onChange(next as DirectionId)}
    >
      {(Object.keys(DIRECTION_ICON) as DirectionId[]).map((direction) => {
        const Icon = DIRECTION_ICON[direction];
        return (
          <ToggleGroupItem key={direction} value={direction} aria-label={direction}>
            <Icon className="size-3.5" />
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  </FieldRow>
);
