"use client";

import localFont from "next/font/local";
import "../globals.css";
import { Refine } from "@refinedev/core";
import routerProvider from "@refinedev/nextjs-router";
import { dataProvider } from "@/components/providers/data-provider";
import { authProvider } from "@/components/providers/auth-provider";
import { useNotificationProvider } from "@/components/refine-ui/notification/use-notification-provider";
import { Toaster } from "@/components/refine-ui/notification/toaster";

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
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable}`}>
        <Refine
          options={{
            disableTelemetry: true,
          }}
          authProvider={authProvider()}
          dataProvider={dataProvider()}
          routerProvider={routerProvider}
          notificationProvider={useNotificationProvider}
          resources={[
            {
              name: "users",
              list: "/users",
              show: "/users/show/:id",
              create: "/users/create",
            },
            {
              name: "templates",
              list: "/templates",
              show: "/templates/show/:id",
              create: "/templates/create",
            },
            {
              name: "invitations",
              list: "/invitations",
              show: "/invitations/show/:id",
              create: "/invitations/create",
            },
          ]}
        >
          {children}
        </Refine>
        <Toaster />
      </body>
    </html>
  );
}
