import { useEditorMaybe } from "@grapesjs/react";
import { DataRecord, DataRecordProps, DataSource } from "grapesjs";
import {
  createContext,
  FC,
  PropsWithChildren,
  useContext,
  useEffect,
  useMemo,
  useState,
  useCallback,
} from "react";

type DataSourceContextValue = {
  isLoading: boolean;
  resources: DataSource[];
  add: (id: string, records: DataRecordProps[]) => void;
  remove: (id: string) => void;
  addRecord: (source: DataSource, record: DataRecordProps) => void;
  removeRecord: (sourceId: string, recordId: string) => void;
};

const DataSourceContext = createContext<DataSourceContextValue>(null as any);

export const DataSourceProvider: FC<PropsWithChildren> = ({ children }) => {
  const editor = useEditorMaybe();
  const [resources, setResources] = useState<DataSource[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const add = useCallback(
    (id: string, records: DataRecordProps[]) => {
      editor?.DataSources.add({ id, records });
    },
    [editor],
  );

  const remove = useCallback(
    (id: string) => {
      editor?.DataSources.remove(id);
    },
    [editor],
  );

  const addRecord = useCallback(
    (source: DataSource, record: DataRecordProps) => {
      source.addRecord(record);
      source.trigger("data");
    },
    [],
  );

  const removeRecord = useCallback(
    (sourceId: string, recordId: string) => {
      const source = editor?.DataSources.get(sourceId);
      if (source) {
        source.removeRecord(recordId);
        source.trigger("data");
      }
    },
    [editor],
  );

  useEffect(() => {
    if (!editor) return;
    const { DataSources } = editor;
    const event = "data data:add data:remove data:update";

    const up = () => {
      setResources([...DataSources.getAll()]);
      setIsLoading(false);
    };

    editor.on(event, up);
    up();
    return () => {
      editor.off(event, up);
    };
  }, [editor]);

  const value = useMemo(
    () => ({
      isLoading,
      resources,
      add,
      remove,
      addRecord,
      removeRecord,
    }),
    [isLoading, resources, add, remove, addRecord, removeRecord],
  );

  return (
    <DataSourceContext.Provider value={value}>
      {children}
    </DataSourceContext.Provider>
  );
};

export const useDataSource = () => {
  const context = useContext(DataSourceContext);
  if (!context) {
    throw new Error("`useDataSource()` must be in <DataSourceProvider />");
  }
  return context;
};
