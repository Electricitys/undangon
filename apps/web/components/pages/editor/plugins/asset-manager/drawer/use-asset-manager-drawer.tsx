import { Media } from "@/components/providers/payload-types";
import { useCreate } from "@refinedev/core";

export const useAssetManagerDrawer = () => {
  const { mutateAsync } = useCreate<Media>({
    resource: "media",
  });

  const uploadFile = async (file: File) => {
    const { data } = await mutateAsync({
      values: {
        _file: file,
        alt: `media_${file.name}`
      },
    });
    return data;
  };

  return {
    uploadFile,
  };
};
