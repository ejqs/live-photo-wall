"use client";

import {
  ArrowDownIcon,
  ArrowUpIcon,
  CopyIcon,
  ExpandIcon,
  FilmIcon,
  ImageIcon,
  ImagesIcon,
  MonitorPlayIcon,
  MusicIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  SaveIcon,
  SquareIcon,
  StarIcon,
  Trash2Icon,
  TypeIcon,
  UploadIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { playRecapOnWalls, requestExport, saveRecap, deleteExport } from "@/app/account/actions";
import { AUDIO_ACCEPT, AssetUpload, IMAGE_ACCEPT } from "@/components/admin/asset-upload";
import { ColorRow, SliderRow, SwitchRow, isHex } from "@/components/admin/controls";
import { ExportStatus } from "@/components/admin/overview/downloads-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { AssetItem } from "@/lib/admin-data";
import type { ExportView } from "@/lib/export-view";
import { SYSTEM_FONTS } from "@/lib/settings-types";
import { cn } from "@/lib/utils";
import { RecapMusic } from "@/recap/music";
import { RecapStage, recapUrls, usePreload } from "@/recap/stage";
import { buildTimeline, fmtTime, scenePhotos, type Timeline } from "@/recap/timeline";
import { DEFAULT_RECAP, type RecapData, type RecapImageScene, type RecapMomentScene, type RecapPhoto, type RecapPhotosScene, type RecapScene, type RecapSettings, type RecapTitleScene } from "@/recap/types";
import { imgUrl } from "@/wall/types";

type Live = { startedAt: number; duration: number } | null;

const newId = () => Math.random().toString(36).slice(2, 10);

function sceneLabel(s: RecapScene) {
  if (s.type === "title") return "Title card";
  if (s.type === "image") return "Image";
  if (s.type === "moment") return "Highlight moment";
  const from = { guests: "Guest photos", roster: "Roster photos", all: "Everyone’s photos", picked: "Hand-picked photos" }[s.from];
  const style = { slideshow: "slideshow", collage: "collage", mosaic: "mosaic" }[s.style];
  return `${from} · ${style}`;
}

function SceneIcon({ s }: { s: RecapScene }) {
  const Icon = s.type === "title" ? TypeIcon : s.type === "image" ? ImageIcon : s.type === "moment" ? StarIcon : ImagesIcon;
  return <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />;
}

const TYPE_COLORS: Record<RecapScene["type"], string> = { title: "bg-zinc-400", image: "bg-violet-500", moment: "bg-amber-400", photos: "bg-sky-500" };

export function RecapEditor({
  initial,
  assets: initialAssets,
  recapExport,
  live,
  pubmat = [],
}: {
  initial: RecapData;
  assets: AssetItem[];
  recapExport: ExportView | null;
  live: Live;
  /** the event pubmat's image ids, offered first in image pickers */
  pubmat?: string[];
}) {
  const router = useRouter();
  const [recap, setRecap] = useState<RecapSettings>(initial.recap);
  const [saved, setSaved] = useState(() => JSON.stringify(initial.recap));
  const [assets, setAssets] = useState(initialAssets);
  const [selected, setSelected] = useState<string | null>(initial.recap.scenes[0]?.id ?? null);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [aspect, setAspect] = useState<"16:9" | "9:16">("16:9");
  const [size, setSize] = useState<"1920x1080" | "3840x2160" | "1080x1920">("1920x1080");
  const [pending, start] = useTransition();
  const dirty = JSON.stringify(recap) !== saved;

  const data: RecapData = useMemo(
    () => ({ ...initial, recap, assets: { ...initial.assets, ...Object.fromEntries(assets.filter((a) => a.kind !== "font").map((a) => [a.id, a.url])) } }),
    [initial, recap, assets],
  );
  const tl = useMemo(() => buildTimeline(data), [data]);
  const urls = useMemo(() => recapUrls(data, tl), [data, tl]);
  const loaded = usePreload(urls, 6);

  // the preview clock
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const next = tRef.current + (now - last) / 1000;
      last = now;
      if (next >= tl.duration) {
        setT(tl.duration);
        setPlaying(false);
        return;
      }
      setT(next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, tl.duration]);

  const togglePlay = useCallback(() => {
    if (!playing && tRef.current >= tl.duration - 0.05) setT(0);
    setPlaying((p) => !p);
  }, [playing, tl.duration]);

  // poll while the worker renders
  const busy = recapExport?.status === "queued" || recapExport?.status === "running";
  useEffect(() => {
    if (!busy) return;
    const id = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(id);
  }, [busy, router]);

  const selectedRef = useRef(selected);
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);
  const setScene = (id: string, fn: (s: RecapScene) => RecapScene) => setRecap((r) => ({ ...r, scenes: r.scenes.map((s) => (s.id === id ? fn(s) : s)) }));
  const seekTo = (id: string) => {
    const s = tl.scenes.find((x) => x.scene.id === id);
    if (s) setT(Math.min(tl.duration, s.start + (s.index === 0 ? 0 : 0.8)));
  };
  const select = (id: string) => {
    setSelected(id);
    seekTo(id);
  };
  const add = (scene: RecapScene) => {
    setRecap((r) => {
      const at = r.scenes.findIndex((s) => s.id === selectedRef.current);
      const scenes = [...r.scenes];
      scenes.splice(at < 0 ? scenes.length : at + 1, 0, scene);
      return { ...r, scenes };
    });
    setSelected(scene.id);
  };
  const move = (id: string, d: -1 | 1) =>
    setRecap((r) => {
      const i = r.scenes.findIndex((s) => s.id === id);
      const j = i + d;
      if (i < 0 || j < 0 || j >= r.scenes.length) return r;
      const scenes = [...r.scenes];
      [scenes[i], scenes[j]] = [scenes[j], scenes[i]];
      return { ...r, scenes };
    });
  const remove = (id: string) => setRecap((r) => ({ ...r, scenes: r.scenes.filter((s) => s.id !== id) }));
  const duplicate = (s: RecapScene) => add({ ...s, id: newId() });

  const save = () =>
    start(async () => {
      const clean: RecapSettings = {
        ...recap,
        textColor: isHex(recap.textColor) ? recap.textColor : DEFAULT_RECAP.textColor,
        background: isHex(recap.background) ? recap.background : DEFAULT_RECAP.background,
        scenes: recap.scenes.map((s) => (s.type === "title" && !isHex(s.background) ? { ...s, background: "#000000" } : s)),
      };
      const res = await saveRecap(clean);
      if (!res.ok) return void toast.error(res.error);
      const next = { ...clean, version: res.data ?? clean.version };
      setRecap(next);
      setSaved(JSON.stringify(next));
      toast.success("Recap saved");
    });

  const walls = (play: boolean) =>
    start(async () => {
      if (play && dirty) return void toast.error("Save first: the walls play the saved recap.");
      const res = await playRecapOnWalls(play);
      if (!res.ok) return void toast.error(res.error);
      toast.success(play ? "Starting on every wall in a few seconds" : "Stopped on every wall");
      router.refresh();
    });

  const render = () =>
    start(async () => {
      if (dirty) return void toast.error("Save first: the video uses the saved recap.");
      const res = await requestExport("recap", { size });
      if (!res.ok) return void toast.error(res.error);
      toast.success("Rendering the recap. This takes a while; you can leave this page.");
      router.refresh();
    });

  // keyboard: space plays or pauses the preview (not while typing)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.code !== "Space" || el.closest("input, textarea, [role=dialog], button, [role=slider]")) return;
      e.preventDefault();
      togglePlay();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePlay]);

  // paste (Cmd/Ctrl+V) or drop an image anywhere on the page: it goes into the open image or title
  // scene, or becomes a new image scene after it
  const recapRef = useRef(recap);
  useEffect(() => {
    recapRef.current = recap;
  }, [recap]);
  const upload = useCallback(async (file: File): Promise<AssetItem | null> => {
    const ext = (file.type.split("/")[1] ?? "png").replace("jpeg", "jpg").replace("svg+xml", "svg");
    const name = file.name && file.name !== "image.png" ? file.name : `pasted-image-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.${ext}`;
    const form = new FormData();
    form.set("file", new File([file], name, { type: file.type }));
    const res = await fetch("/api/admin/assets", { method: "POST", body: form });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(body.error ?? "Couldn’t upload that image.");
      return null;
    }
    const a = { ...body.asset, bytes: file.size } as AssetItem;
    setAssets((list) => [...list, a]);
    return a;
  }, []);
  const placeImage = useCallback(
    async (file: File) => {
      const a = await upload(file);
      if (!a) return;
      const cur = recapRef.current.scenes.find((x) => x.id === selectedRef.current);
      if (cur?.type === "image") {
        setScene(cur.id, (x) => ({ ...x, assetId: a.id }) as RecapScene);
        toast.success("Image placed in the selected scene");
      } else if (cur?.type === "title") {
        // a pasted graphic on a title card is most often the title itself (a logo, a title graphic)
        setScene(cur.id, (x) => ({ ...x, imageAssetId: a.id, imageRole: "title" }) as RecapScene);
        toast.success("Image used as the title. Switch it to the background in the scene if you prefer.");
      } else {
        add(imageScene(a.id));
        toast.success("Added an image scene");
      }
    },
    [upload],
  );
  useEffect(() => {
    const fileOf = (items: DataTransferItemList | undefined) => {
      for (const it of Array.from(items ?? [])) if (it.kind === "file" && it.type.startsWith("image/")) return it.getAsFile();
      return null;
    };
    const onPaste = (e: ClipboardEvent) => {
      const f = fileOf(e.clipboardData?.items);
      if (!f) return;
      e.preventDefault();
      void placeImage(f);
    };
    const onDragOver = (e: DragEvent) => {
      if (Array.from(e.dataTransfer?.items ?? []).some((it) => it.kind === "file")) e.preventDefault();
    };
    const onDrop = (e: DragEvent) => {
      const f = fileOf(e.dataTransfer?.items);
      if (!f) return;
      e.preventDefault();
      void placeImage(f);
    };
    window.addEventListener("paste", onPaste);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("drop", onDrop);
    };
  }, [placeImage]);
  const images = useMemo(() => ({ images: assets.filter((a) => a.kind === "image"), pubmat, upload }), [assets, pubmat, upload]);

  const musicUrl = recap.musicAssetId ? (data.assets[recap.musicAssetId] ?? null) : null;
  // eslint-disable-next-line react-hooks/purity -- re-rendered after each press; a stale label only lasts until then
  const liveNow = live && Date.now() < live.startedAt + live.duration * 1000;

  return (
    <ImagesContext value={images}>
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(360px,440px)]">
      <div className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-6">
        <Card className="gap-3 py-3">
          <CardContent className="flex flex-col gap-3 px-3">
            <div className={cn("mx-auto w-full overflow-hidden rounded-md bg-black", aspect === "16:9" ? "aspect-video" : "aspect-[9/16] max-w-[min(100%,380px)]")}>
              {tl.duration > 0 ? (
                <RecapStage data={data} tl={tl} t={t} className="size-full" />
              ) : (
                <div className="flex size-full items-center justify-center p-6 text-center text-sm text-zinc-400">Nothing to play yet. Add a scene, or upload photos on the Photos page.</div>
              )}
            </div>
            <RecapMusic url={musicUrl} volume={recap.musicVolume} t={t} duration={tl.duration} playing={playing} />
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={togglePlay} disabled={!tl.duration} aria-label={playing ? "Pause" : "Play"}>
                {playing ? <PauseIcon data-icon="inline-start" /> : <PlayIcon data-icon="inline-start" />}
                {playing ? "Pause" : "Play"}
              </Button>
              <span className="font-mono text-sm tabular-nums">
                {fmtTime(t)} / {fmtTime(tl.duration)}
              </span>
              {loaded < urls.length && <span className="text-xs text-muted-foreground">Loading photos {loaded}/{urls.length}…</span>}
              <div className="grow" />
              <ToggleGroup type="single" variant="outline" size="sm" value={aspect} onValueChange={(v) => v && setAspect(v as "16:9" | "9:16")} aria-label="Preview shape">
                <ToggleGroupItem value="16:9">16:9</ToggleGroupItem>
                <ToggleGroupItem value="9:16">9:16</ToggleGroupItem>
              </ToggleGroup>
            </div>
            <TimelineBar tl={tl} t={t} selected={selected} onSeek={setT} onSelect={setSelected} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Show it</CardTitle>
            <CardDescription>
              Play the recap on the big screens at the end of the night, or download it as a video. Both use the saved recap{dirty ? ", so save your changes first" : ""}.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
              {liveNow ? (
                <Button variant="destructive" disabled={pending} onClick={() => walls(false)}>
                  <SquareIcon data-icon="inline-start" />
                  Stop on the walls
                </Button>
              ) : (
                <Button disabled={pending || !tl.duration} onClick={() => walls(true)}>
                  <MonitorPlayIcon data-icon="inline-start" />
                  Play on every wall
                </Button>
              )}
              <Button variant="outline" asChild>
                <a href="/recap" target="_blank" rel="noreferrer">
                  <ExpandIcon data-icon="inline-start" />
                  Open full screen player
                </a>
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              <strong className="font-medium text-foreground">Play on every wall</strong> starts it on all walls together about 8 seconds later, then the walls go back to the photos. Walls may play it
              without sound, because browsers block music until someone clicks. For sound, open the <strong className="font-medium text-foreground">full screen player</strong> on the computer
              connected to the speakers and press Play.
            </p>
            <div className="flex flex-wrap items-end gap-3 border-t pt-4">
              <Field className="w-auto">
                <FieldLabel>Video size</FieldLabel>
                <Select value={size} onValueChange={(v) => setSize(v as typeof size)}>
                  <SelectTrigger className="w-56">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="1920x1080">1920 × 1080</SelectItem>
                      <SelectItem value="3840x2160">3840 × 2160 (4K)</SelectItem>
                      <SelectItem value="1080x1920">1080 × 1920 (vertical)</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
              <Button variant="outline" disabled={pending || busy || !tl.duration} onClick={render}>
                <FilmIcon data-icon="inline-start" />
                Render MP4 ({fmtTime(tl.duration)})
              </Button>
            </div>
            <ExportStatus e={recapExport} onDelete={(id) => start(async () => void (await deleteExport(id), router.refresh()))} />
          </CardContent>
        </Card>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Scenes</CardTitle>
            <CardDescription>
              The recap plays these in order, each fading into the next. Click one to edit it. Paste (⌘V / Ctrl+V) or drop an image anywhere here to add it as a scene, or to put it in the open
              image or title scene.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {recap.scenes.length === 0 && <p className="text-sm text-muted-foreground">No scenes yet. Add one below.</p>}
            {recap.scenes.map((s, i) => {
              const timed = tl.scenes.find((x) => x.scene.id === s.id);
              const open = s.id === selected;
              return (
                <div key={s.id} className={cn("rounded-lg border", open ? "border-primary/60 bg-background shadow-xs" : "bg-background/60")}>
                  <div className="flex items-center gap-2 p-2 pl-3">
                    <button type="button" className="flex min-w-0 flex-1 items-center gap-2.5 text-left" onClick={() => select(s.id)} aria-expanded={open}>
                      <span className={cn("h-6 w-1 shrink-0 rounded-full", TYPE_COLORS[s.type])} aria-hidden />
                      <SceneIcon s={s} />
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate text-sm font-medium">{sceneLabel(s)}</span>
                        <span className="truncate text-xs text-muted-foreground">{sceneSummary(s, data, assets)}</span>
                      </span>
                    </button>
                    {timed ? <Badge variant="secondary">{fmtTime(timed.dur)}</Badge> : <Badge variant="outline">skipped</Badge>}
                    <div className="flex">
                      <Button size="icon-sm" variant="ghost" aria-label="Move up" disabled={i === 0} onClick={() => move(s.id, -1)}>
                        <ArrowUpIcon />
                      </Button>
                      <Button size="icon-sm" variant="ghost" aria-label="Move down" disabled={i === recap.scenes.length - 1} onClick={() => move(s.id, 1)}>
                        <ArrowDownIcon />
                      </Button>
                    </div>
                  </div>
                  {open && (
                    <div className="flex flex-col gap-4 border-t p-3">
                      <SceneForm scene={s} data={data} onChange={(fn) => setScene(s.id, fn)} />
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={() => duplicate(s)}>
                          <CopyIcon data-icon="inline-start" />
                          Duplicate
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => remove(s.id)}>
                          <Trash2Icon data-icon="inline-start" />
                          Delete scene
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </CardContent>
          <CardFooter className="flex flex-wrap gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline">
                  <PlusIcon data-icon="inline-start" />
                  Add scene
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuGroup>
                  <DropdownMenuItem onSelect={() => add({ id: newId(), type: "moment", photoId: null, title: "", subtitle: "", seconds: 5, motion: "zoom-in", showName: true })}>
                    <StarIcon />
                    Highlight moment (one photo, with a line of text)
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => add(photosScene("guests"))}>
                    <ImagesIcon />
                    Guest photos
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => add(photosScene("roster"))}>
                    <ImagesIcon />
                    Roster photos
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => add(photosScene("picked"))}>
                    <ImagesIcon />
                    Hand-picked photos
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => add(imageScene(pubmat[0] && assets.some((a) => a.id === pubmat[0]) ? pubmat[0] : null))}>
                    <ImageIcon />
                    Image (pubmat, title graphic, sponsor slide)
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => add({ id: newId(), type: "title", text: "", subtitle: "", seconds: 4, background: "#000000", imageAssetId: null })}>
                    <TypeIcon />
                    Title card
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            <div className="grow" />
            <Button disabled={pending || !dirty} onClick={save}>
              <SaveIcon data-icon="inline-start" />
              {dirty ? "Save recap" : "Saved"}
            </Button>
          </CardFooter>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Look &amp; music</CardTitle>
            <CardDescription>Font and colors for every scene, and a song to play under the recap.</CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              <Field>
                <FieldLabel>Title font</FieldLabel>
                <Select value={recap.font} onValueChange={(font) => setRecap((r) => ({ ...r, font }))}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {Object.entries(SYSTEM_FONTS).map(([k, f]) => (
                        <SelectItem key={k} value={k}>
                          {f.label}
                        </SelectItem>
                      ))}
                      {assets
                        .filter((a) => a.kind === "font")
                        .map((a) => (
                          <SelectItem key={a.id} value={a.id}>
                            {a.name}
                          </SelectItem>
                        ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <ColorRow label="Text color" value={recap.textColor} onChange={(textColor) => setRecap((r) => ({ ...r, textColor }))} />
                <ColorRow label="Background color" value={recap.background} onChange={(background) => setRecap((r) => ({ ...r, background }))} />
              </div>
              <Field>
                <FieldLabel>Background image for every scene</FieldLabel>
                <ImagePick value={recap.backgroundAssetId} onChange={(backgroundAssetId) => setRecap((r) => ({ ...r, backgroundAssetId }))} />
                <FieldDescription>
                  One image behind the whole recap for a consistent look, such as your pubmat or a texture. It shows behind title cards and collages, and around photos instead of their blurred copy.
                </FieldDescription>
              </Field>
              {recap.backgroundAssetId && (
                <SliderRow label="Darken the background" min={0} max={0.9} step={0.05} value={recap.backgroundDim} onChange={(backgroundDim) => setRecap((r) => ({ ...r, backgroundDim }))} format={(v) => `${Math.round(v * 100)}%`} hint="So photos and text stand out on it." />
              )}
              <Field>
                <FieldLabel>Music</FieldLabel>
                <div className="flex flex-wrap items-center gap-2">
                  <Select value={recap.musicAssetId ?? "none"} onValueChange={(v) => setRecap((r) => ({ ...r, musicAssetId: v === "none" ? null : v }))}>
                    <SelectTrigger className="min-w-48 flex-1">
                      <MusicIcon />
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="none">No music</SelectItem>
                        {assets
                          .filter((a) => a.kind === "audio")
                          .map((a) => (
                            <SelectItem key={a.id} value={a.id}>
                              {a.name}
                            </SelectItem>
                          ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  <AssetUpload
                    accept={AUDIO_ACCEPT}
                    label="Upload a song"
                    onUploaded={(a) => {
                      setAssets((list) => [...list, a]);
                      setRecap((r) => ({ ...r, musicAssetId: a.id }));
                    }}
                  />
                </div>
                <FieldDescription>MP3 or M4A, up to 40 MB. It loops if the recap is longer, and fades out at the end. Use music you have the rights to play.</FieldDescription>
              </Field>
              {recap.musicAssetId && (
                <SliderRow label="Music volume" min={0} max={1} step={0.05} value={recap.musicVolume} onChange={(musicVolume) => setRecap((r) => ({ ...r, musicVolume }))} format={(v) => `${Math.round(v * 100)}%`} />
              )}
            </FieldGroup>
          </CardContent>
        </Card>
      </div>
    </div>
    </ImagesContext>
  );
}

function photosScene(from: RecapPhotosScene["from"]): RecapPhotosScene {
  return {
    id: newId(),
    type: "photos",
    from,
    photoIds: [],
    order: "time",
    style: from === "guests" ? "collage" : "slideshow",
    perPhoto: from === "guests" ? 1.6 : 3,
    seconds: 12,
    limit: 0,
    captions: from !== "roster",
    title: "",
  };
}

function sceneSummary(s: RecapScene, data: RecapData, images: AssetItem[]) {
  if (s.type === "title") return s.text || "No text yet";
  if (s.type === "image") return images.find((a) => a.id === s.assetId)?.name ?? "Pick or paste an image";
  if (s.type === "moment") {
    if (!s.photoId) return "Pick a photo";
    return s.title || "No text";
  }
  const n = scenePhotos(s, data.photos).length;
  return `${n} photo${n === 1 ? "" : "s"}${s.title ? ` · “${s.title}”` : ""}`;
}

/** The scenes laid out in time, like an editing timeline. Click to jump; the line is the playhead. */
function TimelineBar({ tl, t, selected, onSeek, onSelect }: { tl: Timeline; t: number; selected: string | null; onSeek: (t: number) => void; onSelect: (id: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  if (!tl.duration) return null;
  const seek = (clientX: number) => {
    const box = ref.current!.getBoundingClientRect();
    const tt = Math.max(0, Math.min(1, (clientX - box.left) / box.width)) * tl.duration;
    onSeek(tt);
    const hit = [...tl.scenes].reverse().find((s) => tt >= s.start);
    if (hit) onSelect(hit.scene.id);
  };
  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label="Recap timeline"
      aria-valuemin={0}
      aria-valuemax={Math.round(tl.duration)}
      aria-valuenow={Math.round(t)}
      aria-valuetext={fmtTime(t)}
      className="relative h-11 cursor-pointer touch-none rounded-md bg-muted select-none"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        seek(e.clientX);
      }}
      onPointerMove={(e) => e.buttons === 1 && seek(e.clientX)}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") onSeek(Math.min(tl.duration, t + 1));
        if (e.key === "ArrowLeft") onSeek(Math.max(0, t - 1));
      }}
    >
      {tl.scenes.map((s) => (
        <div
          key={`${s.index}-${s.scene.id}`}
          className={cn("absolute top-1.5 bottom-1.5 overflow-hidden rounded-sm px-1.5 text-[11px] leading-8 font-medium text-white", TYPE_COLORS[s.scene.type], s.scene.id === selected ? "ring-2 ring-foreground" : "opacity-80")}
          style={{ left: `${(s.start / tl.duration) * 100}%`, width: `calc(${(s.dur / tl.duration) * 100}% - 2px)` }}
          title={sceneLabel(s.scene)}
        >
          <span className="truncate">{s.scene.type === "title" ? s.scene.text : s.scene.type === "image" ? "Image" : s.scene.type === "moment" ? s.scene.title || "Moment" : `${s.photos.length} photos`}</span>
        </div>
      ))}
      <div className="pointer-events-none absolute -top-1 -bottom-1 w-0.5 bg-foreground" style={{ left: `${(t / tl.duration) * 100}%` }} />
    </div>
  );
}

function NumberRow({ label, value, onChange, min, max, step = 0.5, unit = "s", hint }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; unit?: string; hint?: string }) {
  return <SliderRow label={label} value={value} onChange={onChange} min={min} max={max} step={step} format={(v) => `${v}${unit}`} hint={hint} />;
}

