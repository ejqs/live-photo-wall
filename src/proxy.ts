import { NextResponse, type NextRequest } from "next/server";

/**
 * Sends visitors on an old address (for example the *.up.railway.app one, or a
 * previous custom domain) to the app's main address, keeping the path and query,
 * so old QR codes and links keep working.
 *
 * REDIRECT_FROM_HOSTS: comma-separated host names to send away, e.g. "old.example.com,x.up.railway.app".
 * The target is BETTER_AUTH_URL (the app's public address). Any other host, such as the
 * private address the worker uses, is left alone.
 */
const fromHosts = new Set(
  (process.env.REDIRECT_FROM_HOSTS ?? "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean),
);

function target(): URL | null {
  const raw = process.env.BETTER_AUTH_URL || process.env.APP_URL;
  if (!raw) return null;
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

export function proxy(request: NextRequest) {
  if (fromHosts.size === 0) return NextResponse.next();
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0];
  const host = (forwarded || request.headers.get("host") || "").trim().toLowerCase().replace(/:\d+$/, "");
  if (!fromHosts.has(host)) return NextResponse.next();
  const to = target();
  if (!to || to.hostname.toLowerCase() === host) return NextResponse.next();
  const url = new URL(request.nextUrl.pathname + request.nextUrl.search, to);
  return NextResponse.redirect(url, 308);
}
