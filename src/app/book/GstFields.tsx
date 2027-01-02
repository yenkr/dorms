"use client";

import { useState } from "react";
import { checkGstin, normalizeGstin } from "@/lib/gstin";

type Result =
  | { ok: true; gstin: string; stateName: string; status: string | null; online: boolean }
  | { ok: false; error: string };

/** Optional GST details. Submitted as gstin / gstName; the server re-verifies on booking. */
export function GstFields() {
  const [open, setOpen] = useState(false);
  const [gstin, setGstin] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [checking, setChecking] = useState(false);

  const local = gstin.length === 15 ? checkGstin(gstin) : null;

  async function verify() {
    setChecking(true);
    setResult(null);
    try {
      const res = await fetch("/api/gst/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gstin }),
      });
      setResult(await res.json());
    } catch {
      setResult({ ok: false, error: "Couldn't reach the verification service. You can still book; we'll check it again." });
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="rounded-xl border border-cream bg-sand/40 p-4 sm:col-span-2">
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={open}
          onChange={(e) => {
            setOpen(e.target.checked);
            setResult(null);
          }}
        />
        <span>Add GST details for a business invoice <span className="font-normal text-ash">(optional)</span></span>
      </label>

      {open && (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <label htmlFor="gstin">GSTIN</label>
            <div className="flex gap-2">
              <input
                id="gstin"
                name="gstin"
                value={gstin}
                onChange={(e) => {
                  setGstin(normalizeGstin(e.target.value).slice(0, 15));
                  setResult(null);
                }}
                placeholder="09ABCDE1234F1Z5"
                autoComplete="off"
                spellCheck={false}
                className="min-w-0 flex-1 font-mono uppercase"
                aria-describedby="gstin-status"
              />
              <button type="button" className="btn-outline shrink-0" disabled={!local?.valid || checking} onClick={verify}>
                {checking ? "Checking…" : "Verify"}
              </button>
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="gstName">Business name (as registered)</label>
            <input id="gstName" name="gstName" maxLength={150} placeholder="Optional" />
          </div>
          <p id="gstin-status" className="text-sm sm:col-span-2" aria-live="polite">
            {result ? (
              result.ok ? (
                <span className="font-medium text-green-700">
                  ✓ {result.online ? "Verified on the GST portal" : "GSTIN format and check digit are valid"} · {result.stateName}
                  {result.status ? ` · ${result.status}` : ""}
                </span>
              ) : (
                <span className="text-red-700">{result.error}</span>
              )
            ) : local && !local.valid ? (
              <span className="text-red-700">{local.error}</span>
            ) : local?.valid ? (
              <span className="text-ash">{local.stateName}. Tap Verify to check it.</span>
            ) : (
              <span className="text-ash">15 characters, e.g. 09ABCDE1234F1Z5. Leave blank if you don&apos;t need a GST invoice.</span>
            )}
          </p>
        </div>
      )}
    </div>
  );
}
