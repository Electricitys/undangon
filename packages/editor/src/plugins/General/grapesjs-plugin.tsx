import { Plugin } from "grapesjs";

type ToolbarOptions = {};

export const GjsGeneralPlugin: Plugin<ToolbarOptions> = (editor, config) => {
  editor.Commands.add("core:preview", {
    run(editor, sender, options) {
      console.log("Preview mode just started!");
      // Call the original run method if it exists
      // return this.__proto__.run.apply(this, arguments);
    },
    stop(editor, sender, options) {
      console.log("Preview mode stopped.");
      // this.__proto__.stop.apply(this, arguments);
    },
  });
};
