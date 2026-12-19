"use client";

import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import { SYSTEM_FONTS, type Design, type DesignLayer } from "@/lib/settings-types";
import type { WallFont } from "./types";
import { useQr } from "./qr";
import { cellAt, inCell } from "./qr-cell";
import { Countdown } from "./countdown";
import type { CountdownMode } from "./countdown-state";

export function fontCss(font: string, fonts: WallFont[]): string {
  if (font in SYSTEM_FONTS) return SYSTEM_FONTS[font as keyof typeof SYSTEM_FONTS].css;
  const f = fonts.find((x) => x.id === font);
  return f ? `"${f.family}", system-ui, sans-serif` : SYSTEM_FONTS.sans.css;
}

export function FontFaces({ fonts }: { fonts: WallFont[] }) {
  if (!fonts.length) return null;
  const css = fonts.map((f) => `@font-face{font-family:"${f.family}";src:url("${f.url}");font-display:block;}`).join("\n");
  return <style dangerouslySetInnerHTML={{ __html: css }} />;
}

/** Image and gradient layers can sit under the photos instead of over them, as the wall's background. */
export function isBehind(layer: DesignLayer): boolean {
  return (layer.type === "image" || layer.type === "gradient") && !!layer.behind;
}

/**
 * The design layers drawn over the photo grid (or, with `behind`, the ones drawn under it). Positions are stored in % of the canvas and
 * sizes in % of its height (cqh), so one design fits any LED wall resolution.
 */
export function DesignOverlay({
  design,
  fonts,
  assets,
  qrUrl,
  hideQr,
  hideCountdowns,
  countdowns,
  timers,
  grid,
  selectedId,
  onLayerPointerDown,
  behind,
}: {
  design: Design;
  fonts: WallFont[];
  assets: Record<string, string>;
  qrUrl: string | null;
  hideQr?: boolean;
  /** the after-event video plays on a virtual clock, so a live countdown means nothing there */
  hideCountdowns?: boolean;
  /** show / hide pressed on the stats screen, by countdown layer id */
  countdowns?: Record<string, CountdownMode>;
  /** when each timer countdown was started from the stats screen, by layer id */
  timers?: Record<string, string>;
  /** the wall's grid; a QR card set to sit in a cell needs it */
  grid?: { cols: number; rows: number };
  selectedId?: string | null;
  onLayerPointerDown?: (e: ReactPointerEvent<HTMLElement>, layer: DesignLayer) => void;
  /** draw only the background layers that sit under the photos */
  behind?: boolean;
}) {
  return (
    <div data-lpw-overlay={behind ? undefined : ""} className={`pointer-events-none absolute inset-0 ${behind ? "z-0" : "z-10"}`} style={{ containerType: "size" }}>
      {design.layers.map((layer) => {
        if (layer.hidden || isBehind(layer) !== !!behind) return null;
        if (layer.type === "qr" && hideQr) return null;
        if (layer.type === "countdown" && hideCountdowns) return null;
        const interactive = !!onLayerPointerDown;
        const common: CSSProperties = {
          pointerEvents: interactive ? "auto" : "none",
          cursor: interactive ? "move" : undefined,
          outline: selectedId === layer.id ? "2px dashed #38bdf8" : undefined,
          outlineOffset: 4,
          touchAction: interactive ? "none" : undefined,
        };
        const down = interactive ? (e: ReactPointerEvent<HTMLElement>) => onLayerPointerDown!(e, layer) : undefined;
        switch (layer.type) {
          case "zone":
            // invisible on the wall; the editor draws it so it can be dragged
            return (
              <div
                key={layer.id}
                onPointerDown={down}
                data-lpw-safe=""
                className="absolute"
                style={{
                  ...common,
                  left: `${layer.x - layer.w / 2}%`,
                  top: `${layer.y - layer.h / 2}%`,
                  width: `${layer.w}%`,
                  height: `${layer.h}%`,
                  outline: undefined,
                  ...(interactive
                    ? {
                        border: `2px ${selectedId === layer.id ? "solid" : "dashed"} #fb7185`,
                        background: "rgba(251,113,133,.12)",
                        borderRadius: 6,
                        zIndex: 30,
                      }
                    : { visibility: "hidden" }),
                }}
              >
                {interactive && (
                  <>
                    <span className="absolute top-1 left-1 rounded bg-rose-400 px-1 text-[10px] leading-4 font-semibold text-rose-950">{layer.name || "Safe zone"}</span>
                    {/* drag this corner to resize */}
                    <span data-lpw-resize="" title="Drag to resize" className="absolute -right-1.5 -bottom-1.5 size-3 cursor-nwse-resize rounded-sm border-2 border-white bg-rose-500" />
                  </>
                )}
              </div>
            );
          case "gradient":
            return <div key={layer.id} className="absolute inset-0" style={{ background: gradientBackground(layer), pointerEvents: "none" }} />;
          case "dim":
            return <div key={layer.id} className="absolute inset-0" style={{ background: dimBackground(layer.amount, layer.mode), pointerEvents: "none" }} />;
          case "text": {
            const shift = layer.align === "left" ? "0%" : layer.align === "right" ? "-100%" : "-50%";
            return (
              <div
                key={layer.id}
                onPointerDown={down}
                data-lpw-cover={layer.protect ? "" : undefined}
                data-lpw-text=""
                className="absolute whitespace-pre-line"
                style={{
                  ...common,
                  left: `${layer.x}%`,
                  top: `${layer.y}%`,
                  transform: `translate(${shift}, -50%)`,
                  fontFamily: fontCss(layer.font, fonts),
                  fontSize: `${layer.size}cqh`,
                  fontWeight: layer.weight,
                  letterSpacing: `${layer.letterSpacing}em`,
                  lineHeight: 1.05,
                  color: layer.color,
                  textAlign: layer.align,
                  textTransform: layer.uppercase ? "uppercase" : undefined,
                  textShadow: layer.shadow ? "0 0.04em 0.25em rgba(0,0,0,.55)" : undefined,
                  whiteSpace: "pre",
                }}
              >
                {layer.text}
              </div>
            );
          }
          case "image": {
            const src = layer.assetId ? assets[layer.assetId] : null;
            if (!src) return null;
            if (layer.behind && layer.fill)
              return (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={layer.id} src={src} alt="" draggable={false} onPointerDown={down} className="absolute inset-0 size-full object-cover" style={{ ...common, opacity: layer.opacity }} />
              );
            return (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={layer.id}
                src={src}
                alt=""
                draggable={false}
                onPointerDown={down}
                data-lpw-cover={layer.protect && !layer.behind ? "" : undefined}
                data-lpw-text={layer.behind ? undefined : ""}
                className="absolute"
                style={{ ...common, left: `${layer.x}%`, top: `${layer.y}%`, width: `${layer.w}cqw`, transform: "translate(-50%, -50%)", opacity: layer.opacity }}
              />
            );
          }
          case "countdown":
            return <Countdown key={layer.id} layer={layer} fontFamily={fontCss(layer.font, fonts)} style={common} onPointerDown={down} editing={interactive} mode={countdowns?.[layer.id]} startedAt={timers?.[layer.id]} />;
          case "qr":
            if (grid && inCell(layer))
              return (
                <QrCell
                  key={layer.id}
                  layer={layer}
                  data={qrUrl}
                  logo={layer.logoAssetId ? assets[layer.logoAssetId] ?? null : null}
                  style={common}
                  onPointerDown={down}
                  grid={grid}
                  gap={design.gap}
                  radius={design.radius}
                />
              );
            return <QrCard key={layer.id} layer={layer} data={qrUrl} logo={layer.logoAssetId ? assets[layer.logoAssetId] ?? null : null} style={common} onPointerDown={down} />;
        }
      })}
    </div>
  );
}

