"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

// Pulls the latest Shiprocket status for the customer's open orders when the
// order list opens, and reloads the list if anything changed. Silent: if
// Shiprocket is slow or down, the last saved status stays on screen.
export default function OrdersSync() {
  const router = useRouter();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      try {
        const res = await fetch("/api/shiprocket", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "sync_mine" }),
        });
        const data = await res.json();
        if (data.success && data.changed) router.refresh();
      } catch {
        // Best-effort.
      }
    })();
  }, [router]);

  return null;
}
