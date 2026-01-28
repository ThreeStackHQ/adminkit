import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Enable experimental features if needed
  experimental: {
    // serverActions: true, // Already stable in Next.js 15
  },
}

export default nextConfig
