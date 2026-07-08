// src/wrapper.ts
import { execFile } from "node:child_process";
import path from "node:path";

export type FontPreviewOptions = {
  binaryPath?: string;
};

export const wrapper = (
  fontSource: string,
  text: string,
  options?: FontPreviewOptions,
): Promise<Buffer> => {
  // Classic __dirname works out-of-the-box natively in CommonJS
  const binaryPath =
    options?.binaryPath || path.join(__dirname, "../bin/font-preview-gen");

  return new Promise((resolve, reject) => {
    execFile(
      binaryPath,
      [fontSource, text],
      {
        encoding: "buffer",
        maxBuffer: 10 * 1024 * 1024,
      },
      (err, stdout, stderr) => {
        if (err) {
          const errorMsg =
            stderr && stderr.length > 0 ? stderr.toString("utf8") : err.message;
          return reject(new Error(`Binary Error: ${errorMsg.trim()}`));
        }
        resolve(stdout);
      },
    );
  });
};
