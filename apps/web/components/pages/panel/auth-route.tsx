"use client";

import { Authenticated } from "@refinedev/core";
import { usePathname } from "next/navigation";

export default function AuthRouteLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const pathname = usePathname();
  console.log(pathname);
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
