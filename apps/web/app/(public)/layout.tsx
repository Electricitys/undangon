import type { Metadata } from "next";
import localFont from "next/font/local";
import "../globals.css";
import { APP_DESCRIPTION, APP_NAME } from "@/components/constants";
import { SITE_URL } from "@/components/pages/legal/legal-meta";

const geistSans = localFont({
  src: "../fonts/GeistVF.woff",
  variable: "--font-geist-sans",
});
const geistMono = localFont({
  src: "../fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  /* Lets child routes use relative canonical/OG URLs and resolves social images. */
  metadataBase: new URL(SITE_URL),
  title: {
    default: APP_NAME || "Undangon — Digital Invitation",
    /* Child pages supply their own full title; this covers any that don't. */
    template: `%s · ${APP_NAME || "Undangon"}`,
  },
  description:
    APP_DESCRIPTION ||
    "Design, personalise and publish digital invitations in your browser.",
  applicationName: APP_NAME || "Undangon",
  robots: { index: true, follow: true },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable}`}>
        {children}
      </body>
    </html>
  );
}
