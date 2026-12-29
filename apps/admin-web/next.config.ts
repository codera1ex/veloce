import type { NextConfig } from 'next';
import { PRIVATE_NO_STORE_CACHE_CONTROL } from '@gym-erp/config';

const nextConfig: NextConfig = {
  outputFileTracingRoot: process.cwd() + '/../..',
  ...(process.env.NEXT_OUTPUT_STANDALONE === '1' ? { output: 'standalone' as const } : {}),
  transpilePackages: ['@gym-erp/config', '@gym-erp/contracts', '@gym-erp/validation'],
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: PRIVATE_NO_STORE_CACHE_CONTROL
          }
        ]
      }
    ];
  }
};

export default nextConfig;
