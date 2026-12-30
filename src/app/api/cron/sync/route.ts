import { pullAllChannels, pushAllChannels } from "@/lib/channels/sync";

/**
 * Scheduled sync: imports reservations from every iCal feed, then pushes
 * live counts to API channels. Call every 10–15 minutes from a scheduler
 * (Vercel Cron, cron-job.org, GitHub Actions…) with
 *   Authorization: Bearer $CRON_SECRET
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("unauthorised", { status: 401 });
  }
  await pullAllChannels();
  await pushAllChannels();
  return Response.json({ ok: true, at: new Date().toISOString() });
}