function QrCard({
  layer,
  data,
  logo,
  style,
  onPointerDown,
}: {
  layer: Extract<DesignLayer, { type: "qr" }>;
  data: string | null;
  logo: string | null;
  style: CSSProperties;
  onPointerDown?: (e: ReactPointerEvent<HTMLElement>) => void;
}) {
  const src = useQr(data, layer, logo);
  return (
    <div
      onPointerDown={onPointerDown}
      data-lpw-cover=""
      data-lpw-qr=""
      className="absolute flex flex-col items-center"
      style={{
        ...style,
        left: `${layer.x}%`,
        top: `${layer.y}%`,
        width: `${layer.size}cqh`,
        transform: "translate(-50%, -50%)",
        background: layer.cardColor,
        color: layer.textColor,
        padding: `${layer.size * 0.07}cqh`,
        borderRadius: `${layer.size * 0.08}cqh`,
        gap: `${layer.size * 0.04}cqh`,
        boxShadow: "0 1cqh 3cqh rgba(0,0,0,.35)",
      }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="QR code to add your photo" className="aspect-square w-full" draggable={false} />
      ) : (
        <div className="aspect-square w-full" />
      )}
      {layer.label && (
        <span style={{ fontSize: `${layer.size * 0.1}cqh`, fontWeight: 700, lineHeight: 1.1, textAlign: "center", fontFamily: "var(--font-inter), system-ui, sans-serif" }}>
          {layer.label}
        </span>
      )}
    </div>
  );
}

/**
 * A QR card that fills one grid cell, laid out the same way as the engine's grid. In a wide
 * cell the label sits beside the code; in a square or tall cell it goes underneath.
 */
