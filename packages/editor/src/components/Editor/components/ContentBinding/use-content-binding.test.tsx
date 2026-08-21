// @vitest-environment jsdom
import "../../../../test/dom";

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import grapesjs, { type Editor } from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../../constants/default-options";

/**
 * How many renders count as "settled".
 *
 * The probe **throws** past this rather than merely asserting afterwards, and that
 * is deliberate: an unbounded effect loop makes `render()` never return, so a test
 * that checks a counter at the end just hangs the suite (measured: it did, until
 * the 2-minute timeout). Throwing unwinds React and turns the symptom into a
 * failure with a message.
 */
const SETTLED = 12;

/**
 * ⚠️ **A regression here manifests as a hang, not a failure.** An unbounded effect
 * loop means `render()` never returns, so neither the counter assertion nor the
 * throwing guard is ever reached — measured twice at 90s and 120s before the fix,
 * against a harness that passes in ~1s. The throw is still worth having for the
 * *bounded-but-too-many* case, and CI's per-file timeout is what catches the
 * unbounded one. Do not "improve" this by raising `SETTLED`.
 */

/**
 * The hook the whole binding UI hangs off, and the render loop it shipped with.
 *
 * `@grapesjs/react`'s `useEditor` reads a React context that only the real editor
 * provider supplies, and standing that up under jsdom is not possible (the canvas
 * is an iframe that never loads). Stubbing the one hook is both smaller and more
 * honest than a fake provider: what is under test is this module's *dependency
 * wiring*, not GrapesJS.
 */
let editor: Editor;
vi.mock("@grapesjs/react", () => ({ useEditor: () => editor }));

const { useContentBinding } = await import("./use-content-binding");

const open = (): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    styleManager: { custom: true, sectors: [] },
    projectData: {
      dataSources: [
        {
          id: "content",
          records: [
            { id: "values", brideName: "Ayu", eventDate: "2027-01-17" },
          ],
          schema: {
            brideName: { type: "string", control: "text", label: "Bride" },
            eventDate: { type: "date", control: "datetime", label: "Date" },
          },
        },
      ],
      pages: [{ frames: [{ component: { type: "wrapper" } }] }],
    },
  } as never);

afterEach(cleanup);

describe("useContentBinding", () => {
  /**
   * ⚠️ **The regression this file exists for.**
   *
   * `readBound` is a `useCallback`; the subscribing effect depends on it. When
   * `contentFields` and `repeats` were added to `readBound`'s deps, the effect's
   * own `sync()` began setting both — to a **fresh array every call**, because
   * `editorContentFields` and `collectEnclosingRepeats` each build a new one. So
   * every sync minted a new `readBound`, which re-armed the effect, which synced
   * again, without bound.
   *
   * `TraitPropertyField` calls this hook unconditionally, once per rendered trait
   * row, so selecting any component started three to seven copies of it.
   *
   * A render *count* is the assertion, because that is the symptom: React either
   * throws "Maximum update depth exceeded" or spins. A settled hook renders a
   * small, bounded number of times.
   */
  it("settles instead of re-arming its own effect", () => {
    editor = open();
    const [component] = editor.Pages.getSelected()!
      .getMainComponent()
      .append({ tagName: "p", type: "text" } as never);
    editor.select(component!);

    let renders = 0;
    const Probe = () => {
      renders += 1;
      useContentBinding("content");
      // ⚠️ After the hook, never before. Throwing first changes the hook count
      // between renders, which React cannot unwind — the probe then hangs instead
      // of failing, which is what happened the first time this was written.
      if (renders > SETTLED)
        throw new Error(`did not settle: ${renders} renders`);
      return null;
    };

    expect(() => render(<Probe />)).not.toThrow();
    expect(renders).toBeLessThanOrEqual(SETTLED);
  });

  it("settles for a trait that is not bindable at all", () => {
    // The common case: most trait rows are `title`, `alt`, `target`. They must not
    // pay for the binding machinery, let alone loop in it.
    editor = open();
    const [component] = editor.Pages.getSelected()!
      .getMainComponent()
      .append({ tagName: "p", type: "text" } as never);
    editor.select(component!);

    let renders = 0;
    const Probe = () => {
      renders += 1;
      useContentBinding("title");
      if (renders > SETTLED)
        throw new Error(`did not settle: ${renders} renders`);
      return null;
    };

    expect(() => render(<Probe />)).not.toThrow();
    expect(renders).toBeLessThanOrEqual(SETTLED);
  });

  it("still reports the bound field's control, which is why the deps were added", () => {
    // The fix must not lose what the loop was introduced to deliver: the format
    // picker needs the *bound field's* declared control, and it has to be there on
    // the first settled render rather than one render late.
    editor = open();
    const [component] = editor.Pages.getSelected()!
      .getMainComponent()
      .append({
        tagName: "p",
        type: "text",
        editable: false,
        content: {
          type: "data-variable",
          path: "content.values.eventDate",
          defaultValue: "",
          srgFormat: { kind: "date", pattern: "DD", locale: "id" },
        },
      } as never);
    editor.select(component!);

    let last: ReturnType<typeof useContentBinding> | undefined;
    const Probe = () => {
      last = useContentBinding("content");
      return null;
    };

    render(<Probe />);

    expect(last?.bound?.path).toBe("content.values.eventDate");
    expect(last?.bound?.control).toBe("datetime");
    expect(last?.bound?.format?.pattern).toBe("DD");
  });
});
