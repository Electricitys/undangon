import { Plugin } from "grapesjs";

type AbsoluteModeOptions = {
  category?: string;
};

export const GjsPluginAbsoluteMode: Plugin<AbsoluteModeOptions> = (
  editor,
  config,
) => {
  const { category = "Seragam" } = config;
  const Commands = editor.Commands;

  Commands.add("designer:set-absolute-mode", {
    run() {
      // console.log("SET ABSOLUTE MODE");
    },
    stop() {
      // console.log("STOP ABSOLUTE MODE");
    },
  });

  editor.on("style:property:update", ({ property, value }) => {
    // Check if the changed property is 'position'
    if (property.getName() === "position") {
      const component = editor.getSelected();
      if (!component) return;

      const positionValue = property.getValue();

      if (["absolute"].indexOf(positionValue) > -1) {
        // Enable absolute drag mode for this component
        component.setDragMode("absolute");
        Commands.stop("designer:set-absolute-mode");
      } else {
        // Revert to default (translate/static) drag mode
        component.setDragMode("");
        Commands.run("designer:set-absolute-mode");
      }
    }
  });
};