const QR_CELL_CSS = `
.lpw-qc{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5cqh;padding:9cqmin;}
.lpw-qc-code{flex:none;width:min(100cqw - 18cqmin,100cqh - 18cqmin - 20cqh);aspect-ratio:1;}
.lpw-qc-text{display:flex;flex-direction:column;align-items:center;text-align:center;gap:2cqh;}
.lpw-qc-label{font-weight:800;line-height:1.05;letter-spacing:-0.01em;font-size:min(9cqh,14cqw);text-wrap:balance;}
.lpw-qc-hint{display:none;}
@container (min-aspect-ratio: 5/4){
  .lpw-qc{flex-direction:row;gap:6cqw;}
  .lpw-qc-code{width:auto;height:min(100cqh - 18cqmin,55cqw);}
  .lpw-qc-text{align-items:flex-start;text-align:left;flex:1;min-width:0;gap:4cqh;}
  .lpw-qc-label{font-size:min(16cqh,8.2cqw);}
  .lpw-qc-hint{display:block;font-weight:500;opacity:.6;line-height:1.15;font-size:min(8.5cqh,5cqw);}
}
`;

function QrCell({
  layer,
  data,
  logo,
  style,
  onPointerDown,
  grid,
  gap,
  radius,
}: {
  layer: Extract<DesignLayer, { type: "qr" }>;
  data: string | null;
  logo: string | null;
  style: CSSProperties;
  onPointerDown?: (e: ReactPointerEvent<HTMLElement>) => void;
  grid: { cols: number; rows: number };
  gap: number;
  radius: number;
}) {
  const src = useQr(data, layer, logo);
  const { cols, rows } = grid;
  const { row, col } = cellAt(layer.x, layer.y, cols, rows);
  const w = `((100cqw - ${(cols + 1) * gap}cqh) / ${cols})`;
  const h = `((100cqh - ${(rows + 1) * gap}cqh) / ${rows})`;
  // without a grid gap the card would touch the photos around it, so it keeps its own margin
  const short = `min(${w}, ${h})`;
  const inset = gap ? "0px" : `(${short} * 0.06)`;
  return (
    <div
      onPointerDown={onPointerDown}
      data-lpw-qr=""
      className="absolute"
      style={{
        ...style,
        left: `calc(${gap}cqh + ${col} * (${w} + ${gap}cqh) + ${inset})`,
        top: `calc(${gap}cqh + ${row} * (${h} + ${gap}cqh) + ${inset})`,
        width: `calc(${w} - 2 * ${inset})`,
        height: `calc(${h} - 2 * ${inset})`,
        background: layer.cardColor,
        color: layer.textColor,
        borderRadius: `max(${radius}cqh, ${short} * 0.08)`,
        boxShadow: "0 0.6cqh 2.4cqh rgba(0,0,0,.35)",
        overflow: "hidden",
        fontFamily: "var(--font-inter), system-ui, sans-serif",
        // the card is the container its contents (and the wide-cell layout) measure against
        containerType: "size",
      }}
    >
      <style dangerouslySetInnerHTML={{ __html: QR_CELL_CSS }} />
      <div className="lpw-qc">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="QR code to add your photo" draggable={false} className="lpw-qc-code" />
        ) : (
          <div className="lpw-qc-code" />
        )}
        {layer.label && (
          <div className="lpw-qc-text">
            <span className="lpw-qc-label">{layer.label}</span>
            <span className="lpw-qc-hint">Scan with your phone camera</span>
          </div>
        )}
      </div>
    </div>
  );
}

function rgba(hex: string, a: number) {
  const h = hex.replace("#", "");
  const f = h.length === 3 ? [...h].map((c) => c + c).join("") : h.slice(0, 6);
  const n = parseInt(f, 16) || 0;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a))})`;
}

export function gradientBackground(l: Extract<DesignLayer, { type: "gradient" }>) {
  const a = Math.min(l.start, l.end);
  const b = Math.max(l.start, l.end);
  const stops = `${rgba(l.from, l.fromOpacity)} ${a}%, ${rgba(l.to, l.toOpacity)} ${b}%`;
  return l.kind === "radial" ? `radial-gradient(ellipse at center, ${stops})` : `linear-gradient(${l.angle}deg, ${stops})`;
}

function dimBackground(a: number, mode: "even" | "bottom" | "top" | "center") {
  const c = `rgba(0,0,0,${a})`;
  if (mode === "bottom") return `linear-gradient(to top, ${c}, rgba(0,0,0,0) 65%)`;
  if (mode === "top") return `linear-gradient(to bottom, ${c}, rgba(0,0,0,0) 65%)`;
  if (mode === "center") return `radial-gradient(ellipse at center, ${c}, rgba(0,0,0,0) 70%)`;
  return c;
}
