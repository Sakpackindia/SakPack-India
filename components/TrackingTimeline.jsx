import { AlertTriangle, CheckCircle2, Clock, MapPin, Package, PackageCheck, Route, Truck } from "lucide-react";

// Updates someone may need to act on.
const ALERT_PATTERN = /delay|fail|undeliver|exception|cancel|lost|damage|\brto\b/i;

// First match wins.
const ICONS = [
  [ALERT_PATTERN, AlertTriangle],
  [/out for delivery|transit|shipped|dispatch|reached|arrived/i, Truck],
  [/delivered/i, CheckCircle2],
  [/picked up/i, PackageCheck],
  [/pick ?up/i, Clock],
];

// Courier hub codes arrive as "HAR_Ballabhgarh_FM".
const readable = (text) => String(text || "").replace(/_/g, " ").trim();

// Drops what the entry already shows elsewhere: a trailing "at <hub>" (the hub
// has its own line) and the repeat in "Picked Up by X - Picked Up".
function shorten(title, location) {
  const text = title.replace(/^(Picked Up .+?) - Picked Up$/i, "$1");
  const suffix = ` at ${location}`;
  return location && text.toLowerCase().endsWith(suffix.toLowerCase()) ? text.slice(0, -suffix.length) : text;
}

function toEntry(scan) {
  const detail = scan.ScanDetail || {};
  const location = readable(detail.ScannedLocation);
  const title = shorten(readable(detail.Scan) || "Update", location);
  const date = new Date(detail.StatusDateTime);
  const valid = Boolean(detail.StatusDateTime) && !Number.isNaN(date.getTime());

  return {
    title,
    location: location && !title.includes(location) ? location : "",
    day: valid ? date.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }) : "Other updates",
    time: valid ? date.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : detail.StatusDateTime || "",
    alert: ALERT_PATTERN.test(title),
    Icon: ICONS.find(([pattern]) => pattern.test(title))?.[1] || Package,
  };
}

// Consecutive entries of the same day, keeping the courier's order.
function groupByDay(entries) {
  const groups = [];
  for (const entry of entries) {
    const last = groups[groups.length - 1];
    if (last && last.day === entry.day) last.entries.push(entry);
    else groups.push({ day: entry.day, entries: [entry] });
  }
  return groups;
}

function TimelineEntry({ entry, latest, connected, alertLabel }) {
  const { Icon, alert } = entry;
  const circle = alert
    ? latest
      ? "border-amber-500 bg-amber-500 text-white ring-4 ring-amber-500/15"
      : "border-amber-400/60 bg-amber-50 text-amber-600"
    : latest
      ? "border-ink bg-ink text-ivory ring-4 ring-ink/10"
      : "border-gold-400/40 bg-white text-gold-600";
  const card = alert ? "border-amber-400/50 bg-amber-50" : "border-gold-400/30 bg-gold-400/10";

  return (
    <li className="relative flex gap-3 pb-3.5">
      {connected && <span className="absolute bottom-0 left-[13px] top-7 w-0.5 rounded-full bg-gold-400/20" />}
      <span className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${circle}`}>
        <Icon className="h-3.5 w-3.5" strokeWidth={2.25} />
      </span>

      <div className={`min-w-0 flex-1 ${latest ? `rounded-xl border px-3 py-2.5 ${card}` : "pt-0.5"}`}>
        {latest && (
          <p className={`mb-1 text-[10px] font-extrabold uppercase tracking-widest ${alert ? "text-amber-700" : "text-gold-700"}`}>
            {alert ? alertLabel : "Latest update"}
          </p>
        )}
        <div className="flex items-start justify-between gap-2">
          <p className={`min-w-0 break-words text-[13px] leading-snug ${latest ? "font-extrabold text-ink" : "font-semibold text-ink/80"}`}>
            {entry.title}
          </p>
          <span className="shrink-0 whitespace-nowrap text-[11px] font-semibold tabular-nums leading-[18px] text-ink/45">
            {entry.time}
          </span>
        </div>
        {entry.location && (
          <p className="mt-1 flex items-start gap-1 text-[11px] font-semibold text-ink/50">
            <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-gold-600/80" />
            <span className="min-w-0 break-words">{entry.location}</span>
          </p>
        )}
      </div>
    </li>
  );
}

// `scans` is newest first, in the shape /api/shiprocket returns. `alertLabel`
// heads the newest update when it reports a problem.
export default function TrackingTimeline({ scans, alertLabel = "Needs attention" }) {
  if (!scans?.length) return null;

  const entries = scans.map(toEntry);
  const groups = groupByDay(entries);

  return (
    <div className="overflow-hidden rounded-2xl border border-gold-400/25 bg-white">
      <div className="flex items-center gap-2 border-b border-gold-400/20 bg-gold-400/5 px-4 py-3">
        <Route className="h-4 w-4 text-gold-600" />
        <h4 className="text-xs font-extrabold uppercase tracking-wider text-ink/70">Tracking History</h4>
        <span className="ml-auto whitespace-nowrap rounded-full bg-ink px-2.5 py-0.5 text-[11px] font-bold text-ivory">
          {entries.length} update{entries.length === 1 ? "" : "s"}
        </span>
      </div>

      <div className="relative">
        {/* Long histories scroll inside the card. Focusable so the keyboard can scroll it too. */}
        <div
          tabIndex={0}
          role="region"
          aria-label="Tracking history updates"
          className="scroll-slim max-h-[22rem] overflow-y-auto overscroll-contain pb-3 pl-3 pr-2"
        >
          {groups.map((group, g) => (
            <section key={`${group.day}-${g}`}>
              <p className="sticky top-0 z-10 bg-white/95 py-2.5 text-[11px] font-extrabold uppercase tracking-widest text-ink/45">
                {group.day}
              </p>
              {/* Padding keeps the newest circle's ring from being clipped. */}
              <ol className="px-1">
                {group.entries.map((entry, i) => (
                  <TimelineEntry
                    key={i}
                    entry={entry}
                    latest={g === 0 && i === 0}
                    connected={i < group.entries.length - 1}
                    alertLabel={alertLabel}
                  />
                ))}
              </ol>
            </section>
          ))}
        </div>
        {/* Soft edge that hints there is more below. */}
        {entries.length > 4 && (
          <span className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-white to-transparent" />
        )}
      </div>
    </div>
  );
}
