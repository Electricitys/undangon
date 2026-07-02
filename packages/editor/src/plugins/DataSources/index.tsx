import { Plugin } from "@repo/editor";
import { VariableIcon } from "lucide-react";
import { DataSourcePluginContent } from "./content";
import GjsDataSourcePlugin from "./grapesjs-plugin";

export const PluginDataSources: Plugin = {
  name: "data-sources",
  label: "Data Sources",
  icon: <VariableIcon />,
  render: () => <DataSourcePluginContent />,
  plugin: GjsDataSourcePlugin,
};
