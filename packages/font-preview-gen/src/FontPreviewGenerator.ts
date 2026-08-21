import { promises as fs, existsSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";

process.env.FONTCONFIG_FILE = "/dev/null";

import { createCanvas, registerFont } from "canvas";

export interface FontPreviewConfig {
  width?: number;
  height?: number;
  fontSize?: number;
  color?: string;
  backgroundColor?: string;
  textAlign?: CanvasTextAlign;
  textBaseline?: CanvasTextBaseline;
  padding?: number;
}

export interface FontsourceOptions {
  family: string;
  isVariable?: boolean;
  version?: string;
  subset?: string;
  weight?: string | number;
  style?: string;
  extension?: string;
  axes?: string; // E.g., 'wght' (Only used if isVariable is true)
}

// Update your main FontInput type to accept this new interface
export type FontInput = string | Buffer | FontsourceOptions;

export class FontPreviewGenerator {
  private config: Required<FontPreviewConfig>;

  constructor(config?: FontPreviewConfig) {
    this.config = {
      width: 800,
      height: 200,
      fontSize: 60,
      color: "#000000",
      backgroundColor: "#ffffff",
      textAlign: "center",
      textBaseline: "middle",
      padding: 20,
      ...config,
    };
  }

  /**
   * Main generation method.
   * @param input Font family name, HTTP URL, absolute local path, or a raw Buffer.
   * @param text The text to preview.
   * @returns A Promise resolving to a PNG Buffer.
   */
  public async generate(
    input: FontInput,
    text: string,
    overrideConfig?: FontPreviewConfig,
  ): Promise<Buffer> {
    /**
     * ⚠️ **Validate before resolving, or a missing argument dies deep in a fetch.**
     *
     * Without this, `generate("", "Hello")` falls through `resolveFont` — empty
     * string is not a Buffer, not an object, not `http`, not an existing path — to
     * the font-family branch, and surfaces as
     * `Cannot read properties of undefined (reading 'ok')` from
     * `downloadUrlToTemp`. A caller sees a network-shaped error for what is an
     * argument mistake, and the two failures are debugged in completely different
     * places.
     *
     * `!input` catches `""`/`null`/`undefined` while leaving a `Buffer` or a
     * Fontsource config object truthy. `!text` matches the contract the tests
     * assert; a whitespace-only `text` stays legal, because a preview of `" "` is a
     * real request and not this function's business to second-guess.
     */
    if (!input || !text) {
      throw new Error("Both 'input' and 'text' are required.");
    }

    const config = { ...this.config, ...overrideConfig };
    const { fontPath, isTempFile } = await this.resolveFont(input);

    try {
      const randomFamily = `Font_${crypto.randomBytes(4).toString("hex")}`;
      registerFont(fontPath, { family: randomFamily });

      const canvas = createCanvas(config.width, config.height);
      const ctx = canvas.getContext("2d");

      // Draw Background
      if (config.backgroundColor !== "transparent") {
        ctx.fillStyle = config.backgroundColor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      // Set Text Styles
      ctx.font = `${config.fontSize}px "${randomFamily}"`;
      ctx.fillStyle = config.color;
      ctx.textAlign = config.textAlign;
      ctx.textBaseline = config.textBaseline;

      // Calculate position based on alignment and padding
      let x = config.padding;
      let y = config.height / 2;

      if (config.textAlign === "center") x = canvas.width / 2;
      if (config.textAlign === "right") x = canvas.width - config.padding;

      ctx.fillText(text, x, y);

      return canvas.toBuffer("image/png");
    } finally {
      if (isTempFile && existsSync(fontPath)) {
        await fs.unlink(fontPath).catch(() => {});
      }
    }
  }

  // ==========================================================================
  // Pipeline Handlers
  // ==========================================================================

  private async resolveFont(
    input: FontInput,
  ): Promise<{ fontPath: string; isTempFile: boolean }> {
    // 1. Handle Raw Buffer Input
    if (Buffer.isBuffer(input)) {
      const tmpPath = await this.saveBufferToTemp(input);
      return { fontPath: tmpPath, isTempFile: true };
    }

    // NEW: Handle Fontsource Object Config (e.g., { family: "Inter", isVariable: true })
    if (typeof input === "object" && !Buffer.isBuffer(input)) {
      const tmpPath = await this.fetchFromFontsource(input);
      return { fontPath: tmpPath, isTempFile: true };
    }

    // 2. Handle URL Input
    if (
      typeof input === "string" &&
      (input.startsWith("http://") || input.startsWith("https://"))
    ) {
      const tmpPath = await this.downloadUrlToTemp(input);
      return { fontPath: tmpPath, isTempFile: true };
    }

    // 3. Handle Local File Path
    if (typeof input === "string" && existsSync(input)) {
      return { fontPath: input, isTempFile: false };
    }

    // 4. Handle Font Family Name String (e.g., "Open Sans")
    const tmpPath = await this.fetchFromFontsource(input as string);
    return { fontPath: tmpPath, isTempFile: true };
  }

  /**
   * Method 1: Writes a raw Buffer to a temporary file.
   */
  private async saveBufferToTemp(buffer: Buffer): Promise<string> {
    const tmpPath = this.generateTempPath();
    await fs.writeFile(tmpPath, buffer);
    return tmpPath;
  }

  /**
   * Method 2: Downloads a direct remote URL to a temporary file.
   */
  private async downloadUrlToTemp(url: string): Promise<string> {
    const response = await fetch(url);
    if (!response.ok)
      throw new Error(`Failed to download font from URL: ${response.status}`);

    const arrayBuffer = await response.arrayBuffer();
    return this.saveBufferToTemp(Buffer.from(arrayBuffer));
  }

  /**
   * Method 3: Constructs a direct jsDelivr URL for Fontsource and downloads it,
   * completely bypassing the initial API lookup for faster resolution.
   */
  private async fetchFromFontsource(
    input: string | FontsourceOptions,
  ): Promise<string> {
    // 1. Normalize the input into our options object
    const opts: FontsourceOptions =
      typeof input === "string" ? { family: input } : input;

    // 2. Format the family name (e.g., "Open Sans" -> "open-sans")
    const fontId = opts.family.trim().toLowerCase().replace(/\s+/g, "-");

    // 3. Apply standard Fontsource defaults
    const version = opts.version || "latest";
    const subset = opts.subset || "latin";
    const style = opts.style || "normal";

    let fontUrl = "";

    // 4. Construct the specific jsDelivr URL
    if (opts.isVariable) {
      // Pattern: https://cdn.jsdelivr.net/fontsource/fonts/{id}:vf@{version}/{subset}-{axes}-{style}.woff2
      const axes = opts.axes || "wght";

      // Variable fonts on Fontsource are universally delivered as woff2
      fontUrl = `https://cdn.jsdelivr.net/fontsource/fonts/${fontId}:vf@${version}/${subset}-${axes}-${style}.woff2`;
    } else {
      // Pattern: https://cdn.jsdelivr.net/fontsource/fonts/{id}@{version}/{subset}-{weight}-{style}.{extension}
      const weight = opts.weight || "400";
      const extension = opts.extension || "ttf"; // Defaulting to ttf as Canvas handles it best natively

      fontUrl = `https://cdn.jsdelivr.net/fontsource/fonts/${fontId}@${version}/${subset}-${weight}-${style}.${extension}`;
    }

    // 5. Download the file directly
    // (If the user requested a font/weight that doesn't exist, downloadUrlToTemp will catch the 404/error)
    return this.downloadUrlToTemp(fontUrl);
  }

  /**
   * Generates a unique temporary file path.
   */
  private generateTempPath(): string {
    const tmpFileName = `font_${crypto.randomBytes(8).toString("hex")}.ttf`;
    return path.join(os.tmpdir(), tmpFileName);
  }
}

// Default export
const defaultGenerator = new FontPreviewGenerator();
export default defaultGenerator;
