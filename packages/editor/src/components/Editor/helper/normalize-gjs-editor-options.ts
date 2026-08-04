import { EditorConfig } from "grapesjs";

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Recursively merges editor config objects left-to-right. Nested plain objects
 * are merged (so e.g. passing a partial `canvas` no longer clobbers the default
 * `canvas.styles`/`canvas.scripts`); arrays and primitives are replaced.
 */
export const normalizeGjsEditorOptions = (
  ...args: EditorConfig[]
): EditorConfig => {
  const merge = (
    target: Record<string, any>,
    source: Record<string, any>,
  ): Record<string, any> => {
    for (const key of Object.keys(source)) {
      const nextValue = source[key];
      const prevValue = target[key];
      target[key] =
        isPlainObject(prevValue) && isPlainObject(nextValue)
          ? merge({ ...prevValue }, nextValue)
          : nextValue;
    }
    return target;
  };

  return args.reduce<Record<string, any>>(
    (acc, curr) => (curr ? merge(acc, curr) : acc),
    {},
  ) as EditorConfig;
};
