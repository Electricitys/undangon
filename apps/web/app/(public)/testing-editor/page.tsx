"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { EditorWrapper } from "./editor";

const queryClient = new QueryClient();

export default function IndexPage() {
  return (
    <QueryClientProvider client={queryClient}>
      <EditorWrapper />
    </QueryClientProvider>
  );
}
