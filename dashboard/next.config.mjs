/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return [{ source: '/backend/:path*', destination: `${process.env.RESQ_BACKEND_ORIGIN || 'http://127.0.0.1:3030'}/:path*` }];
  },
};

export default nextConfig;
