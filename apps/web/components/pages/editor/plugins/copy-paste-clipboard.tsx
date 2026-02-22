import { Component, Editor, Plugin } from "grapesjs";

type CopyPasteClipboardOptions = {
  category?: string;
};

export const GjsPluginCopyPasteClipboard: Plugin<CopyPasteClipboardOptions> = (
  editor,
  config,
) => {
  const { category = "Seragam" } = config;
  const Commands = editor.Commands;

  Commands.add("core:copy", (ed: Editor) => {
    const selected = getStyles([...ed.getSelectedAll()]);
    let filteredSelected = selected.filter(
      (item) => item.attributes.copyable == true,
    );
    console.log("Copy", selected);
    if (filteredSelected.length) {
      newCopy(filteredSelected);
    }
  });

  Commands.add("core:paste", (ed: Editor) => {
    console.log("Paste", ed);
    const selected = ed.getSelected();
    if (selected) newPaste(selected);
  });

  const getStyles = (components: Component[]) => {
    // recurse down through components and store styles in temp attribute

    for (const component of components) {
      const recurse = (comp: Component) => {
        // if component has any styling
        if (Object.keys(comp.getStyle()).length !== 0)
          comp.attributes.savedStyle = comp.getStyle();
        const comps = comp.get("components");
        if (comps?.length) {
          for (const child of comps) {
            recurse(child);
          }
        }
      };
      recurse(component);
    }
    return components;
  };

  const setStyles = (component: Component) => {
    // recurse down and re-apply style back to components
    const recurse = (comp: Component) => {
      if ("savedStyle" in comp.attributes) {
        comp.setStyle(comp.attributes.savedStyle);
        delete comp.attributes.savedStyle;
      }
      if (comp.attributes.components?.length) {
        for (const child of comp.attributes.components) {
          recurse(child);
        }
      }
    };
    recurse(component);
  };

  const newCopy = async (selected: Component[]) => {
    const content = JSON.stringify(selected);
    try {
      await navigator.clipboard.writeText(content);
      console.log("copy", content);
    } catch (err: unknown) {
      console.error(err);
      window.localStorage.setItem("zcc-grapesjs-clipboard", content);
    }
  };

  const newPaste = async (selected: Component) => {
    let content;
    try {
      content = await navigator.clipboard.readText();
      console.log("paste", content);
    } catch (err: unknown) {
      console.error(err);
      content = window.localStorage.getItem("zcc-grapesjs-clipboard") as any;
    }
    let components = JSON.parse(content);
    if (components) {
      if (selected && selected.attributes.type !== "wrapper") {
        var index = selected.index();
        // Invert the order so last item gets added first and gets pushed down as others get added.
        components.reverse();
        var currentSelection = selected.collection;
        for (const comp of components) {
          if (currentSelection) {
            var added = currentSelection.add(comp, { at: index + 1 });
            editor.trigger("component:paste", added);
            setStyles(added);
          }
        }
        selected.emitUpdate();
      } else {
        components = editor.addComponents(components);
        for (const comp of components) {
          setStyles(comp);
        }
      }
    }
  };
};
