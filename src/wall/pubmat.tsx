"use client";

import { useEffect } from "react";
import type { WallPubmat } from "./types";

/** How long the wall takes to fade to the pubmat and back (seconds). */
export const PUBMAT_FADE = 1.2;

/**
 * The event's pubmat over the whole wall, when the hosts switch to it (stats screen or Walls page).
 * It stays mounted (invisible) while the photos play, so the poster is downloaded and decoded before
 * anyone presses Show, and the fade starts at once. Tall walls get the tall version, if there is one.
 */
export function PubmatCover({ pubmat, onCovered }: { pubmat: WallPubmat; onCovered?: (covered: boolean) => void }) {
  const shown = pubmat.shownAt !== null;
  // fully covered once the fade in has finished; uncovered the moment it starts fading out
  useEffect(() => {
    if (!shown) return void onCovered?.(false);
    const t = setTimeout(() => onCovered?.(true), PUBMAT_FADE * 1000);
    return () => clearTimeout(t);
  }, [shown, onCovered]);
  // the pubmat is gone from the manifest (image deleted): uncover
  useEffect(() => () => onCovered?.(false), [onCovered]);

  const contain = pubmat.fit === "contain";
  return (
    <div
      aria-hidden={!shown}
      data-lpw-pubmat={shown ? "shown" : "hidden"}
      className="pointer-events-none fixed inset-0 z-[45] overflow-hidden"
      style={{
        opacity: shown ? 1 : 0,
        visibility: shown ? "visible" : "hidden",
        background: contain && pubmat.backdrop === "color" ? pubmat.color : "#000",
        transition: shown ? `opacity ${PUBMAT_FADE}s ease, visibility 0s` : `opacity ${PUBMAT_FADE}s ease, visibility 0s linear ${PUBMAT_FADE}s`,
      }}
    >
      {contain && pubmat.backdrop === "blur" && (
        <Poster
          pubmat={pubmat}
          className="absolute inset-0 size-full scale-110 object-cover"
          style={{ filter: "blur(48px) brightness(0.55) saturate(1.2)" }}
        />
      )}
      <Poster pubmat={pubmat} className={contain ? "absolute inset-0 size-full object-contain" : "absolute inset-0 size-full object-cover"} />
    </div>
  );
}

function Poster({ pubmat, className, style }: { pubmat: WallPubmat; className: string; style?: React.CSSProperties }) {
  return (
    <picture>
      {pubmat.tallUrl && <source media="(orientation: portrait)" srcSet={pubmat.tallUrl} />}
      <img src={pubmat.url} alt="" decoding="async" draggable={false} className={className} style={style} />
    </picture>
  );
}
