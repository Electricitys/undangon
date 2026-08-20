"use client";

import { use } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { EditorWrapper } from "./editor";
import { isFixtureName } from "./fixture";

const queryClient = new QueryClient();

/**
 * `?fixture=template` loads a seeded document instead of the bare starter page —
 * the only way to exercise the designer-side panels without a session or a
 * database. Anything else in the parameter is ignored rather than erroring: this
 * is a development route, and a typo should give you the ordinary page.
 */
export default function IndexPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const fixture = use(searchParams).fixture;

  return (
    <QueryClientProvider client={queryClient}>
      <EditorWrapper fixture={isFixtureName(fixture) ? fixture : undefined} />
    </QueryClientProvider>
  );
}
