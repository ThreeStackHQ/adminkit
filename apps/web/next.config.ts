import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@adminkit/db", "@adminkit/ui"],
  experimental: {
    // Allow Stripe webhooks to read raw body
  },
};

export default nextConfig;
