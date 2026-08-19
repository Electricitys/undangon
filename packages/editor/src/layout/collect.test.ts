import { describe, expect, it } from "vitest";
import { collectLayoutAssets } from "./collect";
import { decodeFrameOpts, encodeFrameOpts, safeColor, safeUrl } from "./vocabulary";

const framed = (attrs = "") =>
  `<div id="wrapper" data-srg-layout="frame"${attrs ? ` ${attrs}` : ""}><section>hi</section></div>`;

describe("collectLayoutAssets", () => {
  /**
   * The property that makes this feature free for every page that does not use
   * it — see the docblock in `collect.ts`.
   */
  it("returns null for a responsive page", () => {
    expect(collectLayoutAssets(`<div id="wrapper"><p>hi</p></div>`)).toBeNull();
    expect(
      collectLayoutAssets(`<div data-srg-layout="responsive"><p>hi</p></div>`),
    ).toBeNull();
  });

  it("emits a backdrop and a column at the defaults", () => {
    const assets = collectLayoutAssets(framed());
    expect(assets).not.toBeNull();
    expect(assets!.backdrop).toContain("srg-frame-backdrop");
    expect(assets!.css).toContain("@media (min-width: 768px)");
    expect(assets!.css).toContain("width: min(100%, 430px)");
    expect(assets!.css).toContain("contain: paint");
  });

  it("reads the options off the wrapper", () => {
    const assets = collectLayoutAssets(framed(`data-srg-frame="w:390,radius:24"`));
    expect(assets!.css).toContain("width: min(100%, 390px)");
    expect(assets!.css).toContain("border-radius: 24px");
  });

  it("layers the dim above the image so both are blurred together", () => {
    const assets = collectLayoutAssets(
      framed(`data-srg-frame="blur:20,dim:40" data-srg-frame-image="/bg.webp"`),
    );
    expect(assets!.css).toContain('url("/bg.webp")');
    expect(assets!.css).toMatch(/linear-gradient\(rgb\(0 0 0 \/ 0\.4\)/);
    expect(assets!.css).toContain("filter: blur(20px)");
  });

  /**
   * The values come from project data, which a marketplace block or a generator
   * can write, and they are concatenated into a `<style>` on a public page.
   */
  it("refuses a colour or url that could break out of its declaration", () => {
    const assets = collectLayoutAssets(
      framed(
        `data-srg-frame-color="red; } body { display: none" data-srg-frame-image="/a.png?x=1) ; }"`,
      ),
    );
    expect(assets!.css).not.toContain("display: none");
    expect(assets!.css).not.toContain("background-image");
    expect(assets!.css).toContain("background-color: #111114");
  });

  it("does not read attributes off a sibling element", () => {
    const html =
      `<div data-srg-frame-color="#ff0000"></div>` + framed();
    expect(collectLayoutAssets(html)!.css).toContain("background-color: #111114");
  });
});

describe("frame options", () => {
  it("round-trips and writes only non-defaults", () => {
    expect(encodeFrameOpts({})).toBe("");
    expect(encodeFrameOpts({ w: 390, dim: 30 })).toBe("w:390,dim:30");
    expect(decodeFrameOpts("w:390,dim:30")).toMatchObject({ w: 390, dim: 30 });
  });

  it("clamps and falls back rather than throwing", () => {
    expect(decodeFrameOpts("w:99999")).toMatchObject({ w: 720 });
    expect(decodeFrameOpts("w:")).toMatchObject({ w: 430 });
    expect(decodeFrameOpts("nonsense")).toMatchObject({ w: 430, blur: 0 });
    expect(decodeFrameOpts(null)).toMatchObject({ w: 430 });
  });

  it("allows the colour and url shapes the controls produce", () => {
    expect(safeColor("#fff")).toBe("#fff");
    expect(safeColor("rgb(0 0 0 / 50%)")).toBe("rgb(0 0 0 / 50%)");
    expect(safeColor("rebeccapurple")).toBe("rebeccapurple");
    expect(safeColor("url(x)")).toBeNull();

    expect(safeUrl("/uploads/a.webp")).toBe("/uploads/a.webp");
    expect(safeUrl("https://cdn.example.com/a.webp")).toBe(
      "https://cdn.example.com/a.webp",
    );
    expect(safeUrl("//evil.example.com/a.webp")).toBeNull();
    expect(safeUrl("javascript:alert(1)")).toBeNull();
    expect(safeUrl('data:image/svg+xml,<svg/>')).toBeNull();
  });
});
