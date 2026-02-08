import { DataProvider } from "@refinedev/core";
import { convertRefineSortToPayload } from "./query-converter/sort";
import { convertRefineFilterToPayload } from "./query-converter/filter";
import { serverSideClientSDK } from "./server-side-client-sdk";
// import { useLocalStorage } from "../hooks/use-local-storage";

type ServerDataProviderProps = {
  token?: string;
};

export const serverDataProvider = (
  config?: ServerDataProviderProps,
): DataProvider => {
  const client = serverSideClientSDK();
  const token = config?.token || process.env.SERVER_API_KEY;
  const clientConfig: RequestInit = {
    // credentials: "include",
    headers: { Authorization: `users API-Key ${token}` },
  };
  return {
    create: async (props) => {
      const resource = props.resource as any;
      const values = props.variables as any;
      const file = values._file;
      delete values._files;
      const res = await client.create(
        {
          collection: resource,
          data: values,
          file,
        },
        clientConfig,
      );
      return res;
    },
    update: async (props) => {
      const resource = props.resource as any;
      const values = props.variables as any;
      const file = values._file;
      delete values._files;
      const res = await client.update(
        {
          collection: resource,
          id: props.id,
          data: values,
          file,
        },
        clientConfig,
      );
      return res;
    },
    deleteOne: async (props) => {
      const resource = props.resource as any;
      const res = await client.delete(
        {
          collection: resource,
          id: props.id,
        },
        clientConfig,
      );
      return { data: res };
    },
    getOne: async (props) => {
      const resource = props.resource as any;
      const select = props.meta?.select as { [k: string]: boolean };
      const depth = props.meta?.depth as number;
      const result: any = {
        data: null,
      };
      if (props.meta?.slug) {
        const res = await client.find(
          {
            collection: resource,
            where: {
              slug: {
                equals: props.meta?.slug,
              },
            },
            select: select as any,
            depth,
          },
          clientConfig,
        );
        result.data = res.docs[0];
      } else {
        const res = await client.findByID(
          {
            collection: resource,
            id: props.id,
            select: select as any,
            depth,
          },
          clientConfig,
        );
        result.data = res;
      }

      return result;
    },
    getList: async (props) => {
      const resource = props.resource as any;
      const select = props.meta?.select as { [k: string]: boolean };
      const depth = props.meta?.depth as number;
      const res = await client.find(
        {
          collection: resource,
          sort: convertRefineSortToPayload(props.sorters),
          where: convertRefineFilterToPayload(props.filters),
          select: select as any,
          depth,
        },
        clientConfig,
      );
      return {
        data: res.docs,
        total: res.totalDocs,
      };
    },
    getApiUrl: () => client.baseURL,
  };
};