function SceneForm({ scene, data, onChange }: { scene: RecapScene; data: RecapData; onChange: (fn: (s: RecapScene) => RecapScene) => void }) {
  if (scene.type === "title") return <TitleForm s={scene} shared={!!data.recap.backgroundAssetId} set={(p) => onChange((s) => ({ ...(s as RecapTitleScene), ...p }))} />;
  if (scene.type === "image") return <ImageForm s={scene} shared={!!data.recap.backgroundAssetId} set={(p) => onChange((s) => ({ ...(s as RecapImageScene), ...p }))} />;
  if (scene.type === "moment") return <MomentForm s={scene} data={data} set={(p) => onChange((s) => ({ ...(s as RecapMomentScene), ...p }))} />;
  return <PhotosForm s={scene} data={data} set={(p) => onChange((s) => ({ ...(s as RecapPhotosScene), ...p }))} />;
}

function TitleForm({ s, shared, set }: { s: RecapTitleScene; shared: boolean; set: (p: Partial<RecapTitleScene>) => void }) {
  return (
    <FieldGroup>
      <Field>
        <FieldLabel htmlFor={`${s.id}-text`}>Text</FieldLabel>
        <Input id={`${s.id}-text`} value={s.text} maxLength={200} onChange={(e) => set({ text: e.target.value })} placeholder="e.g. Thank you for coming" />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${s.id}-sub`}>Smaller line under it</FieldLabel>
        <Input id={`${s.id}-sub`} value={s.subtitle} maxLength={200} onChange={(e) => set({ subtitle: e.target.value })} placeholder="Optional" />
      </Field>
      <NumberRow label="Length" value={s.seconds} min={1} max={20} onChange={(seconds) => set({ seconds })} />
      <Field>
        <FieldLabel>Image</FieldLabel>
        <ImagePick value={s.imageAssetId} onChange={(imageAssetId) => set({ imageAssetId })} />
        {s.imageAssetId && (
          <ToggleGroup type="single" variant="outline" size="sm" value={s.imageRole ?? "background"} onValueChange={(v) => v && set({ imageRole: v as "background" | "title" })}>
            <ToggleGroupItem value="title">As the title</ToggleGroupItem>
            <ToggleGroupItem value="background">Behind the text</ToggleGroupItem>
          </ToggleGroup>
        )}
        <FieldDescription>
          {s.imageAssetId && s.imageRole === "title"
            ? "The image shows in place of the text, like a logo or title graphic. The smaller line stays under it."
            : `Or paste one while this scene is open.${shared ? " Without one, the recap’s background image shows." : ""}`}
        </FieldDescription>
      </Field>
      {s.imageAssetId && s.imageRole !== "title" ? (
        <SliderRow label="Darken the image" min={0} max={0.9} step={0.05} value={s.dim ?? 0.35} onChange={(dim) => set({ dim })} format={(v) => `${Math.round(v * 100)}%`} hint="So the text reads over it. 0% shows the image as it is." />
      ) : (
        !shared && <ColorRow label="Background color" value={s.background} onChange={(background) => set({ background })} />
      )}
    </FieldGroup>
  );
}

function ImageForm({ s, shared, set }: { s: RecapImageScene; shared: boolean; set: (p: Partial<RecapImageScene>) => void }) {
  return (
    <FieldGroup>
      <Field>
        <FieldLabel>Image</FieldLabel>
        <ImagePick value={s.assetId} onChange={(assetId) => set({ assetId })} allowNone={false} />
        <FieldDescription>Your pubmat, a title graphic, a sponsor slide. Paste one (⌘V / Ctrl+V) while this scene is open to swap it.</FieldDescription>
      </Field>
      <NumberRow label="Length" value={s.seconds} min={1} max={30} onChange={(seconds) => set({ seconds })} />
      <Field>
        <FieldLabel>Fit</FieldLabel>
        <ToggleGroup type="single" variant="outline" size="sm" value={s.fit} onValueChange={(v) => v && set({ fit: v as RecapImageScene["fit"] })}>
          <ToggleGroupItem value="contain">Show all of it</ToggleGroupItem>
          <ToggleGroupItem value="cover">Fill the screen</ToggleGroupItem>
        </ToggleGroup>
        <FieldDescription>{s.fit === "contain" ? "The whole image shows, with a backdrop around it." : "It fills the screen; edges that don’t fit are cut."}</FieldDescription>
      </Field>
      {s.fit === "contain" && (
        <Field>
          <FieldLabel>Around it</FieldLabel>
          <ToggleGroup type="single" variant="outline" size="sm" value={s.backdrop} onValueChange={(v) => v && set({ backdrop: v as RecapImageScene["backdrop"] })}>
            <ToggleGroupItem value="blur">Blurred copy</ToggleGroupItem>
            <ToggleGroupItem value="background">{shared ? "Recap background" : "Background color"}</ToggleGroupItem>
          </ToggleGroup>
        </Field>
      )}
      <Field>
        <FieldLabel>Camera move</FieldLabel>
        <ToggleGroup type="single" variant="outline" size="sm" value={s.motion} onValueChange={(v) => v && set({ motion: v as RecapImageScene["motion"] })}>
          <ToggleGroupItem value="still">Still</ToggleGroupItem>
          <ToggleGroupItem value="zoom-in">Slow zoom in</ToggleGroupItem>
          <ToggleGroupItem value="zoom-out">Zoom out</ToggleGroupItem>
          <ToggleGroupItem value="pan">Pan</ToggleGroupItem>
        </ToggleGroup>
      </Field>
    </FieldGroup>
  );
}

function imageScene(assetId: string | null): RecapImageScene {
  return { id: newId(), type: "image", assetId, seconds: 5, fit: "contain", backdrop: "blur", motion: "still" };
}

type ImagesValue = { images: AssetItem[]; pubmat: string[]; upload: (file: File) => Promise<AssetItem | null> };
const ImagesContext = createContext<ImagesValue>({ images: [], pubmat: [], upload: async () => null });

/** Pick one of the event's uploaded images (the pubmat first), or upload a new one. */
function ImagePick({ value, onChange, allowNone = true }: { value: string | null; onChange: (id: string | null) => void; allowNone?: boolean }) {
  const { images, pubmat, upload } = use(ImagesContext);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const sorted = [...images].sort((a, b) => Number(pubmat.includes(b.id)) - Number(pubmat.includes(a.id)));
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={value ?? "none"} onValueChange={(v) => onChange(v === "none" ? null : v)}>
        <SelectTrigger className="min-w-48 flex-1">
          <SelectValue placeholder="Pick an image" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {(allowNone || !value) && <SelectItem value="none">{allowNone ? "None" : "Pick an image"}</SelectItem>}
            {sorted.map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={a.url} alt="" className="size-6 rounded-sm bg-muted object-contain" />
                <span className="truncate">{a.name}</span>
                {pubmat.includes(a.id) && <Badge variant="secondary">Pubmat</Badge>}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      <input
        ref={input}
        type="file"
        accept={IMAGE_ACCEPT}
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setBusy(true);
          const a = await upload(f);
          setBusy(false);
          e.target.value = "";
          if (a) onChange(a.id);
        }}
      />
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
        <UploadIcon data-icon="inline-start" />
        {busy ? "Uploading…" : "Upload"}
      </Button>
    </div>
  );
}

function MomentForm({ s, data, set }: { s: RecapMomentScene; data: RecapData; set: (p: Partial<RecapMomentScene>) => void }) {
  const [open, setOpen] = useState(false);
  const photo = data.photos.find((p) => p.id === s.photoId);
  return (
    <FieldGroup>
      <Field>
        <FieldLabel>Photo</FieldLabel>
        <div className="flex items-center gap-3">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imgUrl("thumb", photo.hash)} alt="" className="size-16 rounded-md object-cover" />
          ) : (
            <div className="flex size-16 items-center justify-center rounded-md border border-dashed text-muted-foreground">
              <ImageIcon />
            </div>
          )}
          <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
            {photo ? "Change photo" : "Pick a photo"}
          </Button>
        </div>
        <FieldDescription>Any roster or guest photo: the first dance, the speech, the group shot.</FieldDescription>
      </Field>
      <Field>
        <FieldLabel htmlFor={`${s.id}-title`}>Text</FieldLabel>
        <Input id={`${s.id}-title`} value={s.title} maxLength={200} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. The first dance" />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${s.id}-sub`}>Smaller line under it</FieldLabel>
        <Input id={`${s.id}-sub`} value={s.subtitle} maxLength={200} onChange={(e) => set({ subtitle: e.target.value })} placeholder="Optional, e.g. 9:42 pm" />
      </Field>
      <NumberRow label="Length" value={s.seconds} min={2} max={20} onChange={(seconds) => set({ seconds })} />
      <Field>
        <FieldLabel>Camera move</FieldLabel>
        <ToggleGroup type="single" variant="outline" size="sm" value={s.motion} onValueChange={(v) => v && set({ motion: v as RecapMomentScene["motion"] })}>
          <ToggleGroupItem value="zoom-in">Slow zoom in</ToggleGroupItem>
          <ToggleGroupItem value="zoom-out">Zoom out</ToggleGroupItem>
          <ToggleGroupItem value="pan">Pan</ToggleGroupItem>
          <ToggleGroupItem value="still">Still</ToggleGroupItem>
        </ToggleGroup>
      </Field>
      <SwitchRow label="Say who shared it" hint="Adds “Shared by …” for guest photos." checked={s.showName} onChange={(showName) => set({ showName })} />
      <PhotoPicker open={open} onOpenChange={setOpen} photos={data.photos} selected={s.photoId ? [s.photoId] : []} single onChange={(ids) => set({ photoId: ids[0] ?? null })} />
    </FieldGroup>
  );
}

