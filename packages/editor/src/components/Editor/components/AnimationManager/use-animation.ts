import { useCallback, useEffect, useRef, useState } from "react";
import { useEditor } from "@grapesjs/react";
import type { Component } from "grapesjs";
import {
  EMPTY_ANIMATION,
  findPreset,
  hasAnimation,
  readAnimation,
  slotDefaults,
  writeAnimation,
  type AnimationConfig,
  type SlotConfig,
  type SlotId,
} from "../../../../animation";
import { canStagger } from "../../../../animation/stagger";
import {
  ANIM_CLEAR_COMMAND,
  ANIM_REPLAY_COMMAND,
  ANIM_REPLAY_GROUP_COMMAND,
} from "../../../../plugins/Animation";

/** How long to sit still before replaying, while a slider is being dragged. */
const REPLAY_DEBOUNCE_MS = 250;

/** GrapesJS types do not admit the collection types this panel needs to spot. */
const COLLECTION_TYPES = ["data-collection", "srg-comp-repeat-1"];

export type AnimationController = {
  /** `null` when nothing is selected. */
  component: Component | null;
  config: AnimationConfig;
  /** Whether the selection is a repeat, so the panel can offer stagger. */
  isCollection: boolean;
  /** Whether the stagger control is worth showing — see the controller. */
  offersStagger: boolean;
  /** Previews the container's whole staggered group. */
  replayGroup: () => void;
  /**
   * The nearest ancestor that already animates, if any. Drives the panel's
   * "this plays after it finishes" note and the disabled Loop slot (rule P2).
   */
  animatedAncestor: { name: string; hasLoop: boolean } | null;
  update: (patch: Partial<AnimationConfig>) => void;
  setSlot: (slot: SlotId, value: SlotConfig | null) => void;
  addSlot: (slot: SlotId, preset: string) => void;
  /** Play one slot on the canvas. A loop keeps running until `stopLoop`. */
  replay: (slot: SlotId) => void;
  /** Whether the loop is currently running on the canvas. */
  loopPlaying: boolean;
  toggleLoop: () => void;
};

const nameOf = (component: Component): string =>
  (component.get("name") as string) ||
  (component.get("custom-name") as string) ||
  component.getName?.() ||
  "the parent";

/**
 * Reads and writes the selected component's animation.
 *
 * ## Why it subscribes to two events and not one
 *
 * `component:selected` is the obvious one. `component:update:attributes` is
 * here because the panel is not the only writer — an undo, a paste, or a second
 * panel can change the same attributes, and a stale panel would happily write
 * its own copy back over them on the next keystroke.
 *
 * ## Why the replay is debounced but the write is not
 *
 * The write has to be immediate or the model and the panel disagree for the
 * length of the debounce, which is exactly when the designer might hit undo.
 * The replay is what has to wait: restarting an animation on every pixel of a
 * slider drag is unreadable, and it fights the drag for frames.
 */
