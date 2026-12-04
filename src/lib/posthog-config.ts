/**
 * PostHog (posthog.com) settings shared by the browser setup (src/instrumentation-client.ts), the
 * reverse proxy in next.config.ts and the privacy page. Off unless NEXT_PUBLIC_POSTHOG_KEY is set,
 * so forks and local dev send nothing. NEXT_PUBLIC_* values are read at build time: redeploy after
 * changing them.
 */
export const POSTHOG_KEY = (process.env.NEXT_PUBLIC_POSTHOG_KEY || process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN || "").trim();

/** PostHog Cloud ingestion host: https://us.i.posthog.com (default) or https://eu.i.posthog.com, or a self-hosted URL. */
export const POSTHOG_HOST = (process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com").trim().replace(/\/+$/, "");

/**
 * Same-site path that forwards to PostHog Cloud, so browser privacy blockers that block
 * *.posthog.com don't silently drop the numbers. Only used for PostHog Cloud hosts.
 */
export const POSTHOG_PROXY_PATH = "/relay-k7";

const cloud = /^https:\/\/(us|eu)\.i\.posthog\.com$/.exec(POSTHOG_HOST);

/** Where the browser sends events: the same-site proxy for PostHog Cloud, the host itself otherwise. */
export const POSTHOG_API_HOST = cloud ? POSTHOG_PROXY_PATH : POSTHOG_HOST;

/** PostHog's own app address (links in the toolbar etc.) when events go through the proxy. */
export const POSTHOG_UI_HOST = cloud ? `https://${cloud[1]}.posthog.com` : undefined;

/** next.config rewrites for the proxy. Static and array must come before the catch-all. */
export function posthogRewrites() {
  if (!POSTHOG_KEY || !cloud) return [];
  const region = cloud[1];
  return [
    { source: `${POSTHOG_PROXY_PATH}/static/:path*`, destination: `https://${region}-assets.i.posthog.com/static/:path*` },
    { source: `${POSTHOG_PROXY_PATH}/array/:path*`, destination: `https://${region}-assets.i.posthog.com/array/:path*` },
    { source: `${POSTHOG_PROXY_PATH}/:path*`, destination: `https://${region}.i.posthog.com/:path*` },
  ];
}

/** Big-screen wall pages (/wall, /wall/play, /wall/render, ...) are never counted. */
export function isWallPath(pathname: string) {
  return /^\/wall(\/|$)/.test(pathname);
}

/** Drops query strings and fragments, and hides secret invite tokens in /invite/<token>. */
export function scrubUrl(value: string) {
  return value.replace(/[?#].*$/, "").replace(/\/invite\/[^/?#]+/g, "/invite/_");
}
