"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";

// Syncs booked orders with Shiprocket when the orders list opens; the button
// runs it again. Uses the API route rather than a server action so a slow
// Shiprocket doesn't queue up the page's other actions (e.g. delete).
export default function ShiprocketSync() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const started = useRef(false);

  const sync = useCallback(async () => {
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch("/api/shiprocket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync_all" }),
      });
      const data = await res.json();
      if (!data.success) {
        setResult({ ok: false, text: data.error || "Shiprocket sync failed." });
        return;
      }
      const parts = [`Synced ${data.synced}`, `updated ${data.changed}`];
      if (data.failed) parts.push(`failed ${data.failed}`);
      if (data.remaining) parts.push(`${data.remaining} left, sync again`);
      setResult({ ok: !data.failed, text: parts.join(" · ") });
      if (data.changed) router.refresh();
    } catch {
      setResult({ ok: false, text: "Shiprocket sync failed." });
    } finally {
      setBusy(false);
    }
  }, [router]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    sync();
  }, [sync]);

  return (
    <div className="flex flex-col items-start gap-1.5 sm:items-end">
      <button
        type="button"
        onClick={sync}
        disabled={busy}
        className="inline-flex items-center gap-2 rounded-xl border border-gold-400/30 bg-gold-400/10 px-4 py-2.5 text-sm font-semibold text-gold-700 transition-all duration-300 hover:border-gold-300/50 hover:bg-gold-400/20 disabled:opacity-60"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
        {busy ? "Syncing…" : "Sync Shiprocket"}
      </button>
      {result && (
        <p className={`text-xs font-semibold ${result.ok ? "text-emerald-700" : "text-red-600"}`}>{result.text}</p>
      )}
    </div>
  );
}
