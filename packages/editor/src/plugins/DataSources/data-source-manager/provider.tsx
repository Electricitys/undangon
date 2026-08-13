import { useEditorMaybe } from "@grapesjs/react";
import {
  DataRecord,
  DataRecordProps,
  DataSource,
  DataSourceSchema,
} from "grapesjs";
import { updateDataRecord } from "../../../data-sources/update-record";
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
        records,
        // Defaults must not win over an explicit `schema` in `options`, and a
        // caller that passes none should still get a usable starting field.
        // (`uniqueColumn` used to be passed here; GrapesJS 0.23 has no such
        // option — records are keyed by `DataRecord.id` — so it was dead weight
        // being written into every saved project.)
        schema: { name: { type: "string", control: "text" } },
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

  const addRecord = useCallback(
    (sourceId: string, record: DataRecordProps) => {
      const source = editor?.DataSources.get(sourceId);
      if (source) {
        source.addRecord(record);
        source.trigger("data");
      }
    },
    // `editor` was missing from the dependency list, so this closed over the
    // first render's `undefined` editor and silently did nothing.
    [editor],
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

  // Delegates, rather than reimplementing: the same two lines are needed by
  // `useRecordField`, which renders in panels that are not inside this provider.
  const updateRecord = useCallback(
    (record: DataRecord, attributes: Record<string, any>) =>
      updateDataRecord(record, attributes),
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
    const event = "data data:add data:remove data:update data:path";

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
      getRecord,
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
