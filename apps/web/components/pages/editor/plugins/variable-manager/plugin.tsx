"use client";

// grapesjs-variable-manager.ts
// Usage: import and register with editor.plugins.add('variableManager', plugin)

declare module "grapesjs" {
  interface Editor {
    VariableManager: VariableManager;
  }
}

import { Editor } from "grapesjs";
import { VariableState, VariableManager } from "./class";

export type VariableManagerOptions = {
  initial?: VariableState; // initial variable list
  panelButtonId?: string; // button id
};

export default function GJSPluginVariableManager(
  editor: Editor,
  opts: Partial<VariableManagerOptions> = {}
) {
  const options: VariableManagerOptions = {
    initial: {
      _meta: { type: "root" },
      globalData: {
        _meta: { type: "group" },
        default_color: {
          _meta: {
            type: "input",
            label: "Default Color",
          },
          value: "red",
        },
      },
    },
    panelButtonId: "gjs-open-variables",
    ...opts,
  };

  // create manager and attach to editor for easy access
  const manager = new VariableManager(editor, options.initial);
  // Attach to editor instance
  editor.VariableManager = manager;

  editor.on("project:load", ({ project }) => {
    if (project.variables) manager.setState(project.variables);
  });
  editor.on("project:get", ({ project }) => {
    project.variables = manager.toJSON();
  });
}
