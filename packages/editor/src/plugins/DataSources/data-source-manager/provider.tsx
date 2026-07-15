import { useEditorMaybe } from "@grapesjs/react";
import {
  DataRecord,
  DataRecordProps,
  DataSource,
  DataSourceSchema,
} from "grapesjs";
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
  add: (
    id: number | string,
    records: DataRecordProps[],
    options?: Partial<{
      label: string;
      schema: DataSourceSchema;
    }>,
  ) => void;
  remove: (id: number | string) => void;
  getRecord: (sourceId: string, recordId: string) => DataRecord | null;
  addRecord: (sourceId: string, record: DataRecordProps) => void;
  removeRecord: (sourceId: string, recordId: string) => void;
  updateRecord: (record: DataRecord, attributes: Record<string, any>) => void;
  sync: () => void;
};

const DataSourceContext = createContext<DataSourceContextValue>(null as any);

export const DataSourceProvider: FC<PropsWithChildren> = ({ children }) => {
  const editor = useEditorMaybe();
  const [resources, setResources] = useState<DataSource[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const add = useCallback(
    (
      id: string,
      records: DataRecordProps[],
      options?: Partial<{
        label: string;
        schema: DataSourceSchema;
      }>,
    ) => {
      editor?.DataSources.add({
        id,
        uniqueColumn: "id",
        records,
        schema: { id: { type: "string" }, name: { type: "string" } },
        ...options,
      });
    },
    [editor],
  );

  const remove = useCallback(
    (id: string) => {
      editor?.DataSources.remove(id);
    },
    [editor],
  );

  const getRecord = useCallback(
    (sourceId: string, recordId: string) => {
      const source = editor?.DataSources.get(sourceId);
      if (source) {
        return source.getRecord(recordId);
      } else {
        return null;
      }
    },
    [editor],
  );

  const addRecord = useCallback((sourceId: string, record: DataRecordProps) => {
    const source = editor?.DataSources.get(sourceId);
    console.log("ADD", source);
    if (source) {
      source.addRecord(record);
      source.trigger("data");
    }
  }, []);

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

  const updateRecord = useCallback(
    (record: DataRecord, attributes: Record<string, any>) => {
      record.set(attributes);
      record.collection?.trigger("data");
    },
    [],
  );

  const sync = useCallback(() => {
    if (!editor) return;
    const allSources = editor.DataSources.getAll();
    allSources.forEach((source) => source.trigger("data"));
    // source.trigger("data"); // Notifies the plugin to sync components on the canvas
    // setResources([...allSources]);
    // setIsLoading(false);
  }, [editor]);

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
    () =>
      ({
        isLoading,
        resources,
        add,
        remove,
        getRecord,
        addRecord,
        removeRecord,
        updateRecord,
        sync,
      }) as DataSourceContextValue,
    [
      isLoading,
      resources,
      add,
      remove,
      addRecord,
      removeRecord,
      updateRecord,
      sync,
    ],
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
