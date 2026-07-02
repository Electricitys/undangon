import { createContext, FC, PropsWithChildren, useContext } from "react";
import GjsEditor from "@grapesjs/react";
import grapesjs, {
  DeviceProperties,
  EditorConfig,
  ProjectData,
} from "grapesjs";
import { Plugin } from "@repo/editor";
import { DEFAULT_EDITOR_OPTIONS } from "./contants/default-options";
import { normalizeProjectData } from "./helper/normalize-project-data";
import { normalizeGjsEditorOptions } from "./helper/normalize-gjs-editor-options";

export type EditorProps = {
  data?: ProjectData;

  onChange?: (data: ProjectData) => void;
  onPublish?: (data: ProjectData) => void;
  onAction?: (data: ProjectData) => void;

  viewports?: DeviceProperties[];

  plugins?: Plugin[];

  editorConfig?: EditorConfig;
};

type EditorContextValue = {
  plugins: Plugin[];
};

const EditorContext = createContext<EditorContextValue | null>(null);

export const EditorProvider: FC<PropsWithChildren<EditorProps>> = (props) => {
  const data = normalizeProjectData(props.data || {});
  const options = normalizeGjsEditorOptions(
    DEFAULT_EDITOR_OPTIONS,
    { projectData: data },
    props.editorConfig || {},
  );
  const gjsPlugins = props.plugins?.map(({ plugin }) => plugin);

  return (
    <EditorContext.Provider
      value={{
        plugins: props.plugins || [],
      }}
    >
      <GjsEditor
        grapesjs={grapesjs}
        grapesjsCss="https://unpkg.com/grapesjs/dist/css/grapes.min.css"
        options={options}
        plugins={gjsPlugins}
      >
        {props.children}
      </GjsEditor>
    </EditorContext.Provider>
  );
};

export const useEditorMaybe = () => {
  const context = useContext(EditorContext);
  if (!context) {
    throw new Error("`useEditorMaybe()` must be in <EditorProvider />");
  }
  return context;
};

export const useEditor = (): EditorContextValue => {
  const context = useEditorMaybe();
  if (!context) {
    throw new Error("`useEditor()` must be in <WithEditor />");
  }
  return context;
};

export const WithEditor: FC<PropsWithChildren> = ({ children }) => {
  const editor = useEditorMaybe();

  return editor ? children : null;
};
