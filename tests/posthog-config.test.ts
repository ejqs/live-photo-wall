import { describe, expect, it } from "vitest";
import { isWallPath, scrubUrl } from "../src/lib/posthog-config";

describe("posthog privacy helpers", () => {
  it("matches only the big-screen wall pages", () => {
    for (const p of ["/wall", "/wall/", "/wall/play", "/wall/render", "/wall/stats"]) expect(isWallPath(p)).toBe(true);
    for (const p of ["/", "/walls", "/u/x", "/account/walls"]) expect(isWallPath(p)).toBe(false);
  });

  it("hides invite tokens and drops query strings and fragments", () => {
    expect(scrubUrl("https://x.app/invite/abc123?ref=1#top")).toBe("https://x.app/invite/_");
    expect(scrubUrl("/invite/abc123/")).toBe("/invite/_/");
    expect(scrubUrl("https://x.app/u/party?token=secret")).toBe("https://x.app/u/party");
    expect(scrubUrl("https://x.app/e/slug")).toBe("https://x.app/e/slug");
  });
});
