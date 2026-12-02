import { sseResponse } from "@/lib/bus";
import { getMe } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const me = await getMe();
  if (!me?.eventId || !me.eventActive) return new Response("Unauthorized", { status: 401 });
  return sseResponse(request, {
    eventId: me.eventId,
    filter: (e) => (e.type === "queue" || e.type === "walls" || e.type === "exports" || e.type === "approved" || e.type === "manifest" ? e : null),
  });
}
