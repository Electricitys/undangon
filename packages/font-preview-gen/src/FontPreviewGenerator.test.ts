import { promises as fs, existsSync } from "node:fs";
import { createCanvas, registerFont } from "canvas";
import fontGen, { FontPreviewGenerator } from "./FontPreviewGenerator";

// ============================================================================
// 1. Setup Jest Mocks
// ============================================================================

jest.mock("canvas", () => ({
  registerFont: jest.fn(),
  createCanvas: jest.fn(() => ({
    getContext: jest.fn(() => ({
      fillStyle: "",
      font: "",
      textAlign: "",
      textBaseline: "",
      fillRect: jest.fn(),
      fillText: jest.fn(),
    })),
    width: 800,
    height: 200,
    toBuffer: jest.fn(() => Buffer.from("mock-image-buffer")),
  })),
}));

jest.mock("node:fs", () => ({
  promises: {
    writeFile: jest.fn().mockResolvedValue(undefined),
    unlink: jest.fn().mockResolvedValue(undefined),
  },
  existsSync: jest.fn(),
}));

// ============================================================================
// 2. Test Suite
// ============================================================================

describe("FontPreviewGenerator", () => {
  let originalFetch: typeof fetch;

  beforeAll(() => {
    originalFetch = global.fetch;
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn();
  });

  describe("Validation", () => {
    it("should throw an error if input is missing", async () => {
      await expect(fontGen.generate("", "Hello")).rejects.toThrow(
        "Both 'input' and 'text' are required.",
      );
    });

    it("should throw an error if text is missing", async () => {
      await expect(fontGen.generate("Roboto", "")).rejects.toThrow(
        "Both 'input' and 'text' are required.",
      );
    });
  });

  describe("Input Resolvers", () => {
    it("should process a Raw Buffer correctly", async () => {
      (existsSync as jest.Mock).mockReturnValue(true);

      const mockBuffer = Buffer.from("mock-font-data");
      const result = await fontGen.generate(mockBuffer, "Test");

      expect(fs.writeFile).toHaveBeenCalled();
      expect(registerFont).toHaveBeenCalled();
      expect(result.toString()).toBe("mock-image-buffer");
      expect(fs.unlink).toHaveBeenCalled();
    });

    it("should process a Local File Path correctly", async () => {
      (existsSync as jest.Mock).mockReturnValue(true);

      const result = await fontGen.generate("/local/path/to/font.ttf", "Test");

      expect(fs.writeFile).not.toHaveBeenCalled();
      expect(registerFont).toHaveBeenCalledWith(
        "/local/path/to/font.ttf",
        expect.any(Object),
      );
      expect(fs.unlink).not.toHaveBeenCalled();
      expect(result).toBeDefined();
    });

    it("should process a Remote URL correctly", async () => {
      (existsSync as jest.Mock).mockReturnValue(true);

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        arrayBuffer: async () => new ArrayBuffer(8),
      });

      const result = await fontGen.generate(
        "https://example.com/font.ttf",
        "Test",
      );

      expect(global.fetch).toHaveBeenCalledWith("https://example.com/font.ttf");
      expect(fs.writeFile).toHaveBeenCalled();
      expect(fs.unlink).toHaveBeenCalled();
      expect(result).toBeDefined();
    });

    // --- NEW DIRECT CDN URL TESTS ---

    it("should process a simple Font Family Name (Static Default)", async () => {
      (existsSync as jest.Mock)
        .mockReturnValueOnce(false)
        .mockReturnValueOnce(true);

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        arrayBuffer: async () => new ArrayBuffer(8),
      });

      const result = await fontGen.generate("Open Sans", "Test");

      // Verify it constructed the default static URL correctly
      expect(global.fetch).toHaveBeenCalledWith(
        "https://cdn.jsdelivr.net/fontsource/fonts/open-sans@latest/latin-400-normal.ttf",
      );
      expect(fs.writeFile).toHaveBeenCalled();
      expect(fs.unlink).toHaveBeenCalled();
      expect(result).toBeDefined();
    });

    it("should process a FontsourceOptions object for a Variable Font", async () => {
      (existsSync as jest.Mock)
        .mockReturnValueOnce(false)
        .mockReturnValueOnce(true);

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        arrayBuffer: async () => new ArrayBuffer(8),
      });

      const result = await fontGen.generate(
        { family: "Inter", isVariable: true },
        "Test",
      );

      // Verify it constructed the variable WOFF2 URL correctly
      expect(global.fetch).toHaveBeenCalledWith(
        "https://cdn.jsdelivr.net/fontsource/fonts/inter:vf@latest/latin-wght-normal.woff2",
      );
      expect(result).toBeDefined();
    });

    it("should process a FontsourceOptions object for a Custom Weight", async () => {
      (existsSync as jest.Mock)
        .mockReturnValueOnce(false)
        .mockReturnValueOnce(true);

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        arrayBuffer: async () => new ArrayBuffer(8),
      });

      const result = await fontGen.generate(
        { family: "Roboto", weight: 700 },
        "Test",
      );

      // Verify it targeted the 700 weight
      expect(global.fetch).toHaveBeenCalledWith(
        "https://cdn.jsdelivr.net/fontsource/fonts/roboto@latest/latin-700-normal.ttf",
      );
      expect(result).toBeDefined();
    });

    it("should throw an error if the CDN download fails (font not found)", async () => {
      (existsSync as jest.Mock).mockReturnValue(false);

      // Mock a 404 response from the CDN
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 404,
      });

      await expect(fontGen.generate("NonExistentFont", "Test")).rejects.toThrow(
        /Failed to download font/,
      );
    });
  });

  describe("Custom Configuration", () => {
    it("should respect custom dimensions and colors", async () => {
      (existsSync as jest.Mock).mockReturnValue(true);

      const customGen = new FontPreviewGenerator({
        width: 1000,
        height: 500,
        backgroundColor: "transparent",
      });

      await customGen.generate("./font.ttf", "Test");

      expect(createCanvas).toHaveBeenCalledWith(1000, 500);
    });
  });
});
