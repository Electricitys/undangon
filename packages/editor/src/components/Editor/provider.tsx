import {
  createContext,
  FC,
  PropsWithChildren,
  useContext,
  useEffect,
} from "react";
import GjsEditor, {
  WithEditor as GjsWithEditor,
  useEditorMaybe as useGjsEditorMaybe,
} from "@grapesjs/react";
import grapesjs, {
  CommandCallEventData,
  DataRecordProps,
  DataSource,
  DeviceProperties,
  EditorConfig,
  ProjectData as GjsProjectData,
} from "grapesjs";
import { Plugin } from "@repo/editor";
import { DEFAULT_EDITOR_OPTIONS } from "./contants/default-options";
import { normalizeProjectData } from "./helper/normalize-project-data";
import { normalizeGjsEditorOptions } from "./helper/normalize-gjs-editor-options";

export type EditorActionsType = "publish" | "change" | "save";

export type ProjectData = {
  title: string;
  state: "draft" | "production";
  pages?: any[];
  assets?: any[];
  styles?: any[];
  [key: string]: any;
};

export type EditorProps = {
  data?: ProjectData;

  onChange?: (data: ProjectData) => void;
  onPreview?: (data: ProjectData) => void;
  onPublish?: (data: ProjectData) => Promise<void>;
  onSave?: (data: ProjectData) => Promise<void>;
  onAction?: (action: EditorActionsType, data: ProjectData) => void;

  viewports?: DeviceProperties[];

  plugins?: Plugin[];

  editorConfig?: EditorConfig;
};

type EditorContextValue = {
  getData: () => ProjectData | null;
  plugins: Plugin[];
};

const EditorContext = createContext<EditorContextValue | null>(null);

export const EditorProvider: FC<PropsWithChildren<EditorProps>> = ({
  children,
  ...props
}) => {
  const data = normalizeProjectData(props.data || {});
  const options = normalizeGjsEditorOptions(
    DEFAULT_EDITOR_OPTIONS,
    { projectData: data },
    props.editorConfig || {},
  );
  const gjsPlugins = props.plugins?.map(({ plugin }) => plugin);

  return (
    <GjsEditor
      grapesjs={grapesjs}
      grapesjsCss="https://unpkg.com/grapesjs/dist/css/grapes.min.css"
      options={options}
      plugins={gjsPlugins}
    >
      <EditorInner {...props} data={data}>
        {children}
      </EditorInner>
    </GjsEditor>
  );
};

const EditorInner: FC<PropsWithChildren<EditorProps>> = (props) => {
  const editor = useGjsEditorMaybe();
  const getData = () => {
    if (!editor) return null;
    return editor.getProjectData() as ProjectData;
  };

  useEffect(() => {
    if (!editor) {
      return;
    }

    const handleDataUpdate = () => {
      // console.log("DATA", editor.getProjectData());
    };

    const Command = editor.Commands;

    Command.add("core:save", {
      run: async (em, sender) => {
        await props.onSave?.(em.getProjectData() as ProjectData);
        Command.stop("core:save");
      },
      stop: async (em, sender) => {},
    });

    Command.add("core:publish", {
      run: async (em, sender) => {
        await props.onPublish?.(em.getProjectData() as ProjectData);
        Command.stop("core:publish");
      },
      stop: async (em, sender) => {},
    });

    Command.add("core:preview", {
      run: async (em, sender) => {
        props.onPreview?.(em.getProjectData() as ProjectData);
        Command.stop("core:preview");
      },
      stop: async (em, sender) => {},
    });

    editor.on("update", handleDataUpdate);
    return () => {
      editor.off("update", handleDataUpdate);
    };
  }, [editor]);

  return (
    <EditorContext.Provider
      value={{
        getData,
        plugins: props.plugins || [],
      }}
    >
      {props.children}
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

  return editor ? <GjsWithEditor>{children}</GjsWithEditor> : null;
};
