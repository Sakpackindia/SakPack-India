"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Truck, ExternalLink, RadioTower, Package, PackageCheck, CheckCircle2, Copy, Check } from "lucide-react";
import Reveal from "@/components/Reveal";
import TrackingTimeline from "@/components/TrackingTimeline";

const POLL_INTERVAL_MS = 15000;

const STEPS = [
  { label: "Booked", Icon: Package },
  { label: "Picked Up", Icon: PackageCheck },
  { label: "On The Way", Icon: Truck },
  { label: "Delivered", Icon: CheckCircle2 },
];

// Index of the furthest step reached, or null when a straight progress bar would
// mislead (returned or cancelled shipments).
function currentStep(status, scans, orderStatus) {
  const now = (status || "").toLowerCase();
  if (/\brto\b|cancel|return/.test(now) || orderStatus === "cancelled") return null;
  if (now === "delivered" || orderStatus === "delivered") return 3;

  const seen = [now, ...scans.map((s) => String(s.ScanDetail?.Scan || "").toLowerCase())];
  if (seen.some((text) => /out for delivery|in transit|shipped/.test(text))) return 2;
  if (seen.some((text) => text.includes("picked up"))) return 1;
  return 0;
}

function Progress({ step }) {
  return (
    <ol className="mb-5 grid grid-cols-4">
      {STEPS.map(({ label, Icon }, i) => {
        const done = i <= step;
        return (
          <li key={label} aria-current={i === step ? "step" : undefined} className="relative flex flex-col items-center text-center">
            {i > 0 && (
              <span className={`absolute right-1/2 top-4 h-1 w-full sm:top-[18px] ${done ? "bg-gold-400" : "bg-ink/10"}`} />
            )}
            <span
              className={`relative flex h-9 w-9 items-center justify-center rounded-full border-2 sm:h-10 sm:w-10 ${
                i === step
                  ? "border-ink bg-ink text-gold-300 ring-4 ring-gold-400/25"
                  : done
                    ? "border-gold-400 bg-gold-400 text-white"
                    : "border-ink/10 bg-white text-ink/30"
              }`}
            >
              <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
            </span>
            <span className={`mt-2 text-[11px] font-bold leading-tight sm:text-sm ${done ? "text-ink" : "text-ink/40"}`}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function CopyButton({ value }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: the number can still be selected by hand.
    }
  };

  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-gold-400/40 bg-white px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-gold-700 hover:bg-gold-400/10"
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

// Display only; ShipmentTracking below supplies the live data.
export function ShipmentView({ status, courierName, trackingNumber, trackingUrl, scans, orderStatus, loading, live }) {
  // Stored as "Shiprocket (Delhivery)"; the courier's own name is what matters.
  const courier = (courierName || "").match(/^Shiprocket \((.+)\)$/)?.[1] || courierName || "Shiprocket";
  const step = currentStep(status, scans, orderStatus);

  return (
    <>
      <div className="mb-5 flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ink text-gold-300">
          <Truck className="h-5 w-5" />
        </div>
        <h2 className="font-display text-xl font-bold text-ink sm:text-2xl">Shipment Tracking</h2>
        {live && (
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-emerald-700">
            <RadioTower className="h-3.5 w-3.5 animate-pulse" /> Live
          </span>
        )}
      </div>

      {step !== null && <Progress step={step} />}

      <div className="mb-4 overflow-hidden rounded-2xl border border-gold-400/25">
        <div className="bg-ink px-4 py-3.5 text-ivory sm:px-5">
          <p className="text-xs font-bold uppercase tracking-wider text-ivory/60">Current Status</p>
          <p className="mt-0.5 text-lg font-black capitalize leading-snug sm:text-xl">
            {status ? status.toLowerCase() : loading ? "Checking…" : "Preparing your shipment"}
          </p>
          <p className="mt-1 text-sm font-semibold text-ivory/70">Courier: {courier}</p>
        </div>
        <div className="flex items-center justify-between gap-3 bg-gold-400/10 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-ink/50">Tracking Number</p>
            <p className={`font-bold ${trackingNumber ? "select-all break-all font-mono text-base text-ink sm:text-lg" : "text-sm text-ink/40"}`}>
              {trackingNumber || "Will appear once a courier is assigned"}
            </p>
          </div>
          {trackingNumber && <CopyButton value={trackingNumber} />}
        </div>
      </div>

      {trackingUrl && (
        <a
          href={trackingUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-gold mb-4 w-full rounded-xl px-5 py-3.5 text-sm font-bold uppercase tracking-wide"
        >
          <ExternalLink className="h-4 w-4" /> Track on Shiprocket
        </a>
      )}

      {loading ? (
        <div className="space-y-2" role="status" aria-label="Fetching latest updates">
          <div className="h-12 animate-pulse rounded-xl bg-ink/5" />
          <div className="h-12 animate-pulse rounded-xl bg-ink/5" />
        </div>
      ) : (
        <TrackingTimeline scans={scans} alertLabel="Delivery update" />
      )}
    </>
  );
}

export default function ShipmentTracking({ orderId, orderStatus, trackingNumber, trackingUrl, courierName, cachedStatus }) {
  const router = useRouter();
  const [tracking, setTracking] = useState(null);
  const [loading, setLoading] = useState(true);
  // Kept fresh by polling the DB, which the Shiprocket webhook writes to as
  // status updates arrive — this is what makes the page feel "live" without
  // re-calling Shiprocket's own tracking API on every tick.
  const [live, setLive] = useState(null);

  // Once polled, the polled row wins even where it is empty (e.g. a cancelled
  // booking no longer has a tracking number).
  const activeCourier = live ? live.courier_name : courierName;
  const activeTrackingNumber = live ? live.tracking_number : trackingNumber;
  const activeTrackingUrl = live ? live.tracking_url : trackingUrl;
  const polledOrderStatus = live?.order_status;
  const activeOrderStatus = polledOrderStatus || orderStatus;
  const isShiprocket = (activeCourier || "").toLowerCase().includes("shiprocket") || !activeCourier;
  const endpoint = "/api/shiprocket";
  const fallbackUrl = activeTrackingNumber ? `https://shiprocket.co/tracking/${activeTrackingNumber}` : null;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "track_shipment", payload: { orderId } }),
        });
        const data = await res.json();
        if (!cancelled && data.success) {
          setTracking(data.tracking);
          // The sync saved something new: reload the status shown on the rest of the page.
          if (data.changed) router.refresh();
        }
      } catch {
        // Best-effort — the cached status below still shows.
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  // Live polling — only meaningful for Shiprocket, since it's the only
  // courier with a webhook keeping the DB updated automatically. Stops once
  // the order reaches a final state so it doesn't poll forever.
  const isFinal = activeOrderStatus === "delivered" || activeOrderStatus === "cancelled";
  useEffect(() => {
    if (!isShiprocket || isFinal) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch("/api/shiprocket", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "get_status", payload: { orderId } }),
        });
        const data = await res.json();
        if (!cancelled && data.success) setLive(data.order);
      } catch {
        // Silent — next tick tries again.
      }
    };
    const id = setInterval(poll, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [orderId, isShiprocket, isFinal]);

  // The webhook can move the order on while the page is open.
  useEffect(() => {
    if (polledOrderStatus && polledOrderStatus !== orderStatus) router.refresh();
  }, [polledOrderStatus, orderStatus, router]);

  const scans = tracking?.ShipmentData?.[0]?.Shipment?.Scans || [];
  const apiLiveStatus = tracking?.ShipmentData?.[0]?.Shipment?.Status?.Status;
  const displayStatus = live?.shipment_status || apiLiveStatus || cachedStatus;

  return (
    <Reveal delay={40} className="card-panel p-5 sm:p-8">
      <ShipmentView
        status={displayStatus}
        courierName={activeCourier}
        trackingNumber={activeTrackingNumber}
        trackingUrl={activeTrackingUrl || fallbackUrl}
        scans={scans}
        orderStatus={activeOrderStatus}
        loading={loading}
        live={isShiprocket && !isFinal}
      />
    </Reveal>
  );
}
