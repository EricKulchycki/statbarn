import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // The rankings list now lives in the home page sidebar, and team pages
  // moved to /teams/[team]
  async redirects() {
    return [
      { source: '/historical', destination: '/', permanent: true },
      {
        source: '/historical/:team',
        destination: '/teams/:team',
        permanent: true,
      },
    ]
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
