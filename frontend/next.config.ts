import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  ...(process.env.BUILD_CONTAINER === '1' ? {output:'standalone' as const} : {}),
  poweredByHeader: false,
  turbopack: { root: process.cwd() },
  async redirects(){
    return [{source:'/demo/:path*',destination:'/login',permanent:false}];
  },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
        { key: "Permissions-Policy", value: "microphone=(), geolocation=(), camera=(self)" }
      ]
    }];
  },
};

export default nextConfig;
