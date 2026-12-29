import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  outputFileTracingRoot: process.cwd() + '/../..',
  ...(process.env.NEXT_OUTPUT_STANDALONE === '1' ? { output: 'standalone' as const } : {}),
  transpilePackages: ['@gym-erp/config', '@gym-erp/contracts', '@gym-erp/validation']
};

export default nextConfig;
