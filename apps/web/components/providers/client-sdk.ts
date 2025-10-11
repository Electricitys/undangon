import { PayloadSDK } from "@payloadcms/sdk";
import { SERVER_URL } from "@/components/constants";
import type { Config } from "./payload-types";

export const clientSDK = new PayloadSDK<Config>({
  baseURL: SERVER_URL,
});
