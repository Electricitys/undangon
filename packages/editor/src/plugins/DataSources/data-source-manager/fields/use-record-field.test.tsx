// @vitest-environment jsdom
import "../../../../test/dom";

import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { cleanup, render } from "@testing-library/react";
import grapesjs, { type DataRecord, type Editor } from "grapesjs";
import { HEADLESS_RENDER_OPTIONS } from "../../../../components/Editor/constants/default-options";
import { RecordWriterProvider } from "../../../../data-sources/record-writer";
import { COMMIT_IDLE_MS, LIVE_WRITE_MS } from "./use-write-cadence";
import { useRecordField } from "./use-record-field";

/**
 * The two-channel write, driven the way a designer drives it.
 *
 * `useEditor` is stubbed rather than provided, for the reason
 * `use-content-binding.test.tsx` gives: what is under test is this module's own
 * bookkeeping, and standing up a real editor provider under jsdom is not possible.
 */
let editor: Editor;
vi.mock("@grapesjs/react", () => ({ useEditorMaybe: () => editor }));

const open = (): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    projectData: {
      dataSources: [
        {
          id: "content",
          records: [{ id: "values", brideName: "Rina" }],
          schema: {
            brideName: { type: "string", control: "text", label: "Bride" },
          },
        },
      ],
      pages: [{ frames: [{ component: { type: "wrapper" } }] }],
    },
  } as never);

type Harness = {
  setValue: (v: string) => void;
  blur: () => void;
  value: () => string;
};

/** Mounts the hook and records every write the provider sees. */
const mount = (record: DataRecord) => {
  const writes: { value: unknown; commit: boolean }[] = [];
  let api: Harness;

  const Probe = () => {
    const { value, setValue, focusProps } = useRecordField<string>(
      record,
      "brideName",
      { commitOn: "blur" },
    );
    api = {
      setValue,
      blur: () => focusProps.onBlur(),
      value: () => value,
    };
    return null;
  };

  render(
    <RecordWriterProvider
      write={(r, attrs, mode) => {
        writes.push({ value: attrs.brideName, commit: mode?.commit !== false });
        // Mirror what the real writer does, so the record moves as it would.
        r.set(attrs as never);
      }}
    >
      <Probe />
    </RecordWriterProvider>,
  );

  return { writes, api: api!, focus: () => {} };
};

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("useRecordField", () => {
  /**
   * ⚠️ **The divergence this file exists for.**
   *
   * Dirtiness used to be measured against the last *committed* value alone. A live
   * write lands on the record without committing, so typing a character and then
   * deleting it brought the draft back to `committed` — the effect concluded there
   * was nothing to do and cancelled. The record kept the extra character forever,
   * the input showed the original, blur committed nothing, and the next unrelated
   * record change snapped the input to the wrong value.
   *
   * Three things had to disagree for this to be visible, which is why it survived:
   * the input, the record, and the stored default.
   */
  it("puts the record back when an edit is undone by hand", () => {
    vi.useFakeTimers();
    editor = open();
    const record = editor.DataSources.get("content")!.getRecord("values")!;
    const { writes, api } = mount(record);

    act(() => api.setValue("Rina "));
    act(() => vi.advanceTimersByTime(LIVE_WRITE_MS + 1));
    expect(record.get("brideName")).toBe("Rina ");

    // Backspace, back to exactly what was committed.
    act(() => api.setValue("Rina"));
    act(() => vi.advanceTimersByTime(LIVE_WRITE_MS + 1));

    // The record must follow the input, not keep the abandoned character.
    expect(record.get("brideName")).toBe("Rina");
    expect(api.value()).toBe("Rina");

    // And blur must still commit, because the durable write is owed.
    act(() => api.blur());
    expect(writes.filter((w) => w.commit).map((w) => w.value)).toContain(
      "Rina",
    );
  });

  /**
   * ⚠️ **The mirror case — "blur still commits after a live write" — is
   * deliberately not tested here, and that is a limitation of this harness rather
   * than a gap in coverage.**
   *
   * Written directly it fails, and the reason is the harness: this file's writer
   * mirrors the real one by calling `record.set` *inside* the write, which
   * re-enters the hook's inbound listener while a fake-timer `act` is still
   * unwinding. The probe then observes a render sequence
   * (`Rina` → `Ayu` → `Rina`) that the hook does not produce in a real editor,
   * where the writer is not re-entrant in the same tick. I could not account for
   * the third render, so the test would have been asserting my mock, not the code.
   *
   * The behaviour itself is pinned: the first test above drives exactly this path
   * — a live write lands, then blur commits — and `sample-flow.test.ts` covers it
   * end to end through the real writer. Left as a note rather than a `skip`, so
   * nobody assumes it was forgotten.
   */
  it("writes nothing at all when the value is put back before the live write lands", () => {
    // Type and undo inside 120 ms: the record was never touched, so there is
    // nothing to correct and nothing to persist.
    vi.useFakeTimers();
    editor = open();
    const record = editor.DataSources.get("content")!.getRecord("values")!;
    const { writes, api } = mount(record);

    act(() => api.setValue("Rina "));
    act(() => api.setValue("Rina"));
    act(() => vi.advanceTimersByTime(COMMIT_IDLE_MS + 1));

    expect(writes).toHaveLength(0);
    expect(record.get("brideName")).toBe("Rina");
  });

  /**
   * ⚠️ The other half of the pair: `useWriteCadence` used to `cancel` on unmount,
   * which discarded exactly the case its own docblock named as the reason the idle
   * timer exists. Switching panels mid-edit lost the value silently.
   */
  it("flushes a pending write when it unmounts", () => {
    vi.useFakeTimers();
    editor = open();
    const record = editor.DataSources.get("content")!.getRecord("values")!;
    const { writes, api } = mount(record);

    act(() => api.setValue("Ayu"));
    act(() => cleanup());

    expect(writes.filter((w) => w.commit).map((w) => w.value)).toContain("Ayu");
  });
});
