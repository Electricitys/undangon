import packageData from "./package.json" with { type: "json" };

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: process.platform === "win32" ? undefined : "standalone",
  /**
   * The published-page Tailwind compiler (`components/pages/public/tailwind-runtime.ts`)
   * imports `@tailwindcss/node`, which reaches native `.node` bindings through
   * `lightningcss` and `@tailwindcss/oxide` via a computed `require()`.
   * Turbopack cannot trace that, and the failure is not a build error — it is a
   * **500 on every published invitation**, because the module sits in the import
   * graph of `app/(public)/i/[slug]/page.tsx`.
   *
   * Leaving these external keeps them as ordinary Node requires at runtime.
   */
  serverExternalPackages: [
    "@tailwindcss/node",
    "@tailwindcss/oxide",
    "lightningcss",
  ],
  env: {
    NEXT_PUBLIC_APP_VERSION: packageData.version,
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "placehold.co",
        pathname: "/**",
      },
      {
        hostname: "localhost",
        pathname: "/**",
      },
    ],
  },
};

export default nextConfig;
