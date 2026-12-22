import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The dashboard is a live, client-driven app backed by a JSON API shared with the mobile app,
  // so component caching isn't used.
  cacheComponents: false,
  poweredByHeader: false,
  serverExternalPackages: ["@prisma/client", "socket.io", "bcryptjs", "twilio-agent-connect"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/widget.js",
        headers: [
          { key: "Cache-Control", value: "public, max-age=120, stale-while-revalidate=600" },
          { key: "Access-Control-Allow-Origin", value: "*" },
        ],
      },
    ];
  },
};

export default nextConfig;