export const useAnimation = (): AnimationController => {
  const editor = useEditor();
  const [component, setComponent] = useState<Component | null>(
    () => (editor.getSelected() as Component | undefined) ?? null,
  );
  const [config, setConfig] = useState<AnimationConfig>(EMPTY_ANIMATION);
  const [loopPlaying, setLoopPlaying] = useState(false);
  const replayTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sync = useCallback((target: Component | null) => {
    setComponent(target);
    setConfig(target ? readAnimation(target) : EMPTY_ANIMATION);
    // The plugin clears the canvas on every selection change, so a loop that
    // was running belongs to the element we just left.
    setLoopPlaying(false);
  }, []);

  useEffect(() => {
    const onSelect = () =>
      sync((editor.getSelected() as Component | undefined) ?? null);
    const onDeselect = () => sync(null);
    const onAttributes = (changed: Component) => {
      if (changed === editor.getSelected()) sync(changed);
    };

    editor.on("component:selected", onSelect);
    editor.on("component:deselected", onDeselect);
    editor.on("component:update:attributes", onAttributes);
    onSelect();

    return () => {
      editor.off("component:selected", onSelect);
      editor.off("component:deselected", onDeselect);
      editor.off("component:update:attributes", onAttributes);
      if (replayTimer.current) clearTimeout(replayTimer.current);
    };
  }, [editor, sync]);

  const replay = useCallback(
    (slot: SlotId) => {
      if (!component) return;
      editor.runCommand(ANIM_REPLAY_COMMAND, { component, slot });
      if (slot === "loop") setLoopPlaying(true);
    },
    [component, editor],
  );

  const toggleLoop = useCallback(() => {
    if (!component) return;
    if (loopPlaying) {
      editor.runCommand(ANIM_CLEAR_COMMAND, { component });
      setLoopPlaying(false);
      return;
    }
    editor.runCommand(ANIM_REPLAY_COMMAND, { component, slot: "loop" });
    setLoopPlaying(true);
  }, [component, editor, loopPlaying]);

  /**
   * `slot` is which lifecycle the edit belongs to, so the canvas plays *that*
   * one back. Replaying the entrance after a loop-speed change would show the
   * designer the wrong animation and, worse, silently stop the loop they were
   * tuning.
   */
  const commit = useCallback(
    (next: AnimationConfig, slot: SlotId | null) => {
      if (!component) return;
      writeAnimation(component, next);
      setConfig(next);

      if (replayTimer.current) clearTimeout(replayTimer.current);
      if (!slot || !next[slot]) return;

      replayTimer.current = setTimeout(() => {
        editor.runCommand(ANIM_REPLAY_COMMAND, { component, slot });
        if (slot === "loop") setLoopPlaying(true);
      }, REPLAY_DEBOUNCE_MS);
    },
    [component, editor],
  );

  const update = useCallback(
    (patch: Partial<AnimationConfig>) =>
      // A trigger or replay change alters no animation, so nothing plays back.
      commit({ ...config, ...patch }, null),
    [commit, config],
  );

  const setSlot = useCallback(
    (slot: SlotId, value: SlotConfig | null) => {
      const next = { ...config, [slot]: value } as AnimationConfig;
      // E3: an exit with no replay strands the element off-screen, faded out,
      // for a guest who scrolls back. Turning one on turns the other on.
      if (slot === "out" && value) next.replay = true;

      if (slot === "loop" && !value && component) {
        editor.runCommand(ANIM_CLEAR_COMMAND, { component });
        setLoopPlaying(false);
      }
      commit(next, value ? slot : null);
    },
    [commit, component, config, editor],
  );

  const addSlot = useCallback(
    (slot: SlotId, preset: string) => {
      if (!findPreset(slot, preset)) return;
      setSlot(slot, slotDefaults(slot, preset));
    },
    [setSlot],
  );

  const ancestor = animatedAncestorOf(component);

  const isCollection = COLLECTION_TYPES.includes(
    (component?.get("type") as string) ?? "",
  );

  /**
   * Whether a stagger control would do anything here.
   *
   * A repeat always qualifies — its rows are generated, so the count is not
   * knowable from the canvas and the answer is structural. Anything else has to
   * actually contain two or more animated descendants it would own, which is the
   * runtime's own membership rule (`animation/stagger.ts`).
   *
   * ⚠️ Also true whenever a stagger is already set, whatever the current count.
   * A container whose children were removed must not hide the control that is
   * still writing an attribute — that is how a value becomes unreachable.
   */
  const el = component?.getEl?.() as Element | undefined;
  const offersStagger =
    isCollection ||
    config.stagger !== null ||
    (!!el && canStagger(el));

  /**
   * Preview the whole staggered group.
   *
   * Not debounced like `replay`: this is a button press rather than the tail of
   * a slider drag, and a group replay is the expensive one — deferring it would
   * make the button feel broken.
   */
  const replayGroup = useCallback(() => {
    if (!component) return;
    editor.runCommand(ANIM_REPLAY_GROUP_COMMAND, { component });
  }, [editor, component]);

  return {
    component,
    config,
    isCollection,
    offersStagger,
    replayGroup,
    animatedAncestor: ancestor,
    update,
    setSlot,
    addSlot,
    replay,
    loopPlaying,
    toggleLoop,
  };
};

/**
 * The nearest ancestor that already animates.
 *
 * Two rules depend on it. P1: a child of an animating parent waits, so the panel
 * says so rather than leaving the designer to wonder why their 0ms delay is not
 * 0ms. P2: two nested infinite loops compound into something unpredictable and
 * expensive, so the descendant's Loop slot is refused outright.
 */
const animatedAncestorOf = (
  component: Component | null,
): { name: string; hasLoop: boolean } | null => {
  let node = component?.parent();

  while (node) {
    const config = readAnimation(node);
    if (hasAnimation(config)) {
      return { name: nameOf(node), hasLoop: Boolean(config.loop) };
    }
    node = node.parent();
  }

  return null;
};
