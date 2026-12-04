import type { NextConfig } from "next";
import { posthogRewrites } from "./src/lib/posthog-config";

/** identifies this build so open walls and pages can tell when a newer one is deployed */
const buildId = (process.env.RAILWAY_GIT_COMMIT_SHA || process.env.GITHUB_SHA || `local-${Date.now()}`).slice(0, 12);

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_BUILD_ID: buildId },
  serverExternalPackages: ["sharp", "heic-convert", "archiver"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  /**
   * Old addresses from before the move: the event hosts' area was /admin (now /account) and the
   * platform page was /platform (now /admin). Plain /admin now belongs to the platform page, which
   * sends hosts on to /account, so only the deeper host pages need a redirect here.
   */
  async redirects() {
    return [
      { source: "/platform", destination: "/admin", permanent: false },
      { source: "/admin/:path+", destination: "/account/:path+", permanent: false },
    ];
  },
  /** Same-site path for PostHog page-view counting, only when NEXT_PUBLIC_POSTHOG_KEY is set (see src/lib/posthog-config.ts). */
  async rewrites() {
    return posthogRewrites();
  },
  // PostHog's /e/ and /flags/ endpoints end in a slash: don't 308-redirect them through the proxy.
  skipTrailingSlashRedirect: true,
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
