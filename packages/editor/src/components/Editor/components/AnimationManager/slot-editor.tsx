import { PauseIcon, PlayIcon, Trash2Icon } from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@repo/ui/components/ui/tooltip";
import {
  DIRECTIONS,
  EASINGS,
  PARAM_RANGE,
  durationRange,
  findPreset,
  presetsForSlot,
  slotDefaults,
  type SlotConfig,
  type SlotId,
  clampTyped,
  parseTimeInput,
} from "../../../../animation";
import {
  DirectionField,
  SelectField,
  SliderField,
} from "./animation-fields";

/**
 * One lifecycle slot, expanded.
 *
 * Every control here is conditional on the chosen preset's `params`. That is the
 * whole reason this is a React panel and not a set of GrapesJS traits: the trait
 * manager renders one flat list with no way to hide a Distance that Fade does
 * not have, and a designer adjusting a distance that does nothing is worse than
 * one who never saw the control.
 */

const SLOT_LABEL: Record<SlotId, string> = {
  in: "Entrance",
  loop: "Loop",
  out: "Exit",
};

const DURATION_LABEL: Record<SlotId, string> = {
  in: "Duration",
  loop: "Speed",
  out: "Duration",
};

export const slotSummary = (slot: SlotId, config: SlotConfig): string => {
  const preset = findPreset(slot, config.preset);
  if (!preset) return "";
  const seconds = (config.duration / 1000).toFixed(config.duration % 1000 ? 1 : 0);
  return `${preset.label} · ${seconds}s`;
};

/**
 * The "no animation" entry in the preset dropdown.
 *
 * The trash button alone was not enough: it is the last control in the slot, so
 * on a narrow sidebar it is the first thing to go off-screen, and "remove this"
 * is not something a designer should have to go hunting for. Turning it off is
 * now the first option in the list they used to turn it on.
 *
 * Radix rejects an empty `SelectItem` value, hence a sentinel rather than `""`.
 */
const NO_PRESET = "__none";

export const SlotEditor = ({
  slot,
  config,
  loopPlaying,
  onChange,
  onRemove,
  onReplay,
  onToggleLoop,
}: {
  slot: SlotId;
  config: SlotConfig;
  loopPlaying: boolean;
  onChange: (config: SlotConfig) => void;
  onRemove: () => void;
  onReplay: () => void;
  onToggleLoop: () => void;
}) => {
  const preset = findPreset(slot, config.preset);
  const shows = (param: string) => preset?.params.includes(param as never);
  const set = <K extends keyof SlotConfig>(key: K, value: SlotConfig[K]) =>
    onChange({ ...config, [key]: value });

  return (
    <div className="border-t bg-muted/30 py-1">
      <SelectField
        label="Preset"
        value={config.preset}
        options={[
          { id: NO_PRESET, label: "None" },
          ...presetsForSlot(slot).map((preset) => ({
            id: preset.id,
            label: preset.label,
          })),
        ]}
        // Switching preset resets to that preset's defaults rather than
        // carrying the old numbers across. A 20px distance tuned for a Rise is
        // not a sensible starting point for a Curtain, and `encodeOpts` would
        // drop it anyway if the new preset has no distance.
        onChange={(next) =>
          next === NO_PRESET ? onRemove() : onChange(slotDefaults(slot, next))
        }
      />

      {preset?.hint && (
        <p className="px-2 pb-1 text-[11px] leading-snug text-muted-foreground">
          {preset.hint}
        </p>
      )}

      {shows("direction") && (
        <DirectionField
          value={config.direction}
          onChange={(next) => set("direction", next)}
        />
      )}

      {shows("distance") && (
        <SliderField
          label="Distance"
          value={config.distance}
          range={PARAM_RANGE.distance}
          onChange={(next) => set("distance", next)}
        />
      )}

      {shows("intensity") && (
        <SliderField
          label="Intensity"
          value={config.intensity}
          range={PARAM_RANGE.intensity}
          onChange={(next) => set("intensity", next)}
        />
      )}

      {/*
        Time fields take a parser, so `1.5s` and `+200` work and a typed value may
        run past the slider's end — up to `TYPED_MAX`. Distance and intensity
        above take neither: they have one unit and the slider spans all of it.
      */}
      <SliderField
        label={DURATION_LABEL[slot]}
        value={config.duration}
        range={durationRange(slot)}
        onChange={(next) => set("duration", next)}
        parse={parseTimeInput}
        clamp={(next) =>
          clampTyped(next, slot === "loop" ? "loopDuration" : "duration")
        }
      />

      {shows("delay") && (
        <SliderField
          label="Delay"
          value={config.delay}
          range={PARAM_RANGE.delay}
          onChange={(next) => set("delay", next)}
          parse={parseTimeInput}
          clamp={(next) => clampTyped(next, "delay")}
        />
      )}

      {shows("easing") && (
        <SelectField
          label="Easing"
          value={config.easing}
          options={EASINGS}
          onChange={(next) => set("easing", next)}
        />
      )}

      {shows("easing") && config.easing === "playful" && (
        <p className="px-2 pb-1 text-[11px] leading-snug text-muted-foreground">
          {EASINGS.find((easing) => easing.id === "playful")?.hint}
        </p>
      )}

      <div className="flex min-w-0 items-center justify-end gap-1 px-2 pb-1">
        {/* A loop is infinite, so "play once" is meaningless for it — its
            control is a toggle that leaves the animation running while the
            designer tunes speed and intensity. */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant={slot === "loop" && loopPlaying ? "secondary" : "ghost"}
              size="sm"
              onClick={slot === "loop" ? onToggleLoop : onReplay}
            >
              {slot === "loop" && loopPlaying ? (
                <PauseIcon className="size-3.5" />
              ) : (
                <PlayIcon className="size-3.5" />
              )}
              {slot === "loop" ? (loopPlaying ? "Stop" : "Play") : "Play"}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {slot === "loop"
              ? loopPlaying
                ? "Stop the loop on the canvas"
                : "Run the loop on the canvas while you adjust it"
              : `Play the ${SLOT_LABEL[slot].toLowerCase()} once`}
          </TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="sm" onClick={onRemove}>
              <Trash2Icon className="size-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Remove the {SLOT_LABEL[slot].toLowerCase()}</TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
};

export { SLOT_LABEL, DIRECTIONS };
