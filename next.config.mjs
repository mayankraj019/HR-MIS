/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: process.env.NEXT_PUBLIC_APP_TARGET === 'mobile' ? 'export' : undefined,
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
