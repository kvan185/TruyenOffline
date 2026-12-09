import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  async rewrites() {
    return [
      {
        source: '/truyen-:genre/hoan',
        destination: '/the-loai/:genre',
      },
    ];
  },
};

export default nextConfig;
