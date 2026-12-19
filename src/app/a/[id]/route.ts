import { eq } from "drizzle-orm";
import { db } from "@/db";
import { assets } from "@/db/schema";
import { cachedBlob, IMMUTABLE } from "@/lib/blob-cache";

export async function GET(request: Request, ctx: RouteContext<"/a/[id]">) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const row = await db.query.assets.findFirst({ where: eq(assets.id, id) });
  if (!row) return new Response("Not found", { status: 404 });
  const buf = await cachedBlob(row.key);
  if (!buf) return new Response("Not found", { status: 404 });
  const headers = { "Content-Type": row.mime, "Cache-Control": IMMUTABLE, "Access-Control-Allow-Origin": "*", "Accept-Ranges": "bytes" };
  // music is seeked by the browser (recap preview, walls joining late), which needs byte ranges
  const m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (m && (m[1] || m[2])) {
    const size = buf.length;
    let start = m[1] ? Number(m[1]) : size - Number(m[2]);
    let end = m[1] && m[2] ? Number(m[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(size - 1, end);
    if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    return new Response(new Uint8Array(buf.subarray(start, end + 1)), { status: 206, headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) } });
  }
  return new Response(new Uint8Array(buf), { headers });
}
