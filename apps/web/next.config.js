/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    const server = process.env.SERVER_URL;
    return [
      {
        source: "/api/:path*",
        destination: `${server}/:path*`,
      }
    ]
  }
};

export default nextConfig;
