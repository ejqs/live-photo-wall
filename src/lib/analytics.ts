import posthog from "posthog-js";

/**
 * Named product events, sent to PostHog when it is on (see src/instrumentation-client.ts).
 * Never put names, captions, emails or other personal details in the properties.
 */
export type AnalyticsEvent =
  | "guest_photos_sent" // a guest finished sending photos: { count, failed }
  | "setup_finished" // an event host finished (or skipped) onboarding: { skipped }
  | "invite_accepted"; // someone joined as a host from an invite link

export function track(event: AnalyticsEvent, props?: Record<string, string | number | boolean>) {
  try {
    if (posthog.__loaded) posthog.capture(event, props);
  } catch {
    // analytics must never break the app
  }
}