function PhotosForm({ s, data, set }: { s: RecapPhotosScene; data: RecapData; set: (p: Partial<RecapPhotosScene>) => void }) {
  const [open, setOpen] = useState(false);
  const count = scenePhotos(s, data.photos).length;
  return (
    <FieldGroup>
      <Field>
        <FieldLabel>Photos</FieldLabel>
        <ToggleGroup type="single" variant="outline" size="sm" value={s.from} onValueChange={(v) => v && set({ from: v as RecapPhotosScene["from"] })} className="flex-wrap">
          <ToggleGroupItem value="guests">Guests’</ToggleGroupItem>
          <ToggleGroupItem value="roster">Roster</ToggleGroupItem>
          <ToggleGroupItem value="all">Everyone’s</ToggleGroupItem>
          <ToggleGroupItem value="picked">Hand-picked</ToggleGroupItem>
        </ToggleGroup>
        {s.from === "picked" ? (
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
              Choose photos ({s.photoIds.length})
            </Button>
            <FieldDescription>They play in the order you pick them.</FieldDescription>
          </div>
        ) : (
          <FieldDescription>
            {count} photo{count === 1 ? "" : "s"} approved for the wall right now. New guest photos join automatically until you play or render it.
          </FieldDescription>
        )}
      </Field>
      <Field>
        <FieldLabel>Style</FieldLabel>
        <ToggleGroup type="single" variant="outline" size="sm" value={s.style} onValueChange={(v) => v && set({ style: v as RecapPhotosScene["style"] })}>
          <ToggleGroupItem value="slideshow">Slideshow</ToggleGroupItem>
          <ToggleGroupItem value="collage">Collage</ToggleGroupItem>
          <ToggleGroupItem value="mosaic">Mosaic</ToggleGroupItem>
        </ToggleGroup>
        <FieldDescription>
          {s.style === "slideshow"
            ? "One photo at a time, full screen, gently moving."
            : s.style === "collage"
              ? "Photos drop onto the screen like prints on a table, up to 7 at a time."
              : "Every photo at once in one big grid, popping in while the view pulls back. A good ending."}
        </FieldDescription>
      </Field>
      {s.style === "mosaic" ? (
        <NumberRow label="Length" value={s.seconds} min={4} max={40} onChange={(seconds) => set({ seconds })} />
      ) : (
        <NumberRow label="Time per photo" value={s.perPhoto} min={0.5} max={10} step={0.1} onChange={(perPhoto) => set({ perPhoto: Math.round(perPhoto * 10) / 10 })} />
      )}
      {s.from !== "picked" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel>Order</FieldLabel>
            <ToggleGroup type="single" variant="outline" size="sm" value={s.order} onValueChange={(v) => v && set({ order: v as RecapPhotosScene["order"] })}>
              <ToggleGroupItem value="time">In order</ToggleGroupItem>
              <ToggleGroupItem value="random">Shuffled</ToggleGroupItem>
            </ToggleGroup>
            <FieldDescription>In order: roster by file name, guests by when the photo was taken.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor={`${s.id}-limit`}>Most photos</FieldLabel>
            <Input id={`${s.id}-limit`} type="number" min={0} max={5000} value={s.limit} onChange={(e) => set({ limit: Math.max(0, Math.min(5000, Math.round(Number(e.target.value) || 0))) })} />
            <FieldDescription>0 uses all of them.</FieldDescription>
          </Field>
        </div>
      )}
      {s.style !== "mosaic" && <SwitchRow label="Show names and captions" hint="The guest’s name and caption with each photo." checked={s.captions} onChange={(captions) => set({ captions })} />}
      <Field>
        <FieldLabel htmlFor={`${s.id}-title`}>Heading</FieldLabel>
        <Input id={`${s.id}-title`} value={s.title} maxLength={200} onChange={(e) => set({ title: e.target.value })} placeholder="Optional, e.g. From your phones" />
        <FieldDescription>{s.style === "mosaic" ? "Fades in over the mosaic once it fills up." : "Shown over the first two seconds."}</FieldDescription>
      </Field>
      {s.from === "picked" && <PhotoPicker open={open} onOpenChange={setOpen} photos={data.photos} selected={s.photoIds} onChange={(photoIds) => set({ photoIds })} />}
    </FieldGroup>
  );
}

