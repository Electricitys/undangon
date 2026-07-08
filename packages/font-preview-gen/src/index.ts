// src/index.ts
import { promises as fp } from "node:fs";
import { wrapper } from "./wrapper"; // Simple, extensionless local import

export default async function fontGen() {
  try {
    console.log("Testing Pipeline...");
    const buffer = await wrapper("Roboto", "Testing Layout Output");
    await fp.writeFile("preview.webp", buffer);
    console.log("OK - File written successfully!");
  } catch (err) {
    console.error("Pipeline failed:", err);
  }
}

export const fontGenWrapper = wrapper;
