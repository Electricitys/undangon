import { FC, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useEditor } from "@grapesjs/react";

import { getSnapFrame, SNAP_GUIDES_EVENT } from "./store";

/**
 * The guide lines and distance labels, drawn over the canvas.
 *
 * ## Where it renders, and why that needs no coordinate maths
 *
 * `Canvas.getGlobalToolsEl()` — the **global** tools layer, not the per-selection
 * one `SelectionHandle` uses. GrapesJS keeps it in canvas space, which is the same
 * space `getElementPos` reports guides in, so every number is used exactly as it
 * arrives. Its own guide container lives here too, which is the strongest evidence
 * this is the right layer.
 *
 * ## Initial state is a reader
 *
 * `Layout` rebuilds `renderToCanvas` from a `useMemo` keyed on the editor context
 * value, which changes on **every selection** — and a drag begins by selecting. So
 * this component is unmounted and remounted mid-gesture, and `useState(() =>
 * getSnapFrame(editor))` is what lets a remounted instance arrive late and still be
 * correct. That is also why the frame lives in a `WeakMap` rather than in state.
 *
 * ## Paint only, and `z-index` below 40
 *
 * `overlay/layers.ts` owns the 40/50/60 band for the lightbox, the cover and the
 * splash. Guides are `pointer-events: none` throughout: a rule the cursor can catch
 * would break the very drag it is describing.
 */
export const SnapGuides: FC = () => {
  const editor = useEditor();
  const [frame, setFrame] = useState(() => getSnapFrame(editor));

  useEffect(() => {
    const refresh = () => setFrame(getSnapFrame(editor));
    refresh();
    editor.on(SNAP_GUIDES_EVENT, refresh);
    return () => {
      editor.off(SNAP_GUIDES_EVENT, refresh);
    };
  }, [editor]);

  const tools = (() => {
    try {
      return editor.Canvas.getGlobalToolsEl();
    } catch {
      return undefined;
    }
  })();

  if (!tools) return null;
  if (!frame.lines.length && !frame.distances.length) return null;

  return createPortal(
    <div
      data-snap-guides=""
      className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
    >
      {frame.lines.map((line) => (
        <div
          key={`l:${line.axis}:${Math.round(line.at)}`}
          data-snap-line={line.centre ? "centre" : "edge"}
          className={
            line.centre
              ? "absolute bg-fuchsia-500/90"
              : "absolute bg-fuchsia-500"
          }
          style={
            line.axis === "x"
              ? {
                  left: line.at,
                  top: line.from,
                  height: Math.max(1, line.to - line.from),
                  // Hairline, and pulled back half a pixel so the rule sits *on*
                  // the edge it describes rather than beside it.
                  width: 1,
                  marginLeft: -0.5,
                }
              : {
                  top: line.at,
                  left: line.from,
                  width: Math.max(1, line.to - line.from),
                  height: 1,
                  marginTop: -0.5,
                }
          }
        />
      ))}

      {frame.distances.map((distance, index) => (
        <div
          key={`d:${distance.axis}:${index}`}
          data-snap-distance=""
          className="absolute bg-fuchsia-500/70"
          style={
            distance.axis === "x"
              ? {
                  left: distance.posFirst,
                  top: distance.posSecond,
                  height: distance.size,
                  width: 1,
                  marginLeft: -0.5,
                }
              : {
                  top: distance.posFirst,
                  left: distance.posSecond,
                  width: distance.size,
                  height: 1,
                  marginTop: -0.5,
                }
          }
        >
          {/*
            Centred with an explicit transform rather than by flex alignment: an
            absolutely-positioned child takes its static position from the flex
            container's alignment, which is a browser-dependent corner of the spec
            and not something a 1px-wide bar should rest on.
          */}
          <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-xs bg-fuchsia-500 px-1 py-px text-[10px] leading-none font-medium text-white whitespace-nowrap">
            {distance.label}px
          </span>
        </div>
      ))}
    </div>,
    tools,
  );
};
