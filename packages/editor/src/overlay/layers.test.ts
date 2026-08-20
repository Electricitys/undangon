import { describe, expect, it } from "vitest";
import { buildLoaderCss } from "../loader/loader-css";
import { gallerySection } from "../plugins/Gallery/definitions";
import { COVER_Z_CLASS, LIGHTBOX_Z_CLASS, OVERLAY_Z } from "./layers";

describe("overlay layering", () => {
  /**
   * The order itself, stated once as an assertion so a future edit to any single
   * number has to argue with this line rather than with three files.
   */
  it("stacks the splash over the cover over the lightbox", () => {
    expect(OVERLAY_Z.loader).toBeGreaterThan(OVERLAY_Z.cover);
    expect(OVERLAY_Z.cover).toBeGreaterThan(OVERLAY_Z.lightbox);
  });

  /**
   * The whole reason the class strings are declared beside the numbers: Tailwind
   * scans source text, so `z-${OVERLAY_Z.cover}` compiles to nothing and the two
   * halves can only be kept in step by checking them.
   */
  it("keeps the Tailwind literals in step with the numbers", () => {
    expect(COVER_Z_CLASS).toBe(`z-${OVERLAY_Z.cover}`);
    expect(LIGHTBOX_Z_CLASS).toBe(`z-${OVERLAY_Z.lightbox}`);
  });

  it("pins the loading screen at its own token", () => {
    expect(buildLoaderCss()).toContain(`z-index: ${OVERLAY_Z.loader}`);
  });

  /**
   * Read out of the real section rather than out of a hand-copied class list:
   * the lightbox builder is module-private, and the thing that matters is what
   * a dropped gallery actually carries.
   */
  it("puts the lightbox on its token and not on the cover's", () => {
    const section = JSON.stringify(gallerySection());
    expect(section).toContain(LIGHTBOX_Z_CLASS);
    expect(section).not.toContain(COVER_Z_CLASS);
  });

  /**
   * The cascade half of the same change. These three were duplicated from the
   * overlay's own `flex items-center justify-center` classes, and because this
   * sheet lands after the project's CSS in one unlayered `<style>` they silently
   * overruled the designer. See the docblock in `loader-css.ts`.
   */
  it("leaves the splash's own layout to the designer", () => {
    const css = buildLoaderCss();
    expect(css).not.toContain("display: flex");
    expect(css).not.toContain("align-items:");
    expect(css).not.toContain("justify-content:");
  });
});
