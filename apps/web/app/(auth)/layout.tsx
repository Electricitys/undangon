"use client";

import localFont from "next/font/local";
import "../globals.css";
import { Refine } from "@refinedev/core";
import routerProvider from "@refinedev/nextjs-router";
import { dataProvider } from "@/components/providers/data-provider";
import { authProvider } from "@/components/providers/auth-provider";
import { useNotificationProvider } from "@/components/refine-ui/notification/use-notification-provider";
import { Toaster } from "@/components/refine-ui/notification/toaster";
import { Suspense, useMemo } from "react";
import dayjs from "dayjs";
import dayjsDuration from "dayjs/plugin/duration";
import dayjsRelativeTime from "dayjs/plugin/relativeTime";
// import { ThemeProvider } from "@/components/refine-ui/theme/theme-provider";
dayjs.extend(dayjsDuration);
dayjs.extend(dayjsRelativeTime);

const geistSans = localFont({
  src: "../fonts/GeistVF.woff",
  variable: "--font-geist-sans",
});
const geistMono = localFont({
  src: "../fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Stable provider identities — these were re-instantiated on every render.
  const auth = useMemo(() => authProvider(), []);
  const data = useMemo(() => dataProvider(), []);

  return (
    <html lang="en">
      {/* <ThemeProvider defaultTheme="system" storageKey="rf-ui-theme"> */}
      <body className={`${geistSans.variable} ${geistMono.variable}`}>
        <Suspense>
          <Refine
            options={{
              disableTelemetry: true,
            }}
            authProvider={auth}
            dataProvider={data}
            routerProvider={routerProvider}
            notificationProvider={useNotificationProvider}
            resources={[
              {
                name: "users",
                list: "/users",
                edit: "/users/edit/:id",
                create: "/users/create",
              },
              {
                name: "templates",
                list: "/templates",
                edit: "/templates/edit/:id",
                create: "/templates/create",
              },
              {
                name: "invitations",
                list: "/invitations",
                edit: "/invitations/edit/:id",
                create: "/invitations/create",
              },
              {
                // No `create` route: a block is *captured*, not authored from a
                // blank page — either from a selection on the canvas ("Save as
                // block") or by duplicating one you already have. A create form
                // would produce an empty block, which is the one thing
                // `blockSubmissionProblems` refuses to list.
                name: "blocks",
                list: "/blocks",
                edit: "/blocks/edit/:id",
                meta: { label: "Blocks" },
              },
              {
                // Packs *are* authored from a blank page: a pack is a list of
                // blocks and a price, with no design of its own.
                name: "block-packs",
                list: "/blocks/packs",
                edit: "/blocks/packs/edit/:id",
                create: "/blocks/packs/create",
                meta: { label: "Block packs" },
              },
              {
                // No routes of its own: a guest only ever exists in the context
                // of one invitation, so the list, the form and the composer all
                // live on that invitation's Guests tab. Registered so
                // `useList({ resource: "guests" })` resolves — the same reason
                // `plans` is registered below.
                name: "guests",
                meta: { label: "Guests" },
              },
              {
                // Same reasoning as `guests`: a wish only exists in the context
                // of one invitation, so it is moderated from that invitation's
                // Wishes tab and has no routes of its own.
                name: "wishes",
                meta: { label: "Wishes" },
              },
              {
                // No create/edit routes: uploading and deleting happen inline
                // on the library page (and in the editor), so a separate form
                // page would be a second way to do the same thing.
                name: "media",
                list: "/media",
                meta: { label: "Assets" },
              },
              {
                name: "teams",
                list: "/teams",
                edit: "/teams/edit/:id",
              },
              {
                // The default content fields a template of a given category
                // starts with. No route of its own, for exactly the reason
                // `plans` has none: structural, rarely-touched platform data
                // that operators edit in Payload admin.
                name: "content-field-presets",
                meta: { label: "Content field presets" },
              },
              // Billing. `plans` has no route of its own: the price list is
              // structural and rare, so operators edit it in Payload admin
              // rather than through a CRUD page nobody would maintain. It is
              // registered so `useList({ resource: "plans" })` resolves.
              { name: "plans", meta: { label: "Plans" } },
              {
                name: "orders",
                list: "/admin/orders",
                meta: { label: "Orders" },
              },
              {
                name: "subscriptions",
                list: "/admin/subscriptions",
                meta: { label: "Subscriptions" },
              },
              // Marketplace. `template-usages` is append-only and has no route of
              // its own — it is read by the studio earnings report.
              { name: "licenses", meta: { label: "Licenses" } },
              { name: "template-usages", meta: { label: "Template usage" } },
              { name: "block-usages", meta: { label: "Block usage" } },
              // In-app notifications. Reached from the bell in `PanelHeader`, not
              // from the sidebar — a nav row would duplicate the bell and add a
              // `can()` predicate that has to agree with a route guard that does
              // not exist, since `requireAuth()` is the only gate this needs.
              {
                name: "notifications",
                list: "/notifications",
                meta: { label: "Notifications" },
              },
            ]}
          >
            {children}
          </Refine>
          <Toaster />
        </Suspense>
      </body>
      {/* </ThemeProvider> */}
    </html>
  );
}
