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

  // 2. Define commands for the Data Source Manager

  // Command to update data in the official manager
  editor.Commands.add(
    "data-source:update",
    (ed: Editor, s: string, options: { path: string; value: any }) => {
      const { path, value } = options;
      const [sourceId, recordId, propPath] = ed.DataSources.fromPath(path);

      if (sourceId && recordId && propPath) {
        const record = ed.DataSources.get(String(sourceId?.id))?.getRecord(
          recordId.id,
        );
        record?.set(propPath, value);
        // The 'data' event on the editor will trigger a re-sync via the listener below
      }
    },
  );

  // Re-sync all components when any data in the manager changes
  editor.on("data", () => {
    editor.runCommand("sync-data-source");
  });

  // Core sync logic
  editor.Commands.add("sync-data-source", {
    run(ed, sender, options?: DataSourceOptions) {
      const wrapper = ed.getWrapper();
      if (!wrapper) return;

      const components = wrapper.find("[data-path]") as Component[];
      components.forEach((component) => {
        const path = component.getTrait("data-path")?.getValue();
        if (path) {
          // Use the built-in getValue method which handles path resolution
          const newValue = ed.DataSources.getValue(path);

          if (newValue !== undefined) {
            if (component.is("image")) component.set("src", newValue);
            else component.components(String(newValue));
          }
        }
      });
    },
  });

  // 3. Reactivity: Update component value immediately when the trait path is changed
  editor.on("component:update:data-path", (component: Component) => {
    const path = component.getTrait("data-path")?.getValue();
    if (!path) return;

    const value = editor.DataSources.getValue(path);
    if (value !== undefined) {
      if (component.is("image")) component.set("src", value);
      else component.components(String(value));
    }
  });
};

export default GjsDataSourcePlugin;