/** Pick one photo (a moment) or several (hand-picked scene) from the event's approved photos. */
function PhotoPicker({
  open,
  onOpenChange,
  photos,
  selected,
  single,
  onChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  photos: RecapPhoto[];
  selected: string[];
  single?: boolean;
  onChange: (ids: string[]) => void;
}) {
  const [filter, setFilter] = useState<"all" | "guest" | "roster">("all");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>(selected);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setPicked(selected);
  }
  const list = photos.filter(
    (p) => (filter === "all" || p.source === filter) && (!q || `${p.name ?? ""} ${p.caption ?? ""}`.toLowerCase().includes(q.toLowerCase())),
  );
  const toggle = (id: string) => {
    if (single) {
      onChange([id]);
      onOpenChange(false);
      return;
    }
    setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85dvh] flex-col sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{single ? "Pick the photo" : "Choose photos"}</DialogTitle>
          <DialogDescription>{single ? "Click a photo to use it." : "Click photos in the order they should play. The number shows their place."}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup type="single" variant="outline" size="sm" value={filter} onValueChange={(v) => v && setFilter(v as typeof filter)}>
            <ToggleGroupItem value="all">All</ToggleGroupItem>
            <ToggleGroupItem value="guest">Guests</ToggleGroupItem>
            <ToggleGroupItem value="roster">Roster</ToggleGroupItem>
          </ToggleGroup>
          <Input className="max-w-60" placeholder="Search names and captions" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="grid min-h-0 flex-1 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-5">
          {list.map((p) => {
            const n = (single ? selected : picked).indexOf(p.id);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => toggle(p.id)}
                aria-pressed={n >= 0}
                className={cn("relative aspect-square overflow-hidden rounded-md outline-offset-2", n >= 0 && "outline-2 outline-primary")}
                title={[p.name, p.caption].filter(Boolean).join(" · ") || (p.source === "roster" ? "Roster" : "Guest")}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imgUrl("thumb", p.hash)} alt={p.caption ?? p.name ?? ""} loading="lazy" className="size-full object-cover" />
                {n >= 0 && !single && <Badge className="absolute top-1 right-1">{n + 1}</Badge>}
                {p.name && <span className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-1.5 py-0.5 text-left text-[11px] text-white">{p.name}</span>}
              </button>
            );
          })}
          {!list.length && <p className="col-span-full py-6 text-center text-sm text-muted-foreground">No photos match.</p>}
        </div>
        {!single && (
          <DialogFooter className="items-center">
            <span className="mr-auto text-sm text-muted-foreground">{picked.length} chosen</span>
            <Button variant="ghost" onClick={() => setPicked([])}>
              Clear
            </Button>
            <Button
              onClick={() => {
                onChange(picked);
                onOpenChange(false);
              }}
            >
              Use these
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
