import posthog, { type CaptureResult } from "posthog-js";
import { isWallPath, POSTHOG_API_HOST, POSTHOG_KEY, POSTHOG_UI_HOST, scrubUrl } from "@/lib/posthog-config";

/**
 * PostHog page views and a few named events (see src/lib/analytics.ts). Privacy rules, kept in line
 * with Umami (src/components/umami.tsx) and the privacy page:
 * - cookieless: no cookies or local storage, visitors are counted by a daily-rotating hash;
 * - no session replay, no autocapture of clicks or text, no heatmaps, no surveys;
 * - browsers with "Do Not Track" or Global Privacy Control on send nothing;
 * - the big-screen wall pages send nothing (they run for hours, and the video export opens them too);
 * - query strings are dropped and invite tokens are hidden from every URL.
 */
const URL_KEY = /url|href|referrer|pathname/i;

function scrubProps(props: Record<string, unknown> | undefined) {
  if (!props) return;
  for (const [k, v] of Object.entries(props)) {
    if (typeof v === "string" && URL_KEY.test(k)) props[k] = scrubUrl(v);
  }
}

function beforeSend(event: CaptureResult | null): CaptureResult | null {
  if (!event) return null;
  if (isWallPath(location.pathname)) return null;
  scrubProps(event.properties);
  scrubProps(event.$set);
  scrubProps(event.$set_once);
  return event;
}

/** posthog-js's own respect_dnt is skipped in cookieless mode, so check "Do Not Track" (and Global Privacy Control) here. */
function doNotTrack() {
  const nav = navigator as Navigator & { msDoNotTrack?: string; globalPrivacyControl?: boolean };
  const w = window as Window & { doNotTrack?: string };
  return [nav.doNotTrack, w.doNotTrack, nav.msDoNotTrack].some((v) => v === "1" || v === "yes") || nav.globalPrivacyControl === true;
}

// navigator.webdriver: the video export's headless browser and other automation send nothing
if (POSTHOG_KEY && !isWallPath(location.pathname) && !navigator.webdriver && !doNotTrack()) {
  posthog.init(POSTHOG_KEY, {
    api_host: POSTHOG_API_HOST,
    ui_host: POSTHOG_UI_HOST,
    defaults: "2026-08-30",
    cookieless_mode: "always",
    person_profiles: "never",
    respect_dnt: true,
    autocapture: false,
    capture_heatmaps: false,
    capture_dead_clicks: false,
    capture_exceptions: false,
    disable_session_recording: true,
    disable_surveys: true,
    // no feature flags or experiments here, so skip the extra /flags request on every page load
    advanced_disable_flags: true,
    before_send: beforeSend,
  });
}
