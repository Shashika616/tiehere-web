import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  experimental: {
    /* Set by `next upgrade --agent=security`: keeps the app on the security
       upgrade track rather than tracking every release. */
    agentUpgrade: "security",
  },
};

export default nextConfig;
