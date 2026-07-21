import { ReactElement, ReactNode } from "react";
import { Plugin as GjsPlugin } from "grapesjs";

export type Plugin = {
  name: string;
  label?: string;
  icon: ReactNode;
  renderToCanvas?: () => ReactElement;
  render?: () => ReactElement;
  plugin?: GjsPlugin;
  overrides?: Record<string, any>;
};

export type IndexedPlugin = Omit<Plugin, "render"> & {
  render: () => ReactElement;
};
