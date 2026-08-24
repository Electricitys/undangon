import {
  ChevronDownIcon,
  ChevronRightIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  SparklesIcon,
  XIcon,
} from "lucide-react";
import { useState } from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@repo/ui/components/ui/accordion";
import { Button } from "@repo/ui/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@repo/ui/components/ui/tooltip";
import {
  DEFAULT_ENTRANCE,
  PARAM_RANGE,
  TRIGGERS,
  hasAnimation,
  presetsForSlot,
  type AnimationConfig,
  type SlotConfig,
  type SlotId,
  type TriggerId,
  clampTyped,
  parseTimeInput,
} from "../../../../animation";
import { SliderField, SwitchField } from "./animation-fields";
import { SLOT_LABEL, SlotEditor, slotSummary } from "./slot-editor";
import { useAnimation } from "./use-animation";

/**
 * The Animation panel.
 *
 * Sits between Properties and Styles in the right sidebar, in the same accordion
 * rhythm and with the same dot indicator the Style Manager uses — so "this
 * element has animation" reads exactly like "this element has styles".
 *
 * ## The model: one trigger, three slots
 *
 * Framer gives every animation its own trigger. Collapsing that to one trigger
 * per element is the biggest simplification here, and it is what makes
 * Entrance / Loop / Exit read as one lifecycle rather than three unrelated
 * things. The three slots are always listed, even when empty, so the lifecycle
 * is visible before anything is configured.
 *
 * **+ Add animation does not open a picker.** It inserts the default — Rise, on
 * scroll into view — plays it once on the canvas, and expands the editor. One
 * click to a visible result is the entire onboarding.
 */

const SLOTS: SlotId[] = ["in", "loop", "out"];

