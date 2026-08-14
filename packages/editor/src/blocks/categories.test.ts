import { describe, expect, it } from "vitest";
import {
  BLOCK_CATEGORIES,
  BLOCK_CATEGORY_BASIC,
  BLOCK_CATEGORY_CONTENT,
  BLOCK_CATEGORY_LAYOUT,
  BLOCK_CATEGORY_SECTIONS,
  blockCategoryOrder,
  JIT_CATEGORY_ID,
} from "./categories";

/**
 * These assertions look almost too cheap to write, and that is the point: the
 * failure they guard against is silent.
 *
 * `BlockManager.initCategory` registers a category through a Backbone `add` with
 * `merge: false`, so **the first registration of an id wins** and every later one
 * is dropped without a warning. A duplicate id here, or an inline re-declaration
 * in some plugin file, would therefore not throw — it would just quietly render
 * under somebody else's label, in somebody else's position.
 */
describe("block categories", () => {
  it("has a distinct id per category", () => {
    const ids = BLOCK_CATEGORIES.map((category) => category.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("never collides with the just-in-time drag category", () => {
    const ids = BLOCK_CATEGORIES.map((category) => category.id as string);
    expect(ids).not.toContain(JIT_CATEGORY_ID);
  });

  it("orders strictly increasing, so the panel sort is total", () => {
    const orders = BLOCK_CATEGORIES.map((category) => category.order);
    const sorted = [...orders].sort((a, b) => a - b);
    expect(orders).toEqual(sorted);
    expect(new Set(orders).size).toBe(orders.length);
  });

  it("reads Layout, Basic, Invitation sections, Content", () => {
    expect(BLOCK_CATEGORIES.map((category) => category.label)).toEqual([
      "Layout",
      "Basic",
      "Invitation sections",
      "Content",
    ]);
  });

  it("collapses only the runtime category", () => {
    expect(BLOCK_CATEGORY_LAYOUT.open).toBe(true);
    expect(BLOCK_CATEGORY_BASIC.open).toBe(true);
    expect(BLOCK_CATEGORY_SECTIONS.open).toBe(true);
    // Unbounded and per-project — it must not be able to bury the rest.
    expect(BLOCK_CATEGORY_CONTENT.open).toBe(false);
  });

  describe("blockCategoryOrder", () => {
    it("passes a number through", () => {
      expect(blockCategoryOrder(20)).toBe(20);
    });

    it("parses the string form GrapesJS also permits", () => {
      expect(blockCategoryOrder("30")).toBe(30);
    });

    it("sinks an undeclared category rather than letting it jump the queue", () => {
      // A block registered with a bare string category carries no `order`. Sorting
      // it as 0 would put it above Layout.
      expect(blockCategoryOrder(undefined)).toBe(Number.MAX_SAFE_INTEGER);
      expect(blockCategoryOrder("not a number")).toBe(Number.MAX_SAFE_INTEGER);
    });
  });
});
