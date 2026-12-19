import { describe, expect, it } from "vitest";
import { SCENE_FADE, activeScenes, buildTimeline, collagePages, scenePhotos } from "@/recap/timeline";
import { DEFAULT_RECAP, type RecapData, type RecapPhoto, type RecapPhotosScene } from "@/recap/types";

const photo = (i: number, source: "guest" | "roster", at = i): RecapPhoto => ({ id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, hash: `h${i}`, source, name: null, caption: null, w: 4, h: 3, at });
const photos = [photo(1, "roster", 50), photo(2, "roster", 10), photo(3, "guest", 30), photo(4, "guest", 20), photo(5, "guest", 40)];
const data = (scenes: RecapData["recap"]["scenes"]): RecapData => ({ recap: { ...DEFAULT_RECAP, scenes }, eventName: "E", photos, fonts: [], assets: {} });
const run = (p: Partial<RecapPhotosScene>): RecapPhotosScene => ({ id: "r", type: "photos", from: "guests", photoIds: [], order: "time", style: "slideshow", perPhoto: 2, seconds: 10, limit: 0, captions: false, title: "", ...p });

describe("recap timeline", () => {
  it("keeps the roster in upload order and sorts guests by time", () => {
    expect(scenePhotos(run({ from: "all" }), photos).map((p) => p.hash)).toEqual(["h1", "h2", "h4", "h3", "h5"]);
    expect(scenePhotos(run({ from: "guests", limit: 2 }), photos).map((p) => p.hash)).toEqual(["h4", "h3"]);
    expect(scenePhotos(run({ from: "picked", photoIds: [photos[4].id, "missing", photos[0].id] }), photos).map((p) => p.hash)).toEqual(["h5", "h1"]);
  });

  it("shuffles the same way every time", () => {
    const a = scenePhotos(run({ from: "all", order: "random" }), photos).map((p) => p.id);
    expect(scenePhotos(run({ from: "all", order: "random" }), photos).map((p) => p.id)).toEqual(a);
    expect([...a].sort()).toEqual(photos.map((p) => p.id).sort());
  });

  it("overlaps scenes by the fade and skips empty ones", () => {
    const tl = buildTimeline(
      data([
        { id: "t", type: "title", text: "Hi", subtitle: "", seconds: 4, background: "#000000", imageAssetId: null },
        { id: "m", type: "moment", photoId: null, title: "", subtitle: "", seconds: 5, motion: "still", showName: false },
        run({ id: "g", perPhoto: 2 }),
      ]),
    );
    expect(tl.scenes.map((s) => s.scene.id)).toEqual(["t", "g"]);
    expect(tl.scenes[1].start).toBeCloseTo(4 - SCENE_FADE);
    expect(tl.duration).toBeCloseTo(4 - SCENE_FADE + 3 * 2 + 0.7);
    const mid = activeScenes(tl, 4 - SCENE_FADE / 2);
    expect(mid.map((a) => a.s.scene.id)).toEqual(["t", "g"]);
    expect(mid[1].opacity).toBeCloseTo(0.5);
  });

  it("plays an image scene only when its image exists", () => {
    const img = { id: "i", type: "image" as const, assetId: "11111111-1111-4111-8111-111111111111", seconds: 4, fit: "contain" as const, backdrop: "blur" as const, motion: "still" as const };
    expect(buildTimeline(data([img])).duration).toBe(0);
    const d = { ...data([img, { ...img, id: "j", assetId: null }]), assets: { [img.assetId]: "/a/x" } };
    expect(buildTimeline(d).scenes.map((s) => s.scene.id)).toEqual(["i"]);
  });

  it("spreads collage photos evenly over pages", () => {
    expect(collagePages(0)).toEqual([]);
    expect(collagePages(7)).toEqual([7]);
    expect(collagePages(8)).toEqual([4, 4]);
    expect(collagePages(15)).toEqual([5, 5, 5]);
  });
});
