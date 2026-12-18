import type { NextConfig } from 'next'
import { withSentryConfig } from '@sentry/nextjs/config'

const nextConfig: NextConfig = {
  transpilePackages: ['@private-voices/shared'],
  eslint: {
    ignoreDuringBuilds: true,
  },
  experimental: {
    workerThreads: false,
    cpus: 1,
    optimizePackageImports: ['lucide-react', '@private-voices/shared'],
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
  },
}

export default withSentryConfig(nextConfig, {
  org: 'fytro-kw',
  project: 'private-voices-web',
  silent: !process.env.CI,
})