export default function AnimationManager() {
  const {
    component,
    config,
    isCollection,
    offersStagger,
    replayGroup,
    animatedAncestor,
    update,
    setSlot,
    addSlot,
    replay,
    loopPlaying,
    toggleLoop,
  } = useAnimation();

  const [open, setOpen] = useState<SlotId | null>(null);

  if (!component) return null;

  const configured = hasAnimation(config);

  const start = () => {
    addSlot("in", DEFAULT_ENTRANCE);
    setOpen("in");
  };

  return (
    <Accordion type="multiple" className="gjs-custom-animation-manager text-left">
      <AccordionItem value="animation">
        <AccordionTrigger className="px-2 py-2">
          <div className="flex items-center gap-2">
            Animation
            {configured && <div className="size-2 rounded-full bg-primary" />}
          </div>
        </AccordionTrigger>

        <AccordionContent className="pb-2">
          {!configured ? (
            <div className="flex flex-col items-center gap-2 px-3 py-4 text-center">
              <SparklesIcon
                strokeWidth={1}
                className="size-7 text-muted-foreground"
              />
              <p className="text-xs text-muted-foreground">
                Nothing moves yet. Add an animation to bring this element to life.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={start}
              >
                <PlusIcon className="size-3.5" />
                Add animation
              </Button>
            </div>
          ) : (
            <>
              {(config.in || config.out) && (
                <div className="px-2 pb-2">
                  <p className="pb-1 text-xs text-muted-foreground">Starts</p>
                  <Tabs
                    value={config.trigger}
                    onValueChange={(next) =>
                      update({ trigger: next as TriggerId })
                    }
                  >
                    {/* Short labels, full phrasing in the tooltip. Three whole
                        sentences across a 280px sidebar demanded 371px, which
                        the viewport clipped rather than scrolled — taking the
                        slot controls off-screen with them.

                        The tooltip hangs off a wrapper span, never off the
                        `TabsTrigger` itself. `TooltipTrigger asChild` merges its
                        own `data-state` (open/closed) onto whatever it wraps, so
                        composing it directly onto a trigger overwrites the
                        `data-state="active"` that Tabs sets — and every
                        `data-[state=active]:` style silently stops matching. The
                        tab still changed the value; it just never looked
                        selected. */}
                    <TabsList className="w-full min-w-0">
                      {TRIGGERS.map((trigger) => (
                        <Tooltip key={trigger.id}>
                          <TooltipTrigger asChild>
                            <span className="flex min-w-0 flex-1">
                              <TabsTrigger
                                value={trigger.id}
                                className="min-w-0 flex-1 truncate text-[11px] leading-tight"
                              >
                                {trigger.short}
                              </TabsTrigger>
                            </span>
                          </TooltipTrigger>
                          <TooltipContent>
                            <span className="font-medium">{trigger.label}</span>
                            <br />
                            {trigger.hint}
                          </TooltipContent>
                        </Tooltip>
                      ))}
                    </TabsList>
                  </Tabs>
                </div>
              )}

              {offersStagger && (
                <div className="flex min-w-0 items-center">
                  <div className="min-w-0 grow">
                    <SliderField
                      label={isCollection ? "Rows apart" : "Stagger"}
                      value={config.stagger ?? PARAM_RANGE.stagger.min}
                      range={PARAM_RANGE.stagger}
                      onChange={(next) => update({ stagger: next })}
                      parse={parseTimeInput}
                      clamp={(next) => clampTyped(next, "stagger")}
                    />
                  </div>
                  {/*
                    The slot rows each have one of these; without it here a
                    designer could set a stagger and have no way to see it short
                    of playing the whole page. Disabled at zero, because there
                    is nothing to show.
                  */}
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="block shrink-0 pr-1">
                        <button
                          type="button"
                          aria-label="Play the stagger"
                          disabled={!config.stagger}
                          onClick={replayGroup}
                          className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
                        >
                          <PlayIcon className="size-3" />
                        </button>
                      </span>
                    </TooltipTrigger>
                    <TooltipContent>
                      {config.stagger
                        ? "Play them in order"
                        : "Set a stagger to preview it"}
                    </TooltipContent>
                  </Tooltip>
                </div>
              )}

              {SLOTS.map((slot) => (
                <SlotRow
                  key={slot}
                  slot={slot}
                  config={config}
                  isOpen={open === slot}
                  loopPlaying={loopPlaying}
                  disabledReason={disabledReason(slot, config, animatedAncestor)}
                  onToggle={() => setOpen(open === slot ? null : slot)}
                  onAdd={() => {
                    addSlot(slot, presetsForSlot(slot)[0]!.id);
                    setOpen(slot);
                  }}
                  onChange={(next) => setSlot(slot, next)}
                  onRemove={() => {
                    setSlot(slot, null);
                    setOpen(null);
                  }}
                  onReplay={() => replay(slot)}
                  onToggleLoop={toggleLoop}
                />
              ))}

              <SwitchField
                label="Replay"
                checked={config.replay}
                // E3: an exit only ever exists alongside replay, so the toggle
                // that guarantees it cannot be turned off underneath one.
                disabled={Boolean(config.out)}
                onChange={(next) => update({ replay: next })}
              />

              {offersStagger &&
                (isCollection ? (
                  <Note>Applies to every row of this repeat.</Note>
                ) : (
                  <Note>
                    Children appear one by one, this far apart. Each starts
                    before the one before it finishes.
                  </Note>
                ))}

              {animatedAncestor && (
                <Note>
                  “{animatedAncestor.name}” is animated — this plays after it
                  finishes.
                </Note>
              )}
            </>
          )}
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

const Note = ({ children }: { children: React.ReactNode }) => (
  <p className="px-2 pt-1 text-[11px] leading-snug text-muted-foreground">
    {children}
  </p>
);

/**
 * Why a slot is refused, or `null` when it is available.
 *
 * Refusing up front and saying why beats accepting the setting and quietly
 * producing something wrong — which is what both of these would do.
 */
const disabledReason = (
  slot: SlotId,
  config: AnimationConfig,
  ancestor: { name: string; hasLoop: boolean } | null,
): string | null => {
  // P2: two nested infinite transforms compound unpredictably, and cost double.
  if (slot === "loop" && ancestor?.hasLoop) {
    return `“${ancestor.name}” already loops. A loop inside a loop is unpredictable.`;
  }
  // An exit with nothing to exit from has nothing to play.
  if (slot === "out" && !config.in) {
    return "Add an entrance first — an exit needs something to leave from.";
  }
  return null;
};

const SlotRow = ({
  slot,
  config,
  isOpen,
  loopPlaying,
  disabledReason: reason,
  onToggle,
  onAdd,
  onChange,
  onRemove,
  onReplay,
  onToggleLoop,
}: {
  slot: SlotId;
  config: AnimationConfig;
  isOpen: boolean;
  loopPlaying: boolean;
  disabledReason: string | null;
  onToggle: () => void;
  onAdd: () => void;
  onChange: (config: SlotConfig) => void;
  onRemove: () => void;
  onReplay: () => void;
  onToggleLoop: () => void;
}) => {
  const value = config[slot];

  if (!value) {
    const button = (
      <Button
        variant="ghost"
        size="sm"
        className="h-7 w-full justify-between px-2 text-xs font-normal"
        disabled={Boolean(reason)}
        onClick={onAdd}
      >
        <span className="text-muted-foreground">{SLOT_LABEL[slot]}</span>
        <span className="flex items-center gap-1 text-muted-foreground">
          <PlusIcon className="size-3" />
          Add
        </span>
      </Button>
    );

    if (!reason) return button;

    return (
      <Tooltip>
        {/* A disabled button swallows pointer events, so the tooltip needs a
            wrapper to hang off — otherwise the explanation is unreachable
            precisely when it is needed. */}
        <TooltipTrigger asChild>
          <span className="block">{button}</span>
        </TooltipTrigger>
        <TooltipContent>{reason}</TooltipContent>
      </Tooltip>
    );
  }

  return (
    <div>
      <div className="flex h-7 min-w-0 items-center pr-1 hover:bg-accent">
        <button
          type="button"
          onClick={onToggle}
          className="flex min-w-0 grow items-center justify-between gap-1 px-2 text-xs"
        >
          <span className="flex shrink-0 items-center gap-1">
            {isOpen ? (
              <ChevronDownIcon className="size-3" />
            ) : (
              <ChevronRightIcon className="size-3" />
            )}
            {SLOT_LABEL[slot]}
          </span>
          <span className="truncate text-muted-foreground">
            {slotSummary(slot, value)}
          </span>
        </button>
        {/* Play and remove both live on the collapsed row, so previewing or
            dropping a slot never requires expanding it first. */}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={`Play the ${SLOT_LABEL[slot].toLowerCase()}`}
              onClick={slot === "loop" ? onToggleLoop : onReplay}
              className="shrink-0 rounded p-1 text-muted-foreground hover:text-foreground"
            >
              {slot === "loop" && loopPlaying ? (
                <PauseIcon className="size-3" />
              ) : (
                <PlayIcon className="size-3" />
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent>
            {slot === "loop"
              ? loopPlaying
                ? "Stop the loop"
                : "Run the loop on the canvas"
              : `Play the ${SLOT_LABEL[slot].toLowerCase()} once`}
          </TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={`Remove the ${SLOT_LABEL[slot].toLowerCase()}`}
              onClick={onRemove}
              className="shrink-0 rounded p-1 text-muted-foreground hover:text-foreground"
            >
              <XIcon className="size-3" />
            </button>
          </TooltipTrigger>
          <TooltipContent>
            Remove the {SLOT_LABEL[slot].toLowerCase()}
          </TooltipContent>
        </Tooltip>
      </div>

      {isOpen && (
        <SlotEditor
          slot={slot}
          config={value}
          loopPlaying={loopPlaying}
          onChange={onChange}
          onRemove={onRemove}
          onReplay={onReplay}
          onToggleLoop={onToggleLoop}
        />
      )}
    </div>
  );
};
