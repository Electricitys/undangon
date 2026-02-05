"use client";

import { PayloadSDK } from "@payloadcms/sdk";
import { SERVER_URL } from "../constants";
import { PayloadClientConfig } from "./server-side-client-sdk";

export const clientSDK = () => {
  const origin =
    typeof window !== "undefined"
      ? `${window.location.origin}/api`
      : SERVER_URL;
  return new PayloadSDK<PayloadClientConfig>({
    baseURL: origin,
  });
};
