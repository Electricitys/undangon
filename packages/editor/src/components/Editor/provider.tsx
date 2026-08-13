import {
  createContext,
  Dispatch,
  FC,
  PropsWithChildren,
  SetStateAction,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import GjsEditor, {
  WithEditor as GjsWithEditor,
  useEditorMaybe as useGjsEditorMaybe,
} from "@grapesjs/react";
import grapesjs, { DeviceProperties, Editor, EditorConfig } from "grapesjs";
import { Plugin } from "@repo/editor";
import { DEFAULT_EDITOR_OPTIONS } from "./constants/default-options";
import { normalizeProjectData } from "./helper/normalize-project-data";
import { normalizeGjsEditorOptions } from "./helper/normalize-gjs-editor-options";
import { useDisclosure } from "@repo/editor/hooks/use-disclosure";
import { StyleManagerConfig } from "./components/StyleManager";

export type ProjectMeta = {
  title: string;
  state: "draft" | "production";
};

export type ProjectData = ProjectMeta & {
  pages?: any[];
  assets?: any[];
  styles?: any[];
  fontFamilies?: any[];
  [key: string]: any;
};

export type EditorProps = {
  data?: ProjectData;

  onPreview?: (data: ProjectData, editor: Editor) => void;
  onPublish?: (data: ProjectData, editor: Editor) => Promise<void>;
  onSave?: (data: ProjectData, editor: Editor) => Promise<void>;
  onExit?: (data: ProjectData, editor: Editor) => Promise<void>;

  viewports?: DeviceProperties[];

  plugins?: Plugin[];

  editorConfig?: EditorConfig;

  styleManager?: StyleManagerConfig;
};

type EditorContextValue = {
  meta: ProjectMeta;
  setMeta: Dispatch<SetStateAction<ProjectMeta>>;
  getData: () => ProjectData | null;
  plugins: Plugin[];
  isComponentSelected: boolean;

  styleManager?: StyleManagerConfig;
};

const EditorContext = createContext<EditorContextValue | null>(null);

export const EditorProvider: FC<PropsWithChildren<EditorProps>> = ({
  children,
  ...props
}) => {
  const data = useMemo(
    () => normalizeProjectData(props.data || {}),
    [props.data],
  );

  const options = useMemo(
    () =>
      normalizeGjsEditorOptions(
        DEFAULT_EDITOR_OPTIONS,
        { projectData: data },
        props.viewports ? { deviceManager: { devices: props.viewports } } : {},
        props.editorConfig || {},
      ),
    [data, props.viewports, props.editorConfig],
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

  const plugins = props.plugins ?? [];

  const [
    isComponentSelected,
    { open: selectComponent, close: deselectComponent },
  ] = useDisclosure(false);

  const [meta, setMeta] = useState<ProjectMeta>({
    title: props.data?.title || "Untitled",
    state: props.data?.state || "draft",
  });

  // Keep the latest meta and callbacks in refs so the command effect can
  // register once (on `editor`) without capturing stale closures.
  const metaRef = useRef(meta);
  const propsRef = useRef(props);
  useEffect(() => {
    metaRef.current = meta;
    propsRef.current = props;
  });

  const getData = (): ProjectData | null => {
    if (!editor) return null;
    return { ...(editor.getProjectData() as ProjectData), ...meta };
  };

  useEffect(() => {
    if (!editor) {
      return;
    }

    const handleComponentSelected = () => {
      selectComponent();
    };
    const handleComponentDeselected = () => {
      deselectComponent();
    };

    editor.on("component:selected", handleComponentSelected);
    editor.on("component:deselected", handleComponentDeselected);
    return () => {
      editor.off("component:selected", handleComponentSelected);
      editor.off("component:deselected", handleComponentDeselected);
    };
  }, [editor]);

  useEffect(() => {
    if (!editor) {
      return;
    }

    const getData = (em: Editor): ProjectData => ({
      ...(em.getProjectData() as ProjectData),
      ...metaRef.current,
    });

    const Command = editor.Commands;

    Command.add("core:save", {
      run: async (em) => {
        // `stop` in a `finally`, because a rejected `onSave` used to leave the
        // command running and the rejection unobserved — no toast, no console
        // entry, and a designer who believed the save had gone through. That is
        // how `serializeBlock`'s guards, whose whole job is to refuse a save,
        // managed to refuse it silently. Rethrown so the caller can report it.
        try {
          await propsRef.current.onSave?.(getData(em), em);
        } finally {
          Command.stop("core:save");
        }
      },
      stop: async () => {},
    });

    Command.add("core:publish", {
      run: async (
        em,
        sender,
        options: {
          state: "production" | "draft";
        },
      ) => {
        const data = getData(em);
        const previous = metaRef.current.state;
        data.state = options.state || previous;
        // Optimistic, so the button stops inviting a second click mid-flight —
        // but it has to be rolled back, because a top bar reading "Unpublish"
        // over a document that is still a draft is worse than a slow button.
        setMeta((prev) => ({ ...prev, state: data.state }));
        try {
          await propsRef.current.onPublish?.(data, em);
        } catch {
          setMeta((prev) => ({ ...prev, state: previous }));
        } finally {
          Command.stop("core:publish");
        }
      },
      stop: async () => {},
    });

    Command.add("core:preview", {
      run: async (em) => {
        propsRef.current.onPreview?.(getData(em), em);
        Command.stop("core:preview");
      },
      stop: async () => {},
    });

    Command.add("core:exit-project", {
      run: async (em) => {
        await propsRef.current.onExit?.(getData(em), em);
        Command.stop("core:exit-project");
      },
      stop: async () => {},
    });
  }, [editor]);

  return (
    <EditorContext.Provider
      value={{
        meta,
        setMeta,
        getData,
        plugins,
        isComponentSelected,

        styleManager: props.styleManager,
      }}
    >
      {props.children}
    </EditorContext.Provider>
  );
};

/** Returns the editor context, or `null` when rendered outside `<Editor />`. */
export const useEditorMaybe = (): EditorContextValue | null =>
  useContext(EditorContext);

/** Returns the editor context; throws when rendered outside `<Editor />`. */
export const useEditor = (): EditorContextValue => {
  const context = useEditorMaybe();
  if (!context) {
    throw new Error("`useEditor()` must be used within `<Editor />`");
  }
  return context;
};

export const WithEditor: FC<PropsWithChildren> = ({ children }) => {
  const editor = useEditorMaybe();

  return editor ? <GjsWithEditor>{children}</GjsWithEditor> : null;
};
