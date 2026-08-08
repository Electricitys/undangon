import { DataProvider } from "@refinedev/core";
import { convertRefineSortToPayload } from "./query-converter/sort";
import { convertRefineFilterToPayload } from "./query-converter/filter";
import { serverSideClientSDK } from "./server-side-client-sdk";
// import { useLocalStorage } from "../hooks/use-local-storage";

type ServerDataProviderProps = {
  /** Payload API key — server/service auth (bypasses per-user access rules). */
  token?: string;
  /** A logged-in user's Payload JWT — fetch runs with that user's permissions. */
  jwt?: string;
};

const serviceApiKey = (explicit?: string): string => {
  const key = explicit || process.env.SERVER_API_KEY;
  if (!key) {
    // Previously this silently sent `users API-Key undefined`, which fails as an
    // opaque 403 at request time instead of a clear misconfiguration error.
    // Nothing in the app takes this path today — public pages use the API's
    // credential-free `/public/:slug` endpoints and everything else passes a
    // user JWT. It only fires if new code asks for service-key auth.
    throw new Error(
      "A service API key is required for this call but SERVER_API_KEY is not set. " +
        "Prefer authenticating as the user (see components/providers/server-auth.ts).",
    );
  }
  return key;
};

export const serverDataProvider = (
  config?: ServerDataProviderProps,
): DataProvider => {
  const client = serverSideClientSDK();
  // Prefer the user's JWT (per-user access control) when provided; otherwise
  // fall back to the service API key for public/unauthenticated server calls.
  const authorization = config?.jwt
    ? `JWT ${config.jwt}`
    : `users API-Key ${serviceApiKey(config?.token)}`;
  const clientConfig: RequestInit = {
    headers: { Authorization: authorization },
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
    /**
     * Custom collection endpoints, called from SSR **as the user**.
     *
     * The client provider has always had this; the server one did not, so a
     * server component that needed `GET /teams/:id/entitlements` had no way to
     * ask for it without minting a service-key client — which is exactly the
     * admin-privileged credential the public pages were moved off.
     */
    custom: async (params) => {
      const res = await client.request({
        // Refine names methods in lowercase, the SDK wants them uppercase —
        // no lookup table needed, the two differ only in case.
        method: params.method.toUpperCase() as "GET" | "DELETE" | "POST" | "PUT" | "PATCH",
        path: params.url,
        args: {
          sort: convertRefineSortToPayload(params.sorters),
          where: convertRefineFilterToPayload(params.filters),
        },
        json: params.payload,
        init: clientConfig,
      });

      return { data: await res.json() };
    },
    getApiUrl: () => client.baseURL,
  };
};
