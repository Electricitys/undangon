"use client";

import { LibraryBigIcon } from "lucide-react";
import BlockDragProvider from "../block-drag-provider";
import { BlockLibraryContent } from "./content";

export const BlockLibrarySidebar = () => (
  <div className="flex h-full min-h-0 flex-col">
    <h2 className="flex h-11 shrink-0 items-center gap-2 border-b px-2 text-sm">
      <LibraryBigIcon className="size-4" />
      Library
    </h2>
    <BlockDragProvider>
      {(drag) => <BlockLibraryContent drag={drag} />}
    </BlockDragProvider>
  </div>
);
