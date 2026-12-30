import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { exportCalendar } from "@/lib/channels/sync";

/**
 * Availability feed for one channel listing. Paste this URL into the
 * platform's "Import calendar" / "Sync calendar" setting.
 * URL: /api/ical/<exportToken>.ics
 */
export async function GET(_req: Request, ctx: RouteContext<"/api/ical/[token]">) {
  const { token } = await ctx.params;
  const [listing] = await db
    .select()
    .from(schema.channelListings)
    .where(eq(schema.channelListings.exportToken, token.replace(/\.ics$/, "")));
  if (!listing || !listing.enabled) return new Response("Not found", { status: 404 });
  const body = await exportCalendar(listing);
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${listing.id}.ics"`,
      "Cache-Control": "no-store",
    },
  });
}
