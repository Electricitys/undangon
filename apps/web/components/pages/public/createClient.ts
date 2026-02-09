import { serverSideClientSDK } from "@/components/providers/server-side-client-sdk";
import { serverDataProvider } from "@/components/providers/server-side-data-provider";

export const createClient = async () => {
  const settings = await serverSideClientSDK().findGlobal({
    slug: "settings-global",
  });

  const client = serverDataProvider({
    token: settings.privateApiKey,
  });
  return { settings, client };
};
