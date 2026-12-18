import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // The rankings list now lives in the home page sidebar; team pages stay
  // at /historical/[team]
  async redirects() {
    return [{ source: '/historical', destination: '/', permanent: true }]
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'assets.nhle.com',
      },
    ],
  },
}

export default nextConfig
