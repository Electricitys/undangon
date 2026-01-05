"use client";

import { PayloadSDK } from "@payloadcms/sdk";
import { SERVER_URL } from "@/components/constants";
import type { Config } from "./payload-types";

export const clientSDK = ({ url }: { url: string }) =>
  new PayloadSDK<Config>({
    baseURL: url || SERVER_URL,
  });
