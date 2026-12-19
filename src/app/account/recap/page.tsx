import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/page-header";
import { RecapEditor } from "@/components/admin/recap/recap-editor";
import { assetList } from "@/lib/admin-data";
import { serializeExport } from "@/lib/export-view";
import { latestExports } from "@/lib/exports";
import { pubmatAssetIds, recapData } from "@/lib/recap";
import { requirePage } from "@/lib/session";
import { getSetting } from "@/lib/settings";

export const metadata: Metadata = { title: "Recap video" };

export default async function RecapPage() {
  const me = await requirePage("admin");
  const [data, assets, exports, live, pubmat] = await Promise.all([
    recapData(me.eventId),
    assetList(me.eventId),
    latestExports(me.eventId),
    getSetting(me.eventId, "live"),
    pubmatAssetIds(me.eventId),
  ]);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Recap video"
        description="A same-day edit of the event: highlight moments, the roster and your guests’ photos, put together as scenes. Play it on the walls at the end of the night or download it."
      />
      <RecapEditor initial={data} assets={assets} recapExport={exports.recap ? serializeExport(exports.recap) : null} live={live.recap} pubmat={pubmat} />
    </div>
  );
}
