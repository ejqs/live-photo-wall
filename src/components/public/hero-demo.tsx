import type { CSSProperties } from "react";
import { CheckIcon, ImagePlusIcon } from "lucide-react";

/**
 * The product page hero: a small looping story of how the app works.
 * A phone scans the QR code on the big screen, the guest adds a photo and their name,
 * and the photo flies over and lands on the wall. Pure CSS on one shared 12 s clock
 * (see "Hero demo" in globals.css). With reduced motion it shows one still frame of the end result.
 * No real photos: the guest photo and the wall tiles are drawn placeholders.
 */

/** Soft color pairs standing in for photos on the wall (6 columns x 3 rows; the last cell is the QR code). */
const TILES = [
  "linear-gradient(160deg,#e9e4da,#b3c0ad)",
  "linear-gradient(160deg,#d9e0d5,#c9bfae)",
  "linear-gradient(160deg,#d8dee6,#bcb5ca)",
  "linear-gradient(160deg,#e6dcd6,#d6c9a3)",
  "linear-gradient(160deg,#ece6d4,#cdb8ac)",
  "linear-gradient(160deg,#dcd8e4,#b2bfcd)",
  "linear-gradient(160deg,#d8dee6,#d6c9a3)",
  "linear-gradient(160deg,#e6dcd6,#cdb8ac)",
  "linear-gradient(160deg,#ece6d4,#b2bfcd)", // the cell the guest photo lands in
  "linear-gradient(160deg,#dcd8e4,#b3c0ad)",
  "linear-gradient(160deg,#e9e4da,#c9bfae)",
  "linear-gradient(160deg,#d9e0d5,#bcb5ca)",
  "linear-gradient(160deg,#ece6d4,#b3c0ad)",
  "linear-gradient(160deg,#dcd8e4,#c9bfae)",
  "linear-gradient(160deg,#e9e4da,#bcb5ca)",
  "linear-gradient(160deg,#d9e0d5,#d6c9a3)",
  "linear-gradient(160deg,#d8dee6,#cdb8ac)",
];
const TARGET = 8;

/** A QR-looking pattern (not a real code): three finder squares and a fixed scatter of modules. */
function FakeQr({ className }: { className?: string }) {
  const n = 21;
  const cells: string[] = [];
  const finder = (x: number, y: number) =>
    x < 8 && y < 8 ? true : x >= n - 8 && y < 8 ? true : x < 8 && y >= n - 8;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (finder(x, y)) continue;
      if ((x * 7 + y * 13 + ((x * y) % 5)) % 3 === 0) cells.push(`M${x} ${y}h1v1h-1z`);
    }
  }
  const eye = (x: number, y: number) => `M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5zM${x + 2} ${y + 2}h3v3h-3z`;
  return (
    <svg viewBox="-1 -1 23 23" className={className} shapeRendering="crispEdges">
      <rect x="-1" y="-1" width="23" height="23" fill="#fff" />
      <path d={`${eye(0, 0)}${eye(14, 0)}${eye(0, 14)}${cells.join("")}`} fill="#2f2e2b" fillRule="evenodd" />
    </svg>
  );
}

/** The guest's photo: a drawn little landscape, so no real photo is needed. */
function GuestPhoto() {
  return (
    <div className="mp-photo">
      <svg viewBox="0 0 60 56" preserveAspectRatio="xMidYMid slice" className="size-full">
        <circle cx="42" cy="18" r="7" fill="#f6efe1" />
        <path d="M0 40 Q14 26 28 36 T60 30 V56 H0z" fill="#b3c0ad" />
        <path d="M0 48 Q20 38 36 46 T60 44 V56 H0z" fill="#93a48f" />
      </svg>
    </div>
  );
}

export function HeroDemo() {
  return (
    <div aria-hidden="true" className="mp-demo">
      {/* the big screen */}
      <div className="mp-screen">
        <div className="mp-display">
          {TILES.map((bg, i) => (
            <div key={i} className="mp-cell" style={{ "--a": bg } as CSSProperties}>
              {i === TARGET ? <div className="mp-cell-white" /> : null}
            </div>
          ))}
          <div className="mp-cell mp-qr-cell">
            <FakeQr className="mp-qr" />
            <span>Scan to share</span>
          </div>
        </div>
      </div>
      <div className="mp-stand" />

      {/* the guest's phone */}
      <div className="mp-phone">
        <div className="mp-phone-screen">
          {/* 1. the camera, pointed at the QR code */}
          <div className="mp-layer mp-cam">
            <div className="mp-cam-frame">
              <FakeQr className="mp-cam-qr" />
              <div className="mp-scan" />
            </div>
            <div className="mp-cam-pill">Open event page</div>
          </div>

          {/* 2. the guest page: pick a photo, add a name, share */}
          <div className="mp-layer mp-guest">
            <div className="mp-guest-title">Your Event</div>
            <div className="mp-pick">
              <ImagePlusIcon strokeWidth={1.75} className="mp-pick-icon" />
              <div className="mp-pick-photo">
                <GuestPhoto />
              </div>
            </div>
            <div className="mp-field">
              <span className="mp-type">Sam</span>
            </div>
            <div className="mp-button">Share photo</div>
          </div>

          {/* 3. sent */}
          <div className="mp-layer mp-sent">
            <div className="mp-sent-check">
              <CheckIcon strokeWidth={2.5} className="size-full" />
            </div>
            <div className="mp-sent-title">Sent!</div>
            <div className="mp-sent-body">Look up at the screen</div>
          </div>
        </div>
      </div>

      {/* the photo that travels from the phone to the wall */}
      <div className="mp-flyer">
        <GuestPhoto />
        <div className="mp-label">Sam</div>
      </div>
    </div>
  );
}

const STEPS = [
  { title: "Scan the QR code", body: "Guests point their phone camera at the code on the screen or a table card." },
  { title: "Add a photo", body: "They pick or take a photo and add their name. No app to install." },
  { title: "Watch it go live", body: "Seconds later it glides onto the big screen for everyone to see." },
];

/** The three steps under the hero, lit up in time with the animation. */
export function HeroSteps() {
  return (
    <ol className="grid gap-4 text-left sm:grid-cols-3 sm:gap-8">
      {STEPS.map((s, i) => (
        <li key={s.title} className={`mp-step mp-step-${i + 1} flex gap-3`}>
          <span className="mp-step-num">{i + 1}</span>
          <span>
            <span className="block font-semibold">{s.title}</span>
            <span className="mt-0.5 block text-[#6b6a66]">{s.body}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
