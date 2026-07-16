import { Editor, Component } from "grapesjs";
import _ from "lodash";

export interface DataSourceOptions {
  data: Record<string, any>;
}

const GjsDataSourcePlugin = (editor: Editor) => {
  // 1. Add 'data-path' trait to components
  const textType = editor.Components.getType("text");

  editor.Components.addType("text", {
    model: {
      defaults: {
        traits: [
          ...(textType?.model.prototype.defaults.traits || []),
          {
            type: "text",
            name: "content",
            label: "Text",
            canRef: true
          },
        ],
      },
    },
  });


  const imageType = editor.Components.getType("image");
  editor.Components.addType("image", {
    model: {
      defaults: {
        traits: [
          ...(imageType?.model.prototype.defaults.traits || []),
          {
            type: "text",
            name: "src",
            label: "Source",
            canRef: true
          },
        ],
      },
    },
  });
};

export default GjsDataSourcePlugin;
