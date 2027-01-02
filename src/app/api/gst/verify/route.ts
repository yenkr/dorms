import { getCurrentUser } from "@/lib/auth";
import { verifyGstin } from "@/lib/gstVerify";

/**
 * Signed-in users only (the online lookup is a paid provider API).
 * Body: { gstin }. Returns the verification result; never throws for bad input.
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ ok: false, error: "Please sign in first." }, { status: 401 });
  const body = await req.json().catch(() => null);
  const gstin = typeof body?.gstin === "string" ? body.gstin.slice(0, 30) : "";
  if (!gstin.trim()) return Response.json({ ok: false, error: "Please enter a GSTIN." }, { status: 400 });
  return Response.json(await verifyGstin(gstin));
}
