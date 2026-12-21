import type { NextConfig } from "next";

// A script-src policy needs per-request nonces; frame-ancestors is safe on its own.
const securityHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
];

const nextConfig: NextConfig = {
  // The Docker image (Dockerfile) runs Next's own small server. Vercel builds
  // without this, so the live site there is unchanged.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // The PDF route reads these from disk, which Vercel and the Docker image only
  // ship if told to.
  outputFileTracingIncludes: {
    "/api/resumes/**": ["./templates/fonts/*.ttf"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    // Review joined the job's own page; older links still arrive there.
    return [{ source: "/jobs/:id/review", destination: "/jobs/:id", permanent: true }];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
