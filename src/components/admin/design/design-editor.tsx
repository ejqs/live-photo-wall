"use client";

import { ArrowDownIcon, ArrowUpIcon, BlendIcon, EyeIcon, EyeOffIcon, ImageIcon, QrCodeIcon, ShieldIcon, SquareIcon, TimerIcon, Trash2Icon, TypeIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useTransition, type PointerEvent as ReactPointerEvent } from "react";
import { toast } from "sonner";
import { deleteAsset, publishDesign, saveDesignDraft } from "@/app/account/actions";
import { AssetUpload, FONT_ACCEPT, IMAGE_ACCEPT } from "@/components/admin/asset-upload";
import { ColorRow, isHex, SliderRow, SwitchRow } from "@/components/admin/controls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { AssetItem } from "@/lib/admin-data";
import { SYSTEM_FONTS, type Design, type DesignLayer } from "@/lib/settings-types";
import { cn } from "@/lib/utils";
import { DesignOverlay, FontFaces, isBehind } from "@/wall/design-overlay";
import { COVER_SELECTOR, SAFE_SELECTOR, coveredCells, qrCells } from "@/wall/qr-cell";
import type { WallFont } from "@/wall/types";
import { ago } from "@/lib/time";
import { DEFAULT_TIMER_SECONDS } from "@/wall/countdown-state";

const RATIOS = [
  { id: "16:9", w: 16, h: 9 },
  { id: "32:9", w: 32, h: 9 },
  { id: "4:1", w: 4, h: 1 },
  { id: "9:16", w: 9, h: 16 },
];

const fontFamily = (id: string) => `lpw-${id.slice(0, 8)}`;

