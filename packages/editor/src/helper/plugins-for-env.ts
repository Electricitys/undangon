import { Plugin, PluginEnv } from "../types/plugin";

/**
 * Selects the plugins whose GrapesJS init fn (`plugin`) should run in `env`.
 * A plugin with no `environments` defaults to editor-only.
 */
export const pluginsForEnv = (plugins: Plugin[], env: PluginEnv): Plugin[] =>
  plugins.filter(
    (p) => p.plugin && (p.environments ?? ["editor"]).includes(env),
  );
