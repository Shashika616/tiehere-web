import type { NextConfig } from "next";

/**
 * Security headers on every response.
 *
 * The Content-Security-Policy leaves scripts alone on purpose: the pages
 * are static, and a script policy strict enough to matter needs a fresh
 * nonce per request, which would make every page dynamic. What it does
 * pin is the rest: nobody may frame the site (clickjacking), a <base> tag
 * cannot re-point relative URLs, no plugins, forms post only here.
 */
const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  poweredByHeader: false,
  experimental: {
    /* Set by `next upgrade --agent=security`: keeps the app on the security
       upgrade track rather than tracking every release. */
    agentUpgrade: "security",
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
