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
  }
};

export default nextConfig;
