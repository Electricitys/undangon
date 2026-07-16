import { EditorConfig } from "grapesjs";
import { DEFAULT_STYLE_MANAGER_CONFIG } from "./default-style-manager-config";
import { DEFAULT_UNDANGON_STYLE_MANAGER_CONFIG } from "./default-undangon-style-manager-config";

export const DEFAULT_EDITOR_OPTIONS: EditorConfig = {
  storageManager: false,
  selectorManager: { componentFirst: true },
  assetManager: {
    custom: {
      open: () => {},
      close: () => {},
    },
  },
  styleManager: {
    custom: true,
    clearProperties: true,
    // sectors: [...(DEFAULT_STYLE_MANAGER_CONFIG["sectors"] as any)],
    sectors: [...(DEFAULT_UNDANGON_STYLE_MANAGER_CONFIG["sectors"] as any)],

    showComputed: false,
  },
  undoManager: {
    trackSelection: false,
  },
  parser: {
    optionsHtml: {
      allowScripts: true,
    },
  },
  canvas: {
    styles: ["/editor-style.css"],
    scripts: [
      // "/tailwind_browser@4.1.18.js",
      "https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"
    ],
  },
  deviceManager: {
    default: "mobile-small",
    devices: [
      {
        name: "Tablet",
        id: "tablet",
        width: "1024px", // iPad landscape width
        height: "1366px", // iPad Pro height
        widthMedia: "768px", // activates from tablet size
        priority: 3,
      },
      {
        name: "Mobile Medium",
        id: "mobile-medium",
        width: "750px", // iPhone 15/14/13/12 Pro width
        height: "1334px", // iPhone 8/SE2 height (approx mid-size)
        widthMedia: "600px",
        priority: 2,
      },
      {
        name: "Mobile Small",
        id: "mobile-small",
        width: "375px", // iPhone SE or small Android
        height: "667px", // Common small-screen height
        widthMedia: "599px",
        priority: 1,
      },
    ],
  },
  telemetry: false,
  // avoidInlineStyle: false,
  avoidDefaults: true,
};
