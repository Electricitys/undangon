import { useToggle } from "@repo/editor/hooks/use-toggle";
import { IndexedPlugin } from "@repo/editor";
import {
  createContext,
  FC,
  PropsWithChildren,
  ReactElement,
  useContext,
} from "react";
import { useEditor } from "@repo/editor";

type SidebarContextProps = {
  defaultValue?: string;
};

type SidebarContextValue = {
  selected?: string;
  set: (value?: string) => void;
  toggle: (value: string) => void;
  isSelected: (value: string) => boolean;

  plugins: IndexedPlugin[];
};

const EditorSidebarContext = createContext<SidebarContextValue>(null as any);

export const EditorSidebarContextProvider: FC<
  PropsWithChildren<SidebarContextProps>
> = ({ children, defaultValue }) => {
  const { plugins } = useEditor();
  const [selected, toggle, set] = useToggle(defaultValue);
  const isSelected = (value: string) => selected === value;

  const indexedPlugins = plugins.filter(
    ({ render }) => !!render,
  ) as IndexedPlugin[];

  return (
    <EditorSidebarContext.Provider
      value={{
        selected,
        set,
        toggle,
        isSelected,
        plugins: indexedPlugins,
      }}
    >
      {children}
    </EditorSidebarContext.Provider>
  );
};

export const useEditorSidebarContext = () => {
  const context = useContext(EditorSidebarContext);
  if (!context) {
    throw new Error(
      "`useLeftSidebarContext()` must be inside of `<LeftSidebarContextProvider/>`",
    );
  }
  return context;
};
