import { Plugin } from "grapesjs";
import { attrsToString } from "./utils/attrs-to-string";

type BasicBlocksOptions = {
  category?: string;
};

export const GjsPluginBasicBlocks: Plugin<BasicBlocksOptions> = (
  editor,
  config
) => {
  const { category = "Seragam" } = config;
  const bm = editor.BlockManager;
  const Components = editor.Components;

  const step = 0.2;
  const minDim = 1;
  const currentUnit = 1;
  const resizerBtm: Record<string, any> = {
    tl: 0,
    tc: 0,
    tr: 0,
    cl: 0,
    cr: 0,
    bl: 0,
    br: 0,
    minDim,
  };

  const resizerRight: Record<string, any> = {
    ...resizerBtm,
    cr: 1,
    bc: 0,
    currentUnit,
    minDim,
    step,
  };

  const clsRow = "srg-layout-row";
  const clsCell = "srg-layout-col";

  const rowAttr = {
    // class: clsRow,
    "data-gjs-droppable": `.${clsCell}`,
    "data-gjs-resizable": resizerBtm,
    "data-gjs-name": "Row",
    // "data-gjs-type": "row",
  };

  const colAttr: Record<string, any> = {
    // class: clsCell,
    "data-gjs-draggable": `.${clsRow}`,
    "data-gjs-resizable": resizerRight,
    "data-gjs-name": "Cell",
  };

  const rowAttrs = attrsToString(rowAttr);
  const colAttrs = attrsToString(colAttr);
  const attrRow = "data-layout-row";
  const labelRow = "Row";

  bm.add("srg-grid-1", {
    category,
    label: "1 Grid",
    media: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M2 20h20V4H2v16Zm-1 0V4a1 1 0 0 1 1-1h20a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1Z"/></svg>`,
    content: `
      <div ${rowAttrs} class="${clsRow} grid grid-cols-1 gap-2 p-2">
        <div ${colAttrs} class="${clsCell} h-20"></div>
      </div>
    `,
  });
  bm.add("srg-grid-2", {
    category,
    label: "2 Grid",
    media: `<svg viewBox="0 0 23 24"><path fill="currentColor" d="M2 20h8V4H2v16Zm-1 0V4a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1ZM13 20h8V4h-8v16Zm-1 0V4a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1h-8a1 1 0 0 1-1-1Z"/></svg>`,
    content: `
      <div ${rowAttrs} class="${clsRow} grid grid-cols-2 gap-2 p-2">
        <div ${colAttrs} class="${clsCell} h-20"></div>
        <div ${colAttrs} class="${clsCell} h-20"></div>
      </div>
    `,
  });
  bm.add("srg-grid-3", {
    category,
    label: "3 Grid",
    media: `<svg viewBox="0 0 23 24"><path fill="currentColor" d="M2 20h4V4H2v16Zm-1 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1ZM17 20h4V4h-4v16Zm-1 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1ZM9.5 20h4V4h-4v16Zm-1 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1Z"/></svg>`,
    content: `
      <div ${rowAttrs} class="${clsRow} grid grid-cols-3 gap-2 p-2">
        <div ${colAttrs} class="${clsCell} h-20"></div>
        <div ${colAttrs} class="${clsCell} h-20"></div>
        <div ${colAttrs} class="${clsCell} h-20"></div>
      </div>
    `,
  });
};
