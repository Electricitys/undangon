"use client";

import { DataProvider } from "@refinedev/core";
import { clientSDK } from "./client-sdk";
import { convertRefineSortToPayload } from "./query-converter/sort";
import { convertRefineFilterToPayload } from "./query-converter/filter";
import { useLocalStorage } from "../hooks/use-local-storage";

export const dataProvider = (): DataProvider => {
  const client = clientSDK;
  const [token] = useLocalStorage("undangon-token", "");
  return {
    getOne: async (props) => {
      const resource = props.resource as any;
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
          },
          { headers: { Authorization: `JWT ${token}` } }
        );
        result.data = res.docs[0];
      } else {
        const res = await client.findByID(
          {
            collection: resource,
            id: props.id,
          },
          { headers: { Authorization: `JWT ${token}` } }
        );
        result.data = res;
      }

      return result;
    },

    create: async (props) => {
      const resource = props.resource as any;
      const values = props.variables as any;
      const file = values._file;
      const res = await client.create(
        {
          collection: resource,
          data: values,
          file,
        },
        { headers: { Authorization: `JWT ${token}` } }
      );
      return res;
    },
    update: async (props) => {
      const resource = props.resource as any;
      const values = props.variables as any;
      const res = await client.update(
        {
          collection: resource,
          id: props.id,
          data: values,
        },
        { headers: { Authorization: `JWT ${token}` } }
      );
      return {
        data: res,
      };
    },
    deleteOne: async (props) => {
      const resource = props.resource as any;
      const res = await client.delete(
        {
          collection: resource,
          id: props.id,
        },
        { headers: { Authorization: `JWT ${token}` } }
      );
      return { data: res };
    },
    getList: async (props) => {
      const resource = props.resource as any;
      const q = {
        collection: resource,
        sort: convertRefineSortToPayload(props.sorters),
        where: convertRefineFilterToPayload(props.filters),
      };
      const res = await client.find(q, {
        headers: { Authorization: `JWT ${token}` },
      });
      console.log(res);
      return {
        data: res.docs,
        total: res.totalDocs,
      };
    },
    getApiUrl: () => client.baseURL,
  };
};
