import { PayloadSDK } from "@payloadcms/sdk";
import type { Config } from "./payload-types";

/**
 * Payload SDK for server-side use.
 *
 * On the server it talks to the API **directly** via the server-only
 * `SERVER_URL` (e.g. `http://api:3001/api` in Docker). It used to fall back to
 * the public `NEXT_PUBLIC_SERVER_URL`, which made server-rendered requests
 * hairpin back through the web app's own `/api` proxy — an extra hop that also
 * required the public origin to be reachable from inside the container.
 *
 * That fallback is gone along with the variable. The non-null assertion is
 * backed by `instrumentation.ts`, which refuses to boot the server without
 * `SERVER_URL`, so an unset value is an outage at startup rather than a
 * confusing per-request failure here.
 */
export const serverSideClientSDK = () => {
  const baseURL =
    typeof window !== "undefined"
      ? `${window.location.origin}/api`
      : process.env.SERVER_URL!;

  return new PayloadSDK<Config>({ baseURL });
};