export function DesignEditor({
  initial,
  published,
  publishedVersion,
  publishedAt,
  assets: initialAssets,
  thumbs,
  grid,
  qrUrl,
  wallSizes,
}: {
  initial: Design;
  published: Design;
  publishedVersion: number;
  publishedAt: string | null;
  assets: AssetItem[];
  thumbs: string[];
  grid: { cols: number; rows: number };
  qrUrl: string;
  wallSizes: { name: string; w: number; h: number }[];
}) {
  const [design, setDesign] = useState<Design>(initial);
  const [assets, setAssets] = useState(initialAssets);
  const [selected, setSelected] = useState<string | null>(initial.layers.find((l) => l.type === "text")?.id ?? null);
  const [ratio, setRatio] = useState(wallSizes[0] ? `wall:0` : "16:9");
  const [version, setVersion] = useState(publishedVersion);
  const [pubAt, setPubAt] = useState(publishedAt);
  const [pubDesign, setPubDesign] = useState(published);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved">("idle");
  const [pending, start] = useTransition();
  const canvas = useRef<HTMLDivElement>(null);
  const gridEl = useRef<HTMLDivElement>(null);
  // cells under a floating QR card: the wall only plays roster photos there (same rule as the wall)
  const [rosterCells, setRosterCells] = useState<number[]>([]);
  // cells in a safe zone: a guest photo never makes its first appearance there (same rule as the wall)
  const [safeCells, setSafeCells] = useState<number[]>([]);
  const first = useRef(true);

  const fonts: WallFont[] = useMemo(() => assets.filter((a) => a.kind === "font").map((a) => ({ id: a.id, family: fontFamily(a.id), url: a.url })), [assets]);
  const images = assets.filter((a) => a.kind === "image");
  const assetMap = useMemo(() => Object.fromEntries(images.map((a) => [a.id, a.url])), [images]);
  const dirty = JSON.stringify(design) !== JSON.stringify(pubDesign);

  // autosave the draft
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setSaving("saving");
    const t = setTimeout(async () => {
      const r = await saveDesignDraft(design);
      setSaving(r.ok ? "saved" : "idle");
      if (!r.ok) toast.error(r.error);
    }, 800);
    return () => clearTimeout(t);
  }, [design]);

  const aspect = (() => {
    if (ratio.startsWith("wall:")) {
      const w = wallSizes[Number(ratio.slice(5))];
      if (w) return { w: w.w, h: w.h };
    }
    const r = RATIOS.find((x) => x.id === ratio) ?? RATIOS[0];
    return { w: r.w, h: r.h };
  })();

  const layer = design.layers.find((l) => l.id === selected) ?? null;
  const patch = (id: string, p: Partial<DesignLayer>) =>
    setDesign((d) => ({ ...d, layers: d.layers.map((l) => (l.id === id ? ({ ...l, ...p } as DesignLayer) : l)) }));
  const move = (id: string, dir: -1 | 1) =>
    setDesign((d) => {
      const i = d.layers.findIndex((l) => l.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= d.layers.length) return d;
      const layers = [...d.layers];
      [layers[i], layers[j]] = [layers[j], layers[i]];
      return { ...d, layers };
    });
  const remove = (id: string) => {
    setDesign((d) => ({ ...d, layers: d.layers.filter((l) => l.id !== id) }));
    setSelected(null);
  };
  const add = (type: DesignLayer["type"]) => {
    const id = `${type}-${Math.random().toString(36).slice(2, 7)}`;
    const base = { id, name: "" };
    const l: DesignLayer =
      type === "text"
        ? { ...base, type, name: "Text", text: "New text", font: "sans", size: 5, letterSpacing: 0, weight: 600, color: "#ffffff", shadow: true, uppercase: false, align: "center", x: 50, y: 50 }
        : type === "image"
          ? { ...base, type, name: "Overlay", assetId: images[0]?.id ?? null, x: 50, y: 50, w: 30, opacity: 1 }
          : type === "qr"
            ? { ...base, type, name: "Guest QR", x: 90, y: 80, size: 22, cell: true, style: "rounded", logoAssetId: null, inverse: false, label: "Add your photo", cardColor: "#ffffff", textColor: "#09090b" }
            : type === "zone"
              ? { ...base, type, name: "Safe zone", x: 50, y: 50, w: 30, h: 30 }
              : type === "gradient"
                ? { ...base, type, name: "Gradient", kind: "linear", angle: 0, from: "#000000", fromOpacity: 0.8, to: "#000000", toOpacity: 0, start: 0, end: 60 }
                : type === "countdown"
                  ? {
                      ...base,
                      type,
                      name: "Countdown",
                      target: defaultTarget(),
                      label: "Countdown",
                      endText: "It's time!",
                      endMinutes: 5,
                      showMinutes: 0,
                      style: "clock",
                      font: "display",
                      size: 18,
                      weight: 400,
                      color: "#ffffff",
                      shadow: true,
                      card: true,
                      cardColor: "#000000",
                      cardOpacity: 0.45,
                      align: "center",
                      x: 50,
                      y: 50,
                    }
                  : { ...base, type, name: "Dim", amount: 0.4, mode: "even" };
    // fades go under the text and QR, like the dim
    const under = type === "dim" || type === "gradient";
    setDesign((d) => {
      if (!under) return { ...d, layers: [...d.layers, l] };
      const i = d.layers.findIndex((x) => x.type !== "dim" && x.type !== "gradient");
      const at = i < 0 ? d.layers.length : i;
      return { ...d, layers: [...d.layers.slice(0, at), l, ...d.layers.slice(at)] };
    });
    setSelected(id);
  };

  // drag layers on the canvas
  // `resize` holds a safe zone's opposite corner while its bottom-right handle is dragged
  const drag = useRef<{ id: string; sx: number; sy: number; x: number; y: number; w: number; h: number; resize?: { left: number; top: number } } | null>(null);
  const onLayerPointerDown = (e: ReactPointerEvent<HTMLElement>, l: DesignLayer) => {
    if (l.type === "dim" || l.type === "gradient") return;
    e.preventDefault();
    e.stopPropagation();
    setSelected(l.id);
    const r = canvas.current!.getBoundingClientRect();
    const resize = l.type === "zone" && (e.target as HTMLElement).closest("[data-lpw-resize]") ? { left: l.x - l.w / 2, top: l.y - l.h / 2 } : undefined;
    drag.current = { id: l.id, sx: e.clientX, sy: e.clientY, x: l.x, y: l.y, w: r.width, h: r.height, resize };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const r1 = (v: number) => Math.round(v * 10) / 10;
      if (d.resize) {
        const { left, top } = d.resize;
        const right = Math.min(100, Math.max(left + 1, ((e.clientX - canvas.current!.getBoundingClientRect().left) / d.w) * 100));
        const bottom = Math.min(100, Math.max(top + 1, ((e.clientY - canvas.current!.getBoundingClientRect().top) / d.h) * 100));
        patch(d.id, { x: r1((left + right) / 2), y: r1((top + bottom) / 2), w: r1(right - left), h: r1(bottom - top) });
        return;
      }
      let x = d.x + ((e.clientX - d.sx) / d.w) * 100;
      let y = d.y + ((e.clientY - d.sy) / d.h) * 100;
      // snap to center lines
      if (Math.abs(x - 50) < 1) x = 50;
      if (Math.abs(y - 50) < 1) y = 50;
      patch(d.id, { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
    };
    const onUp = () => (drag.current = null);
    addEventListener("pointermove", onMove);
    addEventListener("pointerup", onUp);
    return () => {
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerup", onUp);
    };
  }, []);

  // measure which cells the floating QR card covers, whenever the layout changes
  useEffect(() => {
    const root = canvas.current;
    const g = gridEl.current;
    if (!root || !g) return;
    const measure = () => {
      const cards = [...root.querySelectorAll<HTMLElement>(COVER_SELECTOR)].map((e) => e.getBoundingClientRect());
      const rects = [...g.children].map((c) => c.getBoundingClientRect());
      const next = coveredCells(rects, cards);
      setRosterCells((prev) => (prev.join() === next.join() ? prev : next));
      const zones = [...root.querySelectorAll<HTMLElement>(SAFE_SELECTOR)].map((e) => e.getBoundingClientRect());
      const safe = coveredCells(rects, zones);
      setSafeCells((prev) => (prev.join() === safe.join() ? prev : safe));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    root.querySelectorAll(`${COVER_SELECTOR}, ${SAFE_SELECTOR}`).forEach((e) => ro.observe(e));
    measure();
    return () => ro.disconnect();
  }, [design, grid.cols, grid.rows, ratio]);

  // keyboard nudge
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!layer || layer.type === "dim" || layer.type === "gradient") return;
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, [role=slider], [role=combobox]")) return;
      const step = e.shiftKey ? 2 : 0.2;
      const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (!d) return;
      e.preventDefault();
      patch(layer.id, { x: Math.round((layer.x + d[0]) * 10) / 10, y: Math.round((layer.y + d[1]) * 10) / 10 });
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });

  const cells = grid.cols * grid.rows;
  const qrTaken = new Set(qrCells(design, grid.cols, grid.rows, false));
  const publish = () =>
    start(async () => {
      const r = await publishDesign(design);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setVersion(r.data ?? version + 1);
      setPubAt(new Date().toISOString());
      setPubDesign(design);
      toast.success("Published. Walls update within a few seconds.");
    });

  return (
    <div className="flex flex-col gap-4">
      <FontFaces fonts={fonts} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <ToggleGroup type="single" variant="outline" size="sm" value={ratio} onValueChange={(v) => v && setRatio(v)}>
            {wallSizes.map((w, i) => (
              <ToggleGroupItem key={`wall:${i}`} value={`wall:${i}`} title={`${w.w} × ${w.h}`}>
                {w.name}
              </ToggleGroupItem>
            ))}
            {RATIOS.map((r) => (
              <ToggleGroupItem key={r.id} value={r.id}>
                {r.id}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {saving === "saving" ? "Saving draft… · " : saving === "saved" ? "Draft saved · " : ""}Live: v{version}
            {pubAt ? `, published ${ago(new Date(pubAt).getTime())}` : ""}
          </span>
          {dirty && <Badge variant="secondary">Unpublished changes</Badge>}
          <Button variant="outline" size="sm" disabled={!dirty || pending} onClick={() => setDesign(pubDesign)}>
            Discard changes
          </Button>
          <Button size="sm" disabled={!dirty || pending} onClick={publish}>
            Publish to walls
          </Button>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-3">
          <div
            ref={canvas}
            className="relative mx-auto w-full overflow-hidden rounded-lg border select-none"
            style={{ aspectRatio: `${aspect.w} / ${aspect.h}`, background: design.background, maxHeight: "70vh", maxWidth: `calc(70vh * ${aspect.w / aspect.h})`, containerType: "size" }}
            onPointerDown={() => setSelected(null)}
          >
            <DesignOverlay behind design={design} fonts={fonts} assets={assetMap} qrUrl={null} selectedId={selected} onLayerPointerDown={onLayerPointerDown} />
            <div
              ref={gridEl}
              className="absolute inset-0 grid transition-opacity"
              style={{
                // a background layer is selected: let it show through, and be dragged, under the photos
                ...(layer && isBehind(layer) ? { opacity: 0.25, pointerEvents: "none" as const } : {}),
                // same layout as the wall engine, so the QR cell lines up
                gridTemplateColumns: `repeat(${grid.cols}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${grid.rows}, minmax(0, 1fr))`,
                gap: `${design.gap}cqh`,
                padding: `${design.gap}cqh`,
              }}
            >
              {Array.from({ length: cells }, (_, i) => {
                if (qrTaken.has(i)) return <div key={i} />;
                const t = thumbs.length ? thumbs[i % thumbs.length] : null;
                return t ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={i} src={t} alt="" className="size-full object-cover" style={{ borderRadius: `${design.radius}cqh` }} draggable={false} />
                ) : (
                  <div key={i} className="size-full bg-zinc-800" style={{ borderRadius: `${design.radius}cqh`, opacity: 0.4 + ((i * 37) % 60) / 100 }} />
                );
              })}
            </div>
            <DesignOverlay design={design} fonts={fonts} assets={assetMap} qrUrl={qrUrl} grid={grid} selectedId={selected} onLayerPointerDown={onLayerPointerDown} />
            {(rosterCells.length > 0 || qrTaken.size > 0 || safeCells.length > 0) && (
              <div
                className="pointer-events-none absolute inset-0 z-20 grid"
                style={{
                  gridTemplateColumns: `repeat(${grid.cols}, minmax(0, 1fr))`,
                  gridTemplateRows: `repeat(${grid.rows}, minmax(0, 1fr))`,
                  gap: `${design.gap}cqh`,
                  padding: `${design.gap}cqh`,
                }}
              >
                {Array.from({ length: cells }, (_, i) =>
                  rosterCells.includes(i) ? (
                    <div key={i} className="relative border-2 border-dashed border-amber-400 bg-amber-400/15" style={{ borderRadius: `${design.radius}cqh` }}>
                      <span className="absolute top-1 left-1 rounded bg-amber-400 px-1 text-[10px] leading-4 font-semibold text-amber-950">Roster only</span>
                    </div>
                  ) : qrTaken.has(i) ? (
                    <div key={i} className="relative">
                      <span className="absolute top-1 left-1 rounded bg-sky-400 px-1 text-[10px] leading-4 font-semibold text-sky-950">No photos</span>
                    </div>
                  ) : safeCells.includes(i) ? (
                    <div key={i} className="bg-rose-400/20" style={{ borderRadius: `${design.radius}cqh` }} />
                  ) : (
                    <div key={i} />
                  ),
                )}
              </div>
            )}
          </div>
          <p className="text-center text-xs text-muted-foreground">
            The photos are frozen here so you can place things. Drag to move, arrow keys to nudge (Shift for bigger steps). Positions are relative, so the design fits any wall size.
          </p>
          {safeCells.length > 0 && (
            <p className="text-center text-xs text-rose-600">
              Tinted cells touch a safe zone. A new guest photo never makes its first appearance there; it can rotate in later. Safe zones don&apos;t show on the wall.
            </p>
          )}
          {rosterCells.length > 0 && (
            <p className="text-center text-xs text-amber-600">
              Cells marked Roster only are partly under the QR card or a protected layer. The wall only plays roster photos there, so a guest photo is never hidden behind it.
            </p>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <Card className="gap-4 py-4">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Layers</CardTitle>
              <div className="flex gap-1">
                <Button size="icon-sm" variant="ghost" title="Add text" onClick={() => add("text")}>
                  <TypeIcon />
                </Button>
                <Button size="icon-sm" variant="ghost" title="Add overlay image" onClick={() => add("image")}>
                  <ImageIcon />
                </Button>
                <Button size="icon-sm" variant="ghost" title="Add QR" onClick={() => add("qr")}>
                  <QrCodeIcon />
                </Button>
                <Button size="icon-sm" variant="ghost" title="Add dim" onClick={() => add("dim")}>
                  <SquareIcon />
                </Button>
                <Button size="icon-sm" variant="ghost" title="Add gradient overlay" onClick={() => add("gradient")}>
                  <BlendIcon />
                </Button>
                <Button size="icon-sm" variant="ghost" title="Add countdown" onClick={() => add("countdown")}>
                  <TimerIcon />
                </Button>
                <Button size="icon-sm" variant="ghost" title="Add safe zone" onClick={() => add("zone")}>
                  <ShieldIcon />
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col gap-0.5">
                {[...design.layers].reverse().map((l) => (
                  <li key={l.id}>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelected(l.id)}
                      onKeyDown={(e) => e.key === "Enter" && setSelected(l.id)}
                      className={cn("flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent", selected === l.id && "bg-accent font-medium")}
                    >
                      <span className={cn("min-w-0 flex-1 truncate", l.hidden && "text-muted-foreground line-through")}>
                        {l.name || l.type}
                        {l.type === "text" && <span className="ml-1.5 text-xs text-muted-foreground">“{l.text.slice(0, 20)}”</span>}
                        {l.type === "countdown" && (
                          <span suppressHydrationWarning className="ml-1.5 text-xs text-muted-foreground">
                            {l.mode === "timer" ? `${formatLength(l.timerSeconds ?? DEFAULT_TIMER_SECONDS)} on cue` : l.target ? formatTarget(l.target) : "no time set"}
                          </span>
                        )}
                        {isBehind(l) && <span className="ml-1.5 text-xs text-muted-foreground">behind photos</span>}
                      </span>
                      <Button size="icon-xs" variant="ghost" title="Move up" onClick={(e) => (e.stopPropagation(), move(l.id, 1))}>
                        <ArrowUpIcon />
                      </Button>
                      <Button size="icon-xs" variant="ghost" title="Move down" onClick={(e) => (e.stopPropagation(), move(l.id, -1))}>
                        <ArrowDownIcon />
                      </Button>
                      <Button size="icon-xs" variant="ghost" title={l.hidden ? "Show" : "Hide"} onClick={(e) => (e.stopPropagation(), patch(l.id, { hidden: !l.hidden }))}>
                        {l.hidden ? <EyeOffIcon /> : <EyeIcon />}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          {layer ? (
            <LayerProps layer={layer} patch={(p) => patch(layer.id, p)} onRemove={() => remove(layer.id)} fonts={assets.filter((a) => a.kind === "font")} images={images} />
          ) : (
            <Card className="gap-4 py-4">
              <CardHeader>
                <CardTitle>Canvas</CardTitle>
              </CardHeader>
              <CardContent>
                <FieldGroup>
                  <ColorRow label="Background" value={design.background} onChange={(v) => isHex(v) && setDesign((d) => ({ ...d, background: v }))} />
                  <SliderRow label="Gap between photos" min={0} max={3} step={0.05} value={design.gap} onChange={(gap) => setDesign((d) => ({ ...d, gap }))} format={(v) => `${v.toFixed(2)}%`} />
                  <SliderRow label="Rounded corners" min={0} max={30} step={1} value={design.radius} onChange={(radius) => setDesign((d) => ({ ...d, radius }))} format={(v) => `${v}%`} />
                </FieldGroup>
              </CardContent>
            </Card>
          )}

          <Card className="gap-4 py-4">
            <CardHeader>
              <CardTitle>Fonts and overlays</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="flex flex-wrap gap-2">
                <AssetUpload accept={FONT_ACCEPT} label="Upload font" onUploaded={(a) => setAssets((s) => [...s, a])} />
                <AssetUpload accept={IMAGE_ACCEPT} label="Upload PNG / SVG" onUploaded={(a) => setAssets((s) => [...s, a])} />
              </div>
              {assets.some((a) => a.kind !== "audio") && (
                <ul className="flex flex-col gap-1 text-sm">
                  {/* songs belong to the Recap page */}
                  {assets.filter((a) => a.kind !== "audio").map((a) => (
                    <li key={a.id} className="flex items-center gap-2">
                      {a.kind === "image" ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={a.url} alt="" className="size-7 rounded bg-[repeating-conic-gradient(#d4d4d8_0_25%,#fff_0_50%)] bg-[length:8px_8px] object-contain" />
                      ) : (
                        <span className="flex size-7 items-center justify-center rounded bg-muted text-xs" style={{ fontFamily: `"${fontFamily(a.id)}"` }}>
                          Aa
                        </span>
                      )}
                      <span className="min-w-0 flex-1 truncate">{a.name}</span>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        title="Delete"
                        onClick={() =>
                          start(async () => {
                            const used = design.layers.some((l) => ((l.type === "text" || l.type === "countdown") && l.font === a.id) || (l.type === "image" && l.assetId === a.id) || (l.type === "qr" && l.logoAssetId === a.id));
                            if (used && !confirm(`"${a.name}" is used in the design. Delete it anyway?`)) return;
                            const r = await deleteAsset(a.id);
                            if (!r.ok) toast.error(r.error);
                            else setAssets((s) => s.filter((x) => x.id !== a.id));
                          })
                        }
                      >
                        <Trash2Icon />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-muted-foreground">Files are stored in your bucket. Use fonts you have a license for.</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

const LAYER_TITLES: Record<DesignLayer["type"], string> = { text: "Text", image: "Image", qr: "QR card", dim: "Dim", zone: "Safe zone", gradient: "Gradient overlay", countdown: "Countdown" };

/** When a countdown appears, in minutes before its time (0 = all along). */
const SHOW_FROM: [number, string][] = [
  [0, "All the time"],
  [1, "1 minute before"],
  [5, "5 minutes before"],
  [10, "10 minutes before"],
  [15, "15 minutes before"],
  [30, "30 minutes before"],
  [60, "1 hour before"],
  [120, "2 hours before"],
  [360, "6 hours before"],
  [1440, "1 day before"],
];

/** "5 min", "1 min 30 s", "45 s" */
function formatLength(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m && s ? `${m} min ${s} s` : m ? `${m} min` : `${s} s`;
}

const TIMER_PRESETS = [60, 180, 300, 600];

/** How long an on-cue timer runs: quick picks, or minutes and seconds typed in. */
function TimerLength({ seconds, onChange }: { seconds: number; onChange: (s: number) => void }) {
  const m = Math.floor(seconds / 60);
  const sec = seconds % 60;
  const set = (mm: number, ss: number) => onChange(Math.min(24 * 3600, Math.max(5, Math.round(mm) * 60 + Math.round(ss))));
  return (
    <Field>
      <FieldLabel htmlFor="cd-min">Length</FieldLabel>
      <div className="flex items-center gap-2">
        <Input id="cd-min" type="number" inputMode="numeric" min={0} max={1440} className="w-20" value={m} onChange={(e) => set(Number(e.target.value) || 0, sec)} />
        <span className="text-sm text-muted-foreground">min</span>
        <Input id="cd-sec" aria-label="Seconds" type="number" inputMode="numeric" min={0} max={59} className="w-20" value={sec} onChange={(e) => set(m, Math.min(59, Number(e.target.value) || 0))} />
        <span className="text-sm text-muted-foreground">s</span>
      </div>
      <ToggleGroup type="single" variant="outline" size="sm" value={TIMER_PRESETS.includes(seconds) ? String(seconds) : ""} onValueChange={(v) => v && onChange(Number(v))}>
        {TIMER_PRESETS.map((p) => (
          <ToggleGroupItem key={p} value={String(p)}>
            {p / 60} min
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Field>
  );
}

/** The next whole hour, an hour from now at the earliest: a placeholder the host changes. */
function defaultTarget() {
  const d = new Date(Date.now() + 60 * 60_000);
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  return d.toISOString();
}

function formatTarget(iso: string) {
  return new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

/** ISO time -> the value a datetime-local input wants, in this browser's time zone. */
function toLocalInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function FontSelect({ value, onChange, fonts }: { value: string; onChange: (v: string) => void; fonts: AssetItem[] }) {
  return (
    <Field>
      <FieldLabel>Font</FieldLabel>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Object.entries(SYSTEM_FONTS).map(([k, f]) => (
            <SelectItem key={k} value={k}>
              {f.label}
            </SelectItem>
          ))}
          {fonts.map((f) => (
            <SelectItem key={f.id} value={f.id}>
              {f.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

function LayerProps({
  layer,
  patch,
  onRemove,
  fonts,
  images,
}: {
  layer: DesignLayer;
  patch: (p: Partial<DesignLayer>) => void;
  onRemove: () => void;
  fonts: AssetItem[];
  images: AssetItem[];
}) {
  const pct = (v: number) => `${v.toFixed(1)}%`;
  return (
    <Card className="gap-4 py-4">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>{LAYER_TITLES[layer.type]}</CardTitle>
        <Button size="sm" variant="ghost" onClick={onRemove}>
          <Trash2Icon data-icon="inline-start" />
          Remove
        </Button>
      </CardHeader>
      <CardContent>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="layer-name">Layer name</FieldLabel>
            <Input id="layer-name" value={layer.name} maxLength={60} onChange={(e) => patch({ name: e.target.value })} />
          </Field>
          {layer.type === "text" && (
            <>
              <Field>
                <FieldLabel htmlFor="layer-text">Text</FieldLabel>
                <Textarea id="layer-text" rows={2} value={layer.text} maxLength={300} onChange={(e) => patch({ text: e.target.value })} />
              </Field>
              <Field>
                <FieldLabel>Font</FieldLabel>
                <Select value={layer.font} onValueChange={(font) => patch({ font })}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(SYSTEM_FONTS).map(([k, f]) => (
                      <SelectItem key={k} value={k}>
                        {f.label}
                      </SelectItem>
                    ))}
                    {fonts.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <SliderRow label="Size" min={0.5} max={40} step={0.1} value={layer.size} onChange={(size) => patch({ size })} format={pct} hint="Percent of the wall's height." />
              <SliderRow label="Weight" min={100} max={900} step={100} value={layer.weight} onChange={(weight) => patch({ weight })} />
              <SliderRow label="Letter spacing" min={-0.1} max={0.5} step={0.005} value={layer.letterSpacing} onChange={(letterSpacing) => patch({ letterSpacing })} format={(v) => `${v.toFixed(3)}em`} />
              <ColorRow label="Color" value={layer.color} onChange={(color) => isHex(color) && patch({ color })} />
              <Field>
                <FieldLabel>Align</FieldLabel>
                <ToggleGroup type="single" variant="outline" size="sm" value={layer.align} onValueChange={(v) => v && patch({ align: v as "left" | "center" | "right" })}>
                  <ToggleGroupItem value="left">Left</ToggleGroupItem>
                  <ToggleGroupItem value="center">Center</ToggleGroupItem>
                  <ToggleGroupItem value="right">Right</ToggleGroupItem>
                </ToggleGroup>
              </Field>
              <SwitchRow label="All caps" checked={layer.uppercase} onChange={(uppercase) => patch({ uppercase })} />
              <SwitchRow label="Shadow" checked={layer.shadow} onChange={(shadow) => patch({ shadow })} />
              <SwitchRow
                label="Keep guest photos out from under it"
                checked={!!layer.protect}
                onChange={(protect) => patch({ protect })}
                hint="Cells this covers only play roster photos, so a guest's photo is never hidden behind it. They're marked Roster only above."
              />
            </>
          )}
          {layer.type === "image" && (
            <>
              <Field>
                <FieldLabel>Image</FieldLabel>
                <Select value={layer.assetId ?? ""} onValueChange={(assetId) => patch({ assetId })}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Upload an image first" />
                  </SelectTrigger>
                  <SelectContent>
                    {images.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              {!(layer.behind && layer.fill) && (
                <SliderRow label="Width" min={1} max={200} step={0.5} value={layer.w} onChange={(w) => patch({ w })} format={pct} hint="Percent of the wall's width. 100% covers the whole wall." />
              )}
              <SliderRow label="Opacity" min={0} max={1} step={0.01} value={layer.opacity} onChange={(opacity) => patch({ opacity })} format={(v) => `${Math.round(v * 100)}%`} />
              <SwitchRow
                label="Behind the photos"
                checked={!!layer.behind}
                onChange={(behind) => patch({ behind })}
                hint="Use it as the wall's background: it shows between the falling photos (and in the gaps of a grid). The photos are faded here while it's selected so you can place it."
              />
              {layer.behind ? (
                <SwitchRow label="Fill the whole wall" checked={!!layer.fill} onChange={(fill) => patch({ fill })} hint="Stretches and crops it to cover any wall size. Turn off to place and size it yourself." />
              ) : (
                <SwitchRow
                  label="Keep guest photos out from under it"
                  checked={!!layer.protect}
                  onChange={(protect) => patch({ protect })}
                  hint="Cells this covers only play roster photos, so a guest's photo is never hidden behind it. They're marked Roster only above."
                />
              )}
            </>
          )}
          {layer.type === "qr" && (
            <>
              <SwitchRow
                label="Sit in a grid cell"
                checked={layer.cell !== false}
                onChange={(cell) => patch({ cell })}
                hint="On: the card fills the cell nearest to where you drag it, and no photos play there. Off: place and size it freely over the photos; the cells under it only show roster photos, never guest photos."
              />
              {layer.cell === false && (
                <SliderRow label="Size" min={8} max={80} step={0.5} value={layer.size} onChange={(size) => patch({ size })} format={pct} hint="Percent of the wall's height. Guests need to scan it from across the room." />
              )}
              <Field>
                <FieldLabel>Style</FieldLabel>
                <ToggleGroup type="single" variant="outline" size="sm" value={layer.style} onValueChange={(v) => v && patch({ style: v as "classic" | "dots" | "rounded" })}>
                  <ToggleGroupItem value="classic">Classic</ToggleGroupItem>
                  <ToggleGroupItem value="rounded">Rounded</ToggleGroupItem>
                  <ToggleGroupItem value="dots">Dots</ToggleGroupItem>
                </ToggleGroup>
              </Field>
              <Field>
                <FieldLabel htmlFor="qr-label">Label</FieldLabel>
                <Input id="qr-label" value={layer.label} maxLength={60} onChange={(e) => patch({ label: e.target.value })} />
              </Field>
              <Field>
                <FieldLabel>Logo in the middle</FieldLabel>
                <Select value={layer.logoAssetId ?? "none"} onValueChange={(v) => patch({ logoAssetId: v === "none" ? null : v })}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {images.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <ColorRow label="Card color" value={layer.cardColor} onChange={(cardColor) => isHex(cardColor) && patch({ cardColor })} />
              <ColorRow label="Label color" value={layer.textColor} onChange={(textColor) => isHex(textColor) && patch({ textColor })} />
              <SwitchRow label="Light code on dark" checked={layer.inverse} onChange={(inverse) => patch({ inverse })} hint="Some phones read inverted codes slower. Test it before the event." />
            </>
          )}
          {layer.type === "countdown" && (
            <>
              <Field>
                <FieldLabel>Counts down</FieldLabel>
                <ToggleGroup type="single" variant="outline" size="sm" value={layer.mode ?? "time"} onValueChange={(v) => v && patch({ mode: v as "time" | "timer" })}>
                  <ToggleGroupItem value="time">To a time</ToggleGroupItem>
                  <ToggleGroupItem value="timer">A set length, on cue</ToggleGroupItem>
                </ToggleGroup>
                <FieldDescription>
                  {layer.mode === "timer"
                    ? "Like a 5 minute timer. It stays off the wall until you press Start in the Countdowns panel of the stats window (/wall/stats), then every wall counts down together."
                    : "Counts to a date and time you pick, like midnight."}
                </FieldDescription>
              </Field>
              {layer.mode === "timer" ? (
                <TimerLength seconds={layer.timerSeconds ?? DEFAULT_TIMER_SECONDS} onChange={(timerSeconds) => patch({ timerSeconds })} />
              ) : (
                <>
                  <Field>
                    <FieldLabel htmlFor="cd-target">Counts down to</FieldLabel>
                    <Input
                      id="cd-target"
                      type="datetime-local"
                      step={1}
                      value={toLocalInput(layer.target)}
                      onChange={(e) => {
                        const d = new Date(e.target.value);
                        patch({ target: e.target.value && !Number.isNaN(d.getTime()) ? d.toISOString() : null });
                      }}
                    />
                    <FieldDescription>
                      In your time zone ({Intl.DateTimeFormat().resolvedOptions().timeZone}). The photos keep playing behind it, and every wall shows the same second because it follows the server&apos;s clock.
                    </FieldDescription>
                  </Field>
                  <Field>
                    <FieldLabel>Show it on the wall</FieldLabel>
                    <Select value={String(layer.showMinutes ?? 0)} onValueChange={(v) => patch({ showMinutes: Number(v) })}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SHOW_FROM.map(([m, label]) => (
                          <SelectItem key={m} value={String(m)}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldDescription>Until then the wall plays as usual, and the countdown eases in on cue. The editor always shows it so you can place it.</FieldDescription>
                  </Field>
                </>
              )}
              <Field>
                <FieldLabel htmlFor="cd-label">Line above the numbers</FieldLabel>
                <Input id="cd-label" value={layer.label} maxLength={80} placeholder="e.g. Countdown to midnight" onChange={(e) => patch({ label: e.target.value })} />
              </Field>
              <Field>
                <FieldLabel>Look</FieldLabel>
                <ToggleGroup type="single" variant="outline" size="sm" value={layer.style} onValueChange={(v) => v && patch({ style: v as "clock" | "units" })}>
                  <ToggleGroupItem value="clock">Clock 01:23:45</ToggleGroupItem>
                  <ToggleGroupItem value="units">Numbers with units</ToggleGroupItem>
                </ToggleGroup>
                <FieldDescription>Days and hours drop off as they run out, so the last minutes read as a big 4:59.</FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="cd-end">At zero, show</FieldLabel>
                <Textarea id="cd-end" rows={2} value={layer.endText} maxLength={120} placeholder="Leave empty to hide the countdown at zero" onChange={(e) => patch({ endText: e.target.value })} />
              </Field>
              {layer.endText.trim() && (
                <SliderRow
                  label="Then hide it after"
                  min={0}
                  max={120}
                  step={1}
                  value={layer.endMinutes}
                  onChange={(endMinutes) => patch({ endMinutes })}
                  format={(v) => (v === 0 ? "Never" : `${v} min`)}
                  hint="Never keeps the message up until you hide or remove the layer."
                />
              )}
              <FontSelect value={layer.font} onChange={(font) => patch({ font })} fonts={fonts} />
              <SliderRow label="Size" min={1} max={60} step={0.5} value={layer.size} onChange={(size) => patch({ size })} format={pct} hint="Height of the numbers, in percent of the wall's height." />
              <SliderRow label="Weight" min={100} max={900} step={100} value={layer.weight} onChange={(weight) => patch({ weight })} />
              <ColorRow label="Color" value={layer.color} onChange={(color) => isHex(color) && patch({ color })} />
              <Field>
                <FieldLabel>Align</FieldLabel>
                <ToggleGroup type="single" variant="outline" size="sm" value={layer.align} onValueChange={(v) => v && patch({ align: v as "left" | "center" | "right" })}>
                  <ToggleGroupItem value="left">Left</ToggleGroupItem>
                  <ToggleGroupItem value="center">Center</ToggleGroupItem>
                  <ToggleGroupItem value="right">Right</ToggleGroupItem>
                </ToggleGroup>
              </Field>
              <SwitchRow label="Shadow" checked={layer.shadow} onChange={(shadow) => patch({ shadow })} />
              <SwitchRow label="Panel behind it" checked={layer.card} onChange={(card) => patch({ card })} hint="A soft see-through panel, so the numbers read over busy photos." />
              {layer.card && (
                <>
                  <ColorRow label="Panel color" value={layer.cardColor} onChange={(cardColor) => isHex(cardColor) && patch({ cardColor })} />
                  <SliderRow label="Panel opacity" min={0} max={1} step={0.01} value={layer.cardOpacity} onChange={(cardOpacity) => patch({ cardOpacity })} format={(v) => `${Math.round(v * 100)}%`} />
                </>
              )}
              <SwitchRow
                label="Keep guest photos out from under it"
                checked={!!layer.protect}
                onChange={(protect) => patch({ protect })}
                hint="Cells this covers only play roster photos, so a guest's photo is never hidden behind it. They're marked Roster only above."
              />
              <p className="text-xs text-muted-foreground">The countdown is left out of the after-event video.</p>
            </>
          )}
          {layer.type === "zone" && (
            <>
              <p className="text-xs text-muted-foreground">
                A new guest photo never makes its first appearance in the cells this touches, so guests see it land somewhere clear. It can rotate into the zone later. The zone is invisible on the wall. Drag it to move, or drag its corner to resize.
              </p>
              <SliderRow label="Width" min={1} max={100} step={0.5} value={layer.w} onChange={(w) => patch({ w })} format={pct} hint="Percent of the wall's width." />
              <SliderRow label="Height" min={1} max={100} step={0.5} value={layer.h} onChange={(h) => patch({ h })} format={pct} hint="Percent of the wall's height." />
            </>
          )}
          {layer.type === "gradient" && (
            <>
              <Field>
                <FieldLabel>Shape</FieldLabel>
                <ToggleGroup type="single" variant="outline" size="sm" value={layer.kind} onValueChange={(v) => v && patch({ kind: v as "linear" | "radial" })}>
                  <ToggleGroupItem value="linear">Linear</ToggleGroupItem>
                  <ToggleGroupItem value="radial">From the center</ToggleGroupItem>
                </ToggleGroup>
              </Field>
              {layer.kind === "linear" && (
                <>
                  <Field>
                    <FieldLabel>Starts from</FieldLabel>
                    <ToggleGroup type="single" variant="outline" size="sm" value={String(layer.angle)} onValueChange={(v) => v && patch({ angle: Number(v) })}>
                      <ToggleGroupItem value="0">Bottom</ToggleGroupItem>
                      <ToggleGroupItem value="180">Top</ToggleGroupItem>
                      <ToggleGroupItem value="90">Left</ToggleGroupItem>
                      <ToggleGroupItem value="270">Right</ToggleGroupItem>
                    </ToggleGroup>
                  </Field>
                  <SliderRow label="Angle" min={0} max={360} step={1} value={layer.angle} onChange={(angle) => patch({ angle })} format={(v) => `${Math.round(v)}°`} />
                </>
              )}
              <ColorRow label={layer.kind === "radial" ? "Center color" : "Start color"} value={layer.from} onChange={(from) => isHex(from) && patch({ from })} />
              <SliderRow label="Start opacity" min={0} max={1} step={0.01} value={layer.fromOpacity} onChange={(fromOpacity) => patch({ fromOpacity })} format={(v) => `${Math.round(v * 100)}%`} />
              <ColorRow label={layer.kind === "radial" ? "Edge color" : "End color"} value={layer.to} onChange={(to) => isHex(to) && patch({ to })} />
              <SliderRow label="End opacity" min={0} max={1} step={0.01} value={layer.toOpacity} onChange={(toOpacity) => patch({ toOpacity })} format={(v) => `${Math.round(v * 100)}%`} />
              <SliderRow label="Fade starts" min={0} max={100} step={1} value={layer.start} onChange={(start) => patch({ start })} format={(v) => `${Math.round(v)}%`} />
              <SliderRow label="Fade ends" min={0} max={100} step={1} value={layer.end} onChange={(end) => patch({ end })} format={(v) => `${Math.round(v)}%`} hint="How far across the wall the fade reaches. Use opacity 0 at the end for a soft edge." />
              <SwitchRow
                label="Behind the photos"
                checked={!!layer.behind}
                onChange={(behind) => patch({ behind })}
                hint="Use it as the wall's background: it shows between the falling photos (and in the gaps of a grid), on top of the background color."
              />
            </>
          )}
          {layer.type === "dim" && (
            <>
              <SliderRow label="Amount" min={0} max={0.95} step={0.01} value={layer.amount} onChange={(amount) => patch({ amount })} format={(v) => `${Math.round(v * 100)}%`} />
              <Field>
                <FieldLabel>Where</FieldLabel>
                <ToggleGroup type="single" variant="outline" size="sm" value={layer.mode} onValueChange={(v) => v && patch({ mode: v as "even" | "bottom" | "top" | "center" })}>
                  <ToggleGroupItem value="even">Even</ToggleGroupItem>
                  <ToggleGroupItem value="center">Center</ToggleGroupItem>
                  <ToggleGroupItem value="top">Top</ToggleGroupItem>
                  <ToggleGroupItem value="bottom">Bottom</ToggleGroupItem>
                </ToggleGroup>
              </Field>
            </>
          )}
          {layer.type !== "dim" && layer.type !== "gradient" && (
            <div className="grid grid-cols-2 gap-3">
              <Field>
                <FieldLabel htmlFor="layer-x">X %</FieldLabel>
                <Input id="layer-x" type="number" step={0.1} value={layer.x} onChange={(e) => patch({ x: Number(e.target.value) })} />
              </Field>
              <Field>
                <FieldLabel htmlFor="layer-y">Y %</FieldLabel>
                <Input id="layer-y" type="number" step={0.1} value={layer.y} onChange={(e) => patch({ y: Number(e.target.value) })} />
              </Field>
            </div>
          )}
        </FieldGroup>
      </CardContent>
    </Card>
  );
}
