import "server-only";
import { checkGstin } from "@/lib/gstin";

/**
 * Online GSTIN verification (GST common API "tpstatus", v1.0):
 *   GET https://<domain>/commonapi/v1.0/tpstatus?gstin=<GSTIN>&action=TP
 *   headers: client-id, client-secret (no payload encryption)
 *   response: { gstin, stateCode, stateName, status: "Active", validGstin: true }
 *
 * Configure (server-side env):
 *   GST_VERIFY_URL     full endpoint, e.g. https://<domain>/commonapi/v1.0/tpstatus
 *   GST_CLIENT_ID      client-id issued for the API
 *   GST_CLIENT_SECRET  client-secret issued for the API
 *
 * Without GST_VERIFY_URL only the offline checks run (format, state code,
 * check digit).
 */

export type GstVerification =
  | {
      ok: true;
      gstin: string;
      stateCode: string;
      stateName: string;
      /** Status from the GST portal, e.g. "Active". Null when not checked online. */
      status: string | null;
      /** True when the GST portal confirmed the GSTIN. */
      online: boolean;
    }
  | { ok: false; error: string };

/** Error codes from the API spec. `guest` codes are the guest's GSTIN; the rest are our setup or their outage. */
export const GST_ERROR_CODES: Record<string, { description: string; guest?: string }> = {
  SWEB9035: { description: "Invalid GSTIN / UID", guest: "The GST portal says this GSTIN is not valid." },
  FO8000_CODE: { description: "No records found", guest: "This GSTIN was not found on the GST portal." },
  AUTH101: { description: "Header Value Missing" },
  AUTH102: { description: "Invalid Header Details" },
  AUTH103: { description: "Authentication Failed" },
  AUT4031: { description: "Client ID is Null" },
  AUT4032: { description: "Client-Secret is Null" },
  AUT4033: { description: "Invalid Client ID" },
  AUT4034: { description: "Invalid Client-Secret" },
  GEN5001: { description: "Missing Mandatory Params" },
  GEN5007: { description: "Malformed Request" },
  FO8001_CODE: { description: "Malformed Request" },
  FO8020_CODE: { description: "The ACTION passed in the request is invalid" },
  TEC1004_CODE: { description: "An unknown internal error occurred" },
};

const env = (k: string) => process.env[k]?.trim().replace(/^["']|["']$/g, "") || undefined;

export function gstOnlineEnabled() {
  return Boolean(env("GST_VERIFY_URL"));
}

type Payload = { gstin?: string; stateCode?: string; stateName?: string; status?: string; validGstin?: boolean | string };

/** Find the object carrying validGstin (tolerates a wrapper such as { data: {...} }). */
function findPayload(body: unknown, depth = 0): Payload | null {
  if (!body || typeof body !== "object" || depth > 3) return null;
  if ("validGstin" in body) return body as Payload;
  for (const v of Object.values(body)) {
    const found = findPayload(v, depth + 1);
    if (found) return found;
  }
  return null;
}

/** Find a known error code anywhere in the body (error_cd, errorCode, code, …). */
function findErrorCode(body: unknown, depth = 0): string | null {
  if (typeof body === "string") {
    const code = body.trim().toUpperCase().replace(/^([A-Z]+)_?(\d+)(_CODE)?$/, (_, a, n, c) => `${a}${n}${c ?? ""}`);
    if (GST_ERROR_CODES[code]) return code;
    // "FO8000" without the _CODE suffix
    if (GST_ERROR_CODES[`${code}_CODE`]) return `${code}_CODE`;
    return null;
  }
  if (!body || typeof body !== "object" || depth > 3) return null;
  for (const v of Object.values(body)) {
    const found = findErrorCode(v, depth + 1);
    if (found) return found;
  }
  return null;
}

type Lookup = { payload: Payload } | { code: string } | { failure: string };

async function lookup(gstin: string): Promise<Lookup> {
  const u = new URL(env("GST_VERIFY_URL")!);
  u.searchParams.set("gstin", gstin);
  u.searchParams.set("action", "TP");
  const headers: Record<string, string> = { Accept: "application/json", "Content-Type": "application/json" };
  const id = env("GST_CLIENT_ID");
  const secret = env("GST_CLIENT_SECRET");
  if (id) headers["client-id"] = id;
  if (secret) headers["client-secret"] = secret;

  const res = await fetch(u, { method: "GET", headers, signal: AbortSignal.timeout(8000), cache: "no-store" });
  const body: unknown = await res.json().catch(() => null);
  const code = findErrorCode(body);
  if (code) return { code };
  const payload = res.ok ? findPayload(body) : null;
  if (payload) return { payload };
  return { failure: res.ok ? "response had no validGstin field" : `HTTP ${res.status}` };
}

/**
 * Check a GSTIN. Offline checks always run; if the API is configured the
 * GSTIN is also looked up online. Problems on our side or theirs (auth,
 * outage, timeouts) never block the guest: the offline result is returned
 * with online = false and the reason is logged.
 */
export async function verifyGstin(raw: string): Promise<GstVerification> {
  const local = checkGstin(raw);
  if (!local.valid) return { ok: false, error: local.error };
  const base = { ok: true as const, gstin: local.gstin, stateCode: local.stateCode, stateName: local.stateName, status: null, online: false };
  if (!gstOnlineEnabled()) return base;

  let r: Lookup;
  try {
    r = await lookup(local.gstin);
  } catch (e) {
    console.error("GST verification unavailable:", e instanceof Error ? e.message : e);
    return base;
  }

  if ("code" in r) {
    const known = GST_ERROR_CODES[r.code];
    if (known.guest) return { ok: false, error: known.guest };
    console.error(`GST verification error ${r.code}: ${known.description}`);
    return base;
  }
  if ("failure" in r) {
    console.error("GST verification unavailable:", r.failure);
    return base;
  }

  const p = r.payload;
  const valid = p.validGstin === true || String(p.validGstin).toLowerCase() === "true";
  if (!valid) return { ok: false, error: "The GST portal says this GSTIN is not valid." };
  const status = p.status?.trim() || null;
  if (status && !/^active/i.test(status)) return { ok: false, error: `This GSTIN is ${status.toLowerCase()} on the GST portal.` };
  return {
    ok: true,
    gstin: local.gstin,
    stateCode: p.stateCode?.trim() || local.stateCode,
    stateName: p.stateName?.trim() || local.stateName,
    status,
    online: true,
  };
}
