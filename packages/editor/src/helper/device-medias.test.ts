import { describe, expect, it } from "vitest";
import grapesjs, { type Editor } from "grapesjs";

import { HEADLESS_RENDER_OPTIONS } from "../components/Editor/constants/default-options";
import {
  DEFAULT_DEVICE_ID,
  EDITOR_DEVICES,
} from "../components/Editor/constants/devices";
import { getCurrentDeviceMedia, getDeviceMedias } from "./device-medias";

/**
 * The breakpoint list, read off the shipped viewports.
 *
 * `deviceManager` is passed explicitly because `HEADLESS_RENDER_OPTIONS` drops it
 * on purpose — the render path has no viewports. Here it is the subject.
 */
const headless = (devices = EDITOR_DEVICES): Editor =>
  grapesjs.init({
    headless: true,
    ...HEADLESS_RENDER_OPTIONS,
    deviceManager: { default: DEFAULT_DEVICE_ID, devices },
    styleManager: { custom: true, sectors: [] },
  } as never);

describe("getDeviceMedias", () => {
  it("returns one entry per breakpoint, narrowest first", () => {
    // Four viewports, three breakpoints: Responsive shares the base with Mobile.
    expect(
      getDeviceMedias(headless()).map((media) => [
        media.id,
        media.mediaText,
        media.minWidth,
      ]),
    ).toEqual([
      ["mobile", "", 0],
      ["tablet", "(min-width: 768px)", 768],
      ["laptop", "(min-width: 1024px)", 1024],
    ]);
  });

  it("keeps the lower-priority viewport when two share a breakpoint", () => {
    // Reversed, so collection order would pick Responsive if priority did not.
    // Two rows for one rule would report a value twice and offer to clear a
    // declaration the other row is still showing.
    const medias = getDeviceMedias(headless([...EDITOR_DEVICES].reverse()));

    expect(medias.map((media) => media.id)).toEqual([
      "mobile",
      "tablet",
      "laptop",
    ]);
  });

  it("builds the query from the configured condition, not a hard-coded one", () => {
    const editor = grapesjs.init({
      headless: true,
      ...HEADLESS_RENDER_OPTIONS,
      mediaCondition: "max-width",
      deviceManager: { default: DEFAULT_DEVICE_ID, devices: EDITOR_DEVICES },
      styleManager: { custom: true, sectors: [] },
    } as never);

    expect(getDeviceMedias(editor).map((m) => m.mediaText)).toEqual([
      "",
      "(max-width: 768px)",
      "(max-width: 1024px)",
    ]);
  });
});

describe("getCurrentDeviceMedia", () => {
  it("follows the selected viewport", () => {
    const editor = headless();
    editor.setDevice("tablet");

    expect(getCurrentDeviceMedia(editor)?.id).toBe("tablet");
  });

  it("resolves Responsive onto the base breakpoint it writes", () => {
    // Responsive is not in the list at all. Answering `undefined` here would
    // leave the fluid viewport with no current breakpoint, and every property
    // would report its own base value as belonging to somewhere else.
    const editor = headless();
    editor.setDevice("responsive");

    expect(getCurrentDeviceMedia(editor)?.id).toBe("mobile");
  });
});
