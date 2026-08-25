"use client";

import { PayloadSDK } from "@payloadcms/sdk";
import type { Config } from "./payload-types";

/**
 * Payload SDK for the browser.
 *
 * The browser talks to the API through the web app's **own origin**, because
 * `proxy.ts` rewrites `/api/*` to the internal address at request time. That is
 * why there is no `NEXT_PUBLIC_SERVER_URL` any more: the public API origin was
 * never actually read here, and baking it into the bundle meant a wrong value
 * could only be fixed by rebuilding the image.
 *
 * The `typeof window === "undefined"` branch is only reached while this client
 * component is being server-rendered, and no request is issued from it there —
 * it exists so `baseURL` is a usable string. `process.env.SERVER_URL` is the
 * runtime internal address (asserted at boot by `instrumentation.ts`); the
 * `"/api"` fallback covers the case where Next does not resolve a
 * non-`NEXT_PUBLIC_` variable inside a client-boundary module, which would
 * otherwise put `undefined` into the URL.
 */
export const clientSDK = () => {
  const origin =
    typeof window !== "undefined"
      ? `${window.location.origin}/api`
      : process.env.SERVER_URL || "/api";
  return new PayloadSDK<Config>({
    baseURL: origin,
  });
};
