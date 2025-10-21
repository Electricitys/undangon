import { Component, Plugin } from "grapesjs";

type SectionBlockOptions = {
  category?: string;
};

export const GjsPluginSectionBlock: Plugin<SectionBlockOptions> = (
  editor,
  config
) => {
  const { category = "Seragam" } = config;
  const bm = editor.BlockManager;
  const Components = editor.Components;
  const defaultType = Components.getType("default");
  const defaultModel = defaultType?.model;
  const defaultView = defaultType?.view;

  Components.addType("section", {
    isComponent: (el) => false,
    model: {
      defaults: {
        name: "Section",
        droppable: false,
        editable: false,
        template: `<div>{{your_variable}}</div>`,
      },
      init() {
        const components = this.components().toArray();
        console.log(components);
        for (let component of components) {
          console.log(component);

          component.set({
            draggable: false,
            droppable: false,
          });
        }
      },
    },
    view: {
      ...defaultView,
      onRender({ el, model }) {
        const components = model.components();
        // if(model.components().length)
        console.log("onRender el", el);
        console.log("onRender components", components);
      },
    },
  });

  bm.add("srg-section", {
    category,
    label: "Section",
    media: `<svg viewBox="0 0 23 24"><path fill="currentColor" d="M2 20h4V4H2v16Zm-1 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1ZM17 20h4V4h-4v16Zm-1 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1ZM9.5 20h4V4h-4v16Zm-1 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1Z"/></svg>`,
    content: {
      type: "section",
      components: `<div>Testing {{my_variable}}</div><span>{{other_var}}</span>`,
    },
  });
};
