"use client";

import { Media } from "@/components/providers/payload-types";
import { useEditor } from "@grapesjs/react";
import {
  GetListResponse,
  useCreate,
  useInfiniteList,
  useList,
} from "@refinedev/core";
import { InfiniteData } from "@tanstack/react-query";

type UseAssetMediaResult = {
  data?: GetListResponse<Media>[];
  select: (asset: Media) => void;
  upload: (file: File) => Promise<Media>;
  refetch: () => void;
  pagination: {
    dataLength?: number;
    pages?: number[];
    // page: number;
    // nextPage: number;
    // limit: number;
    fetchNextPage: () => void;
    // fetchPrevPage: () => void;
    hasNextPage: boolean;
    hasPrevPage: boolean;
    // totalDocs: number;
    // totalPages: number;
    isFetchingNextPage: boolean;
  };
};

export const useAssetMedia = (): UseAssetMediaResult => {
  const editor = useEditor();

  const { mutateAsync } = useCreate<Media>({
    resource: "media",
  });

  const { result, query } = useInfiniteList<Media>({
    resource: "media",
    pagination: {
      mode: "server",
      currentPage: 1,
      pageSize: 10,
    },
  });

  const handleSelect = (asset: Media) => {
    const selected = editor.getSelected();
    if (selected && selected.is("image")) {
      selected.addAttributes({ src: asset.url });
    }
  };

  const handleUpload = async (file: File) => {
    const { data } = await mutateAsync({
      values: {
        _file: file,
        alt: `media_${file.name}`,
      },
    });
    return data;
  };

  return {
    data: result.data?.pages,
    select: handleSelect,
    upload: handleUpload,

    refetch: query.refetch,

    pagination: {
      dataLength: result.data?.pages.flat().length ?? 0,
      pages: result.data?.pageParams as any,
      // page: result.page,
      // nextPage: result.nextPage,
      // limit: result.limit,
      fetchNextPage: query.fetchNextPage,
      hasNextPage: result.hasNextPage || false,
      hasPrevPage: result.hasPreviousPage || false,
      // totalDocs: result.totalDocs,
      // totalPages: result.totalPages,
      //
      isFetchingNextPage: query.isFetchingNextPage,
    },
  };
};
