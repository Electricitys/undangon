import type { Device, Editor } from "grapesjs";

/**
 * One breakpoint, in the form the CSS layer actually keys on.
 *
 * The distinction from a `Device` is the point: two devices can share one
 * breakpoint (see `getDeviceMedias`), and every consumer here cares about the
 * media query, not the viewport chrome around it.
 */
export interface DeviceMedia {
  /** The device id, in the form `editor.setDevice` takes. */
  id: string;
  name: string;
  /** `""` for the base breakpoint. */
  widthMedia: string;
  /** What `Css.getIdRule({ mediaText })` wants: `""`, or `(min-width: 768px)`. */
  mediaText: string;
  /**
   * Sort key, `0` for base. Its only job is to make "narrower" and "wider"
   * answerable — which is what tells you a value you are editing is masked
   * further up the cascade.
   */
  minWidth: number;
}

/**
 * Every breakpoint the project can write, narrowest first.
 *
 * Mirrors `EditorModel.getCurrentMedia`'s formula rather than calling it,
 * because callers need *all* of them and it returns only the current one.
 *
 * ## Deduped by `widthMedia`, not by device id
 *
 * `constants/devices.ts` ships four viewports but only **three** breakpoints:
 * Mobile and Responsive both carry `widthMedia: ""` on purpose (the phone design
 * is the unconditional base, and a rule written while dragging the fluid frame
 * has to land there too — see ADR 0023). They resolve to the same CssRule, so
 * counting them separately would report one value twice and offer to clear a
 * declaration from a rule that another row is still showing.
 *
 * The survivor is chosen by `priority` rather than by collection order, so the
 * answer does not depend on how `DeviceManager` happens to hold its models —
 * for the shipped list that keeps `mobile` (1) over `responsive` (4).
 */
export const getDeviceMedias = (editor: Editor): DeviceMedia[] => {
  const condition = editor.getConfig().mediaCondition ?? "min-width";

  const widthOf = (widthMedia: string) => parseFloat(widthMedia) || 0;
  const priorityOf = (device: Device) =>
    Number(device.get("priority") ?? Number.MAX_SAFE_INTEGER);

  const seen = new Set<string>();

  return editor.Devices.getDevices()
    .slice()
    .sort(
      (a, b) =>
        widthOf(a.getWidthMedia()) - widthOf(b.getWidthMedia()) ||
        priorityOf(a) - priorityOf(b),
    )
    .filter((device) => {
      const widthMedia = device.getWidthMedia() || "";
      if (seen.has(widthMedia)) return false;
      seen.add(widthMedia);
      return true;
    })
    .map((device) => {
      const widthMedia = device.getWidthMedia() || "";
      return {
        id: String(device.id),
        name: device.getName() ?? String(device.id),
        widthMedia,
        mediaText: widthMedia ? `(${condition}: ${widthMedia})` : "",
        minWidth: widthOf(widthMedia),
      };
    });
};

/**
 * The breakpoint the canvas is currently on, matched by `widthMedia` so that
 * Responsive resolves to the base entry rather than to nothing.
 */
export const getCurrentDeviceMedia = (
  editor: Editor,
  medias = getDeviceMedias(editor),
): DeviceMedia | undefined => {
  const widthMedia = editor.Devices.getSelected()?.getWidthMedia() || "";
  return medias.find((media) => media.widthMedia === widthMedia);
};
