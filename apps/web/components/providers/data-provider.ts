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
      const res = await client.findByID(
        {
          collection: resource,
          id: props.id,
        },
        { headers: { Authorization: `JWT ${token}` } }
      );
      return {
        data: res,
      };
    },

    create: async (props) => {
      const resource = props.resource as any;
      const values = props.variables as any;
      const res = await client.create(
        {
          collection: resource,
          data: values,
        },
        { headers: { Authorization: `JWT ${token}` } }
      );
      return res;
    },
    update: async () => {
      throw new Error("Not implemented");
    },
    deleteOne: async () => {
      throw new Error("Not implemented");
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
