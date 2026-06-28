import { EditorConfig } from "grapesjs";

export const normalizeGjsEditorOptions = (
  ...args: EditorConfig[]
): EditorConfig => {
  const data = args.reduce((acc, curr) => ({ ...acc, ...curr }), {});
  return data;
};
