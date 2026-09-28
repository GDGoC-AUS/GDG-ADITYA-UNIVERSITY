import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@gdg/types'],
  eslint: {
    // We run ESLint via Turbo in root / CI
    ignoreDuringBuilds: false
  },
  typescript: {
    // We run typecheck via Turbo in root / CI
    ignoreBuildErrors: false
  },
  async rewrites() {
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001').replace(/\/$/, '');
    return [
      {
        source: '/api/:path*',
        destination: `${apiUrl}/api/:path*`
      }
    ];
  }
};

export default nextConfig;
