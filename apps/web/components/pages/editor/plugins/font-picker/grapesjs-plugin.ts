import type { FontSourceItemResponse } from "@/components/providers/font-source-provider";
import type { Editor, ProjectData, Property } from "grapesjs";

// Local, minimal shape for whatever fields buildFontFaceRule actually needs.
// Kept separate from FontSourceItemResponse since subset/weight/style here
// represent a single resolved combination, not the picker's raw arrays.
interface FontFaceRuleParams {
  family: string;
  subset: string;
  weight: string;
  style: string;
  id: string;
}

// Augment GrapesJS's ProjectData with our custom persisted key.
interface ProjectDataWithFonts extends ProjectData {
  fontFamilies?: FontSourceItemResponse[];
}

export const GjsFontManagerPlugin = (editor: Editor) => {
  console.log("Font Manager Plugin Initialized");

  // We deliberately do NOT use editor.CssComposer.setRule() for @font-face
  // rules. GrapesJS's CssComposer dedupes rules by selectors+state+atRuleType,
  // and since every @font-face has an empty selector, each new weight/style
  // call silently overwrites the previous one (see grapesjs issue #1032).
  // Instead we build our own CSS string and inject it directly.

  const STYLE_TAG_ID = "gjs-custom-fonts";
  const injectedKeys = new Set<string>(); // "id-subset-weight-style" combos already in fontFaceCss
  let fontFaceCss = "";

  // Canonical registry of selected fonts, keyed by fontData.id. This is what
  // gets persisted into / restored from ProjectData under "fontFamilies".
  const selectedFonts = new Map<string, FontSourceItemResponse>();

  const buildFontFaceRule = ({
    family,
    subset,
    weight,
    style,
    id,
  }: FontFaceRuleParams): string => {
    const base = `https://cdn.jsdelivr.net/fontsource/fonts/${id}@latest/${subset}-${weight}-${style}`;
    return [
      "@font-face {",
      `  font-family: '${family}';`,
      `  font-style: ${style};`,
      `  font-weight: ${weight};`,
      "  font-display: swap;",
      `  src: url('${base}.woff2') format('woff2'), url('${base}.woff') format('woff');`,
      "}",
    ].join("\n");
  };

  // Push accumulated CSS into the *current* canvas iframe head so fonts
  // render immediately, without waiting on any export/save step.
  const injectIntoCanvas = (): void => {
    const doc = editor.Canvas.getDocument();
    if (!doc || !doc.head) return;
    let tag = doc.getElementById(STYLE_TAG_ID) as HTMLStyleElement | null;
    if (!tag) {
      tag = doc.createElement("style");
      tag.id = STYLE_TAG_ID;
      doc.head.appendChild(tag);
    }
    tag.innerHTML = fontFaceCss;
  };

  // A fresh iframe (page switch, undo/redo remount, etc.) has an empty head,
  // so re-apply everything whenever a new frame loads.
  editor.on("canvas:frame:load", injectIntoCanvas);

  // Make sure exported/saved CSS also carries the font-faces, since they
  // never went through CssComposer. Preserve the original method's
  // signature so callers/typings elsewhere don't break.
  const originalGetCss: Editor["getCss"] = editor.getCss.bind(editor);
  editor.getCss = ((
    ...args: Parameters<Editor["getCss"]>
  ): ReturnType<Editor["getCss"]> => {
    const css = originalGetCss(...args);
    return fontFaceCss ? `${fontFaceCss}\n${css ?? ""}` : css;
  }) as Editor["getCss"];

  const addToStyleManagerDropdown = (
    fontData: FontSourceItemResponse,
  ): void => {
    const sm = editor.StyleManager;
    const fp = sm.getProperty("Typography", "font-family");
    if (!fp) return;

    // GrapesJS's Property typings don't expose "list"/"options" strongly,
    // so we go through `any` for this one get/set pair.
    const prop = fp as unknown as {
      get: (k: string) => any;
      set: (k: string, v: any) => void;
    };
    const currentList: Array<{ name: string; value: string }> =
      prop.get("list") || [];
    if (currentList.some((item) => item.name === fontData.family)) return;

    prop.set("list", [
      ...currentList,
      {
        name: fontData.family,
        value: `'${fontData.family}', ${fontData.category || "sans-serif"}`,
      },
    ]);
    sm.render();
    console.log("Dropdown list updated with:", fontData.family);
  };

  // Core logic shared by: (1) the font picker's "font:selected" event, and
  // (2) restoring fonts that were previously saved in ProjectData.
  const registerFont = (
    fontData: FontSourceItemResponse,
    { silent = false }: { silent?: boolean } = {},
  ): void => {
    if (!fontData || !fontData.id || !fontData.family) {
      console.error("Invalid font data received:", fontData);
      return;
    }

    selectedFonts.set(fontData.id, fontData);

    const subsets: string[] = fontData.subsets?.length
      ? fontData.subsets.map(String)
      : [String(fontData.defSubset || "latin")];
    const weights: string[] = fontData.weights?.length
      ? fontData.weights.map(String)
      : ["400"];
    const styles: string[] = fontData.styles?.length
      ? fontData.styles.map(String)
      : ["normal"];

    let addedSomething = false;

    subsets.forEach((subset) => {
      weights.forEach((weight) => {
        styles.forEach((style) => {
          const key = `${fontData.id}-${subset}-${weight}-${style}`;
          if (injectedKeys.has(key)) return; // already loaded

          injectedKeys.add(key);
          fontFaceCss += `\n${buildFontFaceRule({
            family: fontData.family,
            subset,
            weight,
            style,
            id: fontData.id,
          })}\n`;
          addedSomething = true;

          if (!silent) {
            console.log(
              `Queued @font-face for ${fontData.family} ${weight} ${style} (${subset})`,
            );
          }
        });
      });
    });

    if (addedSomething) {
      injectIntoCanvas();
    }

    addToStyleManagerDropdown(fontData);
  };

  editor.on("font:selected", (fontData: FontSourceItemResponse) => {
    console.log("Font selection caught by plugin:", fontData?.family);
    registerFont(fontData);
    editor.trigger("change");
  });

  // ------------------------------------------------------------------
  // Persistence: piggyback on GrapesJS's own ProjectData lifecycle so
  // fonts survive save/reload without a separate storage mechanism.
  // ------------------------------------------------------------------

  // Fired whenever GrapesJS is about to serialize project data
  // (editor.getProjectData(), editor.store(), etc.). Attach our own key.
  editor.on("project:get", ({ project }: { project: ProjectDataWithFonts }) => {
    project.fontFamilies = Array.from(selectedFonts.values());
  });

  // Fired on initial load (storageManager autoload) and whenever
  // editor.loadProjectData(...) is called manually.
  editor.on(
    "project:load",
    ({ project }: { project: ProjectDataWithFonts }) => {
      const fontFamilies = project?.fontFamilies;
      if (!Array.isArray(fontFamilies) || fontFamilies.length === 0) return;

      console.log(`Restoring ${fontFamilies.length} font(s) from ProjectData`);
      fontFamilies.forEach((fontData) =>
        registerFont(fontData, { silent: true }),
      );

      // The canvas iframe may not be mounted yet at this exact point (it's
      // also re-applied on "canvas:frame:load"), but call it defensively
      // in case the frame already exists.
      injectIntoCanvas();
    },
  );
};
