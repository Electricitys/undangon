import { Editor, Component } from "grapesjs";
import _ from "lodash";

export interface DataSourceOptions {
  data: Record<string, any>;
}

const GjsDataSourcePlugin = (editor: Editor) => {
  // 1. Add 'data-path' trait to components
  const addPathTrait = (type: string) => {
    const compType = editor.Components.getType(type);
    if (!compType) return;

    editor.Components.addType(type, {
      model: {
        defaults: {
          traits: [
            ...(compType.model.prototype.defaults.traits || []),
            {
              type: "text",
              name: "data-path",
              label: "Data Source Path",
              placeholder: "e.g. invitation.guest_name",
            },
          ],
        },
      },
    });
  };

  addPathTrait("text");
  addPathTrait("image");
};

export default GjsDataSourcePlugin;
