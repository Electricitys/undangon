import { promises as fs, existsSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { createCanvas, registerFont } from "canvas";

export interface FontPreviewConfig {
  width?: number;
  height?: number;
  fontSize?: number;
  color?: string;
  backgroundColor?: string;
}

// Define the flexible input type
export type FontInput = string | Buffer;

export class FontPreviewGenerator {
  private config: Required<FontPreviewConfig>;

  constructor(config?: FontPreviewConfig) {
    this.config = {
      width: 800,
      height: 200,
      fontSize: 60,
      color: "#000000",
      backgroundColor: "#ffffff",
      ...config,
    };
  }

  /**
   * Main generation method.
   * @param input Font family name, HTTP URL, absolute local path, or a raw Buffer.
   * @param text The text to preview.
   * @returns A Promise resolving to a PNG Buffer.
   */
  public async generate(input: FontInput, text: string): Promise<Buffer> {
    if (!input || !text) {
      throw new Error("Both 'input' and 'text' are required.");
    }

    // Resolve the input into a physical path on the disk
    const { fontPath, isTempFile } = await this.resolveFont(input);

    try {
      const randomFamily = `CustomFont_${crypto.randomBytes(4).toString("hex")}`;
      registerFont(fontPath, { family: randomFamily });

      const canvas = createCanvas(this.config.width, this.config.height);
      const ctx = canvas.getContext("2d");

      if (this.config.backgroundColor !== "transparent") {
        ctx.fillStyle = this.config.backgroundColor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      ctx.font = `${this.config.fontSize}px "${randomFamily}"`;
      ctx.fillStyle = this.config.color;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, canvas.width / 2, canvas.height / 2);

      return canvas.toBuffer("image/png");
    } catch (error: any) {
      throw new Error(
        `[FontPreviewGenerator] Failed to render: ${error.message}`,
      );
    } finally {
      // Always clean up temporary files created by the resolver
      if (isTempFile && existsSync(fontPath)) {
        await fs
          .unlink(fontPath)
          .catch(() => console.warn(`Cleanup failed for: ${fontPath}`));
      }
    }
  }

  // ==========================================================================
  // Pipeline Handlers
  // ==========================================================================

  /**
   * Master resolver that determines what kind of input we are dealing with.
   */
  private async resolveFont(
    input: FontInput,
  ): Promise<{ fontPath: string; isTempFile: boolean }> {
    // 1. Handle Raw Buffer Input
    if (Buffer.isBuffer(input)) {
      const tmpPath = await this.saveBufferToTemp(input);
      return { fontPath: tmpPath, isTempFile: true };
    }

    // 2. Handle URL Input
    if (input.startsWith("http://") || input.startsWith("https://")) {
      const tmpPath = await this.downloadUrlToTemp(input);
      return { fontPath: tmpPath, isTempFile: true };
    }

    // 3. Handle Local File Path
    if (existsSync(input)) {
      return { fontPath: input, isTempFile: false };
    }

    // 4. Handle Font Family Name (Fetch from Fontsource API)
    // If it's not a buffer, not a URL, and not a local file, assume it's a Font Name.
    const tmpPath = await this.fetchFromFontsource(input);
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
   * Method 3: Queries the Fontsource API for a font family and downloads its TTF/WOFF.
   */
  private async fetchFromFontsource(family: string): Promise<string> {
    // Convert "Open Sans" to "open-sans"
    const fontId = family.trim().toLowerCase().replace(/\s+/g, "-");
    const apiUrl = `https://api.fontsource.org/v1/fonts/${fontId}`;

    const response = await fetch(apiUrl);
    if (!response.ok) {
      throw new Error(
        `Font family '${family}' not found. Ensure it exists on Fontsource or provide a valid path/URL.`,
      );
    }

    const data = await response.json();

    // Attempt to extract the normal 400 weight URL (prioritize TTF as canvas handles it best, fallback to WOFF)
    const variants = data.variants["400"];
    if (!variants || !variants.normal) {
      throw new Error(`Standard 400-weight not available for '${family}'.`);
    }

    const fontUrl =
      variants.normal.ttf || variants.normal.woff || variants.normal.woff2;
    if (!fontUrl) {
      throw new Error(
        `No downloadable font file found in Fontsource API for '${family}'.`,
      );
    }

    // Pass the discovered URL back through the URL handler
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
