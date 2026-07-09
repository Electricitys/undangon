import { promises as fs, existsSync } from "node:fs";
import { createCanvas, registerFont } from "canvas";
import fontGen, { FontPreviewGenerator } from "./FontPreviewGenerator";

// ============================================================================
// 1. Setup Jest Mocks
// ============================================================================

// Update the fs mock to return Promises
jest.mock("node:fs", () => ({
  promises: {
    writeFile: jest.fn().mockResolvedValue(undefined), // <--- FIX HERE
    unlink: jest.fn().mockResolvedValue(undefined), // <--- FIX HERE
  },
  existsSync: jest.fn(),
}));

// (Optional but recommended) Update the Canvas mock to include the text properties
// so TypeScript/Jest doesn't complain under the hood
jest.mock("canvas", () => ({
  registerFont: jest.fn(),
  createCanvas: jest.fn(() => ({
    getContext: jest.fn(() => ({
      fillStyle: "",
      font: "", // <--- Add this
      textAlign: "", // <--- Add this
      textBaseline: "", // <--- Add this
      fillRect: jest.fn(),
      fillText: jest.fn(),
    })),
    width: 800,
    height: 200,
    toBuffer: jest.fn(() => Buffer.from("mock-image-buffer")),
  })),
}));

// ============================================================================
// 2. Test Suite
// ============================================================================

describe("FontPreviewGenerator", () => {
  let originalFetch: typeof fetch;

  beforeAll(() => {
    // Save the original fetch to restore it later
    originalFetch = global.fetch;
  });

  afterAll(() => {
    // Restore fetch
    global.fetch = originalFetch;
  });

  beforeEach(() => {
    jest.clearAllMocks();

    // Default fetch mock setup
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
      // ADD THIS: Tell the cleanup block the temp file exists
      (existsSync as jest.Mock).mockReturnValue(true);

      const mockBuffer = Buffer.from("mock-font-data");
      const result = await fontGen.generate(mockBuffer, "Test");

      // It should write the buffer to a temp file
      expect(fs.writeFile).toHaveBeenCalled();

      // It should register the font and return an image buffer
      expect(registerFont).toHaveBeenCalled();
      expect(result.toString()).toBe("mock-image-buffer");

      // It should clean up the temp file
      expect(fs.unlink).toHaveBeenCalled();
    });

    it("should process a Local File Path correctly", async () => {
      // Mock existsSync to simulate the file exists on disk
      (existsSync as jest.Mock).mockReturnValue(true);

      const result = await fontGen.generate("/local/path/to/font.ttf", "Test");

      // Should NOT write any temp files
      expect(fs.writeFile).not.toHaveBeenCalled();
      expect(registerFont).toHaveBeenCalledWith(
        "/local/path/to/font.ttf",
        expect.any(Object),
      );

      // Should NOT attempt to delete the local file
      expect(fs.unlink).not.toHaveBeenCalled();
      expect(result).toBeDefined();
    });

    it("should process a Remote URL correctly", async () => {
      // CHANGE THIS: Return true so the finally block executes fs.unlink
      (existsSync as jest.Mock).mockReturnValue(true);

      // Mock fetch to return a dummy ArrayBuffer for the font download
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        arrayBuffer: async () => new ArrayBuffer(8),
      });

      const result = await fontGen.generate(
        "https://example.com/font.ttf",
        "Test",
      );

      expect(global.fetch).toHaveBeenCalledWith("https://example.com/font.ttf");
      expect(fs.writeFile).toHaveBeenCalled(); // Saved downloaded font
      expect(fs.unlink).toHaveBeenCalled(); // Cleaned it up
      expect(result).toBeDefined();
    });

    it("should process a Font Family Name via Fontsource API", async () => {
      // CHANGE THIS: Use mockReturnValueOnce to handle the two different checks
      (existsSync as jest.Mock)
        .mockReturnValueOnce(false) // 1st Check: Is "Open Sans" a local file? No.
        .mockReturnValueOnce(true); // 2nd Check: Does the temp file exist for cleanup? Yes.

      // We need to mock TWO fetch calls:
      // 1. The Fontsource API Call
      // 2. The subsequent Font file download call
      (global.fetch as jest.Mock)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            variants: {
              "400": {
                normal: { ttf: "https://fontsource.org/mock-font.ttf" },
              },
            },
          }),
        })
        .mockResolvedValueOnce({
          ok: true,
          arrayBuffer: async () => new ArrayBuffer(8),
        });

      const result = await fontGen.generate("Open Sans", "Test");

      // Verify the API URL formatting
      expect(global.fetch).toHaveBeenNthCalledWith(
        1,
        "https://api.fontsource.org/v1/fonts/open-sans",
      );
      // Verify the download URL
      expect(global.fetch).toHaveBeenNthCalledWith(
        2,
        "https://fontsource.org/mock-font.ttf",
      );

      expect(fs.writeFile).toHaveBeenCalled();
      expect(fs.unlink).toHaveBeenCalled(); // This will now pass!
      expect(result).toBeDefined();
    });

    it("should throw an error if Fontsource API fails (font not found)", async () => {
      (existsSync as jest.Mock).mockReturnValue(false);

      // Mock API 404 response
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
      });

      await expect(
        fontGen.generate("NonExistentFont123", "Test"),
      ).rejects.toThrow("Font family 'NonExistentFont123' not found");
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

      // Verify the canvas was created with custom dimensions
      expect(createCanvas).toHaveBeenCalledWith(1000, 500);
    });
  });
});
