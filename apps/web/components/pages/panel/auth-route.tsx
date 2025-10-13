"use client";

import { Authenticated } from "@refinedev/core";
import { usePathname } from "next/navigation";

export default function AuthRouteLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <Authenticated
      key={"main"}
      loading={<div>loading ...</div>}
      redirectOnFail={`/login`}
    >
      {children}
    </Authenticated>
  );
}
