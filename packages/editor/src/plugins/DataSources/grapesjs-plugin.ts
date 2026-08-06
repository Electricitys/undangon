import { Editor } from "grapesjs";

export interface DataSourceOptions {
  data: Record<string, any>;
}

/**
 * Adds the traits that host the "bind to a content field" affordance:
 * `content` on text and `src` on image. `TraitPropertyField` renders the bind
 * button for any trait flagged `canRef`.
 *
 * `changeProp: true` is load-bearing. Without it, `Trait.setTargetValue` writes
 * through `component.addAttributes()`, so typing into these fields would emit a
 * literal `content="…"` HTML attribute on a heading, and an `src` attribute that
 * the image component's own `src` prop then shadows in output.
 *
 * `bindOnly` marks a trait whose value cannot meaningfully be typed: a text
 * component renders its children, not its `content` prop, so `content` is only
 * observable once a binding has cleared those children. Text is still edited by
 * double-clicking on the canvas.
 */
const GjsDataSourcePlugin = (editor: Editor) => {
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
            changeProp: true,
            canRef: true,
            bindOnly: true,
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
            changeProp: true,
            canRef: true,
          },
        ],
      },
    },
  });
};

export default GjsDataSourcePlugin;
