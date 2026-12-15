"use client";

import { useState, useTransition } from "react";
import { updateSiteSetting } from "@/actions/settings";
import { calculateAdvanceAmount, parsePartialPercent, parsePrepaidPercent, calculatePrepaidDiscount, MAX_PREPAID_PERCENT } from "@/lib/constants";
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  Building2,
  Check,
  CreditCard,
  ExternalLink,
  Phone,
  Share2,
  Wallet,
} from "lucide-react";

const inputClass =
  "w-full rounded-xl border border-gold-400/30 bg-white px-4 py-3 text-base font-semibold text-ink placeholder:text-ink/30 transition-colors hover:border-gold-400/50 focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-400/20";
const labelClass = "mb-1.5 block text-xs font-bold uppercase tracking-wider text-ink/60";

// Shown in this order.
const CATEGORIES = [
  { id: "payment", label: "Payments", icon: Wallet, hint: "Choose how customers can pay at checkout." },
  { id: "brand", label: "Brand", icon: Building2, hint: "Your store's name and tagline." },
  { id: "contact", label: "Contact", icon: Phone, hint: "How customers reach you." },
  { id: "social", label: "Social Media", icon: Share2, hint: "Links to your social profiles." },
];

const FIELDS = {
  brand_name: { label: "Brand name" },
  tagline: { label: "Tagline" },
  email: { label: "Business email", type: "email" },
  whatsapp_number: { label: "WhatsApp number", help: "With country code, digits only. Used for the chat link.", inputMode: "numeric" },
  whatsapp_display: { label: "WhatsApp number as shown", help: "How the number appears on the website." },
  address: { label: "Store address", multiline: true },
  instagram_url: { label: "Instagram", type: "url" },
  facebook_url: { label: "Facebook", type: "url" },
  youtube_url: { label: "YouTube", type: "url" },
};

const PAYMENT_METHODS = [
  { key: "cod_enabled", title: "Cash on Delivery", text: "Customer pays in cash when the parcel arrives.", icon: Banknote },
  { key: "online_payment_enabled", title: "Online Payment (PayU)", text: "UPI, cards and netbanking. Paid in full at checkout.", icon: CreditCard },
];

const ADVANCE_KEY = "partial_payment_enabled";
const PERCENT_KEY = "partial_payment_percent";
const PERCENT_CHOICES = [10, 20, 30, 50];
const PREPAID_KEY = "prepaid_discount_percent";
const PREPAID_CHOICES = [0, 5, 10, 15];
const EXAMPLE_TOTAL = 1000;

function Switch({ on, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(on ? "false" : "true")}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500 focus-visible:ring-offset-2 ${
        on ? "bg-emerald-500" : "bg-ink/20"
      }`}
    >
      <span className={`absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${on ? "translate-x-5" : "translate-x-0"}`} />
    </button>
  );
}

function Warning({ children }) {
  return (
    <p className="flex items-start gap-2 rounded-xl border border-amber-400/50 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {children}
    </p>
  );
}

function PrepaidPercent({ value, onChange }) {
  const percent = parsePrepaidPercent(value);
  const discount = percent ? calculatePrepaidDiscount(EXAMPLE_TOTAL, percent) : 0;

  return (
    <div className="mt-4 border-t border-emerald-400/30 pt-4">
      <h4 className="text-sm font-bold text-ink">Discount for paying online</h4>
      <p className="mt-0.5 text-sm font-semibold text-ink/55">
        Customers who pay the full amount online get this much off the price of their items. Not given on Cash on Delivery or the COD advance.
      </p>
      <label className={`${labelClass} mt-4`} htmlFor={PREPAID_KEY}>
        Online payment discount (0 to {MAX_PREPAID_PERCENT}%)
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-32">
          <input
            id={PREPAID_KEY}
            type="number"
            min={0}
            max={MAX_PREPAID_PERCENT}
            step={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-invalid={percent === null}
            className={`${inputClass} pr-9 text-lg font-black ${percent === null ? "!border-red-400" : ""}`}
          />
          <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 font-black text-ink/40">%</span>
        </div>
        <div className="flex gap-2">
          {PREPAID_CHOICES.map((choice) => (
            <button
              key={choice}
              type="button"
              onClick={() => onChange(String(choice))}
              aria-pressed={percent === choice}
              className={`rounded-full border px-3.5 py-1.5 text-sm font-bold transition-colors ${
                percent === choice ? "border-ink bg-ink text-ivory" : "border-gold-400/30 bg-white text-ink/70 hover:border-gold-500"
              }`}
            >
              {choice === 0 ? "Off" : `${choice}%`}
            </button>
          ))}
        </div>
      </div>
      {percent === null ? (
        <p className="mt-2 text-sm font-semibold text-red-600">Enter a whole number from 0 to {MAX_PREPAID_PERCENT}.</p>
      ) : (
        <p className="mt-3 rounded-xl bg-gold-400/10 px-4 py-3 text-sm font-bold text-ink">
          {percent === 0
            ? "No online payment discount."
            : `On ₹${EXAMPLE_TOTAL.toLocaleString("en-IN")} of items, the customer saves ₹${discount.toLocaleString("en-IN")} and pays ₹${(EXAMPLE_TOTAL - discount).toLocaleString("en-IN")}.`}
        </p>
      )}
    </div>
  );
}

function PartialPercent({ value, onChange }) {
  const percent = parsePartialPercent(value);
  const advance = percent ? calculateAdvanceAmount(EXAMPLE_TOTAL, percent) : 0;

  return (
    <div className="mt-4 border-t border-gold-400/20 pt-4">
      <label className={labelClass} htmlFor={PERCENT_KEY}>
        Advance paid online (1 to 99%)
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-32">
          <input
            id={PERCENT_KEY}
            type="number"
            min={1}
            max={99}
            step={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-invalid={!percent}
            className={`${inputClass} pr-9 text-lg font-black ${percent ? "" : "!border-red-400"}`}
          />
          <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 font-black text-ink/40">%</span>
        </div>
        <div className="flex gap-2">
          {PERCENT_CHOICES.map((choice) => (
            <button
              key={choice}
              type="button"
              onClick={() => onChange(String(choice))}
              aria-pressed={percent === choice}
              className={`rounded-full border px-3.5 py-1.5 text-sm font-bold transition-colors ${
                percent === choice ? "border-ink bg-ink text-ivory" : "border-gold-400/30 bg-white text-ink/70 hover:border-gold-500"
              }`}
            >
              {choice}%
            </button>
          ))}
        </div>
      </div>

      {percent ? (
        <div className="mt-4 rounded-xl bg-gold-400/10 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-ink/50">
            Example on a ₹{EXAMPLE_TOTAL.toLocaleString("en-IN")} order
          </p>
          <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-gold-400/40">
            <span className="bg-ink transition-all" style={{ width: `${percent}%` }} />
          </div>
          <div className="mt-2 flex justify-between gap-3 text-sm font-bold">
            <span className="text-ink">₹{advance.toLocaleString("en-IN")} online now</span>
            <span className="text-gold-700">₹{(EXAMPLE_TOTAL - advance).toLocaleString("en-IN")} on delivery</span>
          </div>
        </div>
      ) : (
        <p className="mt-2 text-sm font-semibold text-red-600">Enter a whole number from 1 to 99.</p>
      )}
    </div>
  );
}

function PaymentSection({ settings, onChange }) {
  const isOn = (key) => Boolean(settings[key]) && settings[key].value !== "false";
  const noneOn = !isOn("cod_enabled") && !isOn("online_payment_enabled");

  return (
    <div className="space-y-4">
      {noneOn && <Warning>All payment methods are off. Customers will not be able to place orders.</Warning>}

      {PAYMENT_METHODS.filter((m) => settings[m.key]).map(({ key, title, text, icon: Icon }) => {
        const on = isOn(key);
        return (
          <div
            key={key}
            className={`rounded-2xl border p-4 transition-colors sm:p-5 ${on ? "border-emerald-400/50 bg-emerald-50/50" : "border-ink/10 bg-white"}`}
          >
            <div className="flex items-start gap-3.5">
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${on ? "bg-ink text-gold-300" : "bg-ink/5 text-ink/40"}`}>
                <Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-ink">{title}</h3>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold uppercase tracking-wider ${
                      on ? "bg-emerald-500/15 text-emerald-700" : "bg-ink/5 text-ink/50"
                    }`}
                  >
                    {on ? "On" : "Off"}
                  </span>
                </div>
                <p className="mt-0.5 text-sm font-semibold text-ink/55">{text}</p>
              </div>
              <Switch on={on} label={title} onChange={(value) => onChange(key, value)} />
            </div>

            {key === "online_payment_enabled" && on && settings[PREPAID_KEY] && (
              <PrepaidPercent value={settings[PREPAID_KEY].value} onChange={(value) => onChange(PREPAID_KEY, value)} />
            )}

            {key === "cod_enabled" && on && settings[ADVANCE_KEY] && (
              <div className="mt-4 border-t border-emerald-400/30 pt-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-ink">Take an advance on COD orders</h4>
                    <p className="mt-0.5 text-sm font-semibold text-ink/55">
                      {isOn(ADVANCE_KEY)
                        ? "Customers pay a part online to confirm, and the rest in cash on delivery."
                        : "Off: customers pay the full amount on delivery."}
                    </p>
                  </div>
                  <Switch on={isOn(ADVANCE_KEY)} label="Take an advance on COD orders" onChange={(value) => onChange(ADVANCE_KEY, value)} />
                </div>
                {isOn(ADVANCE_KEY) && (
                  <>
                    {!isOn("online_payment_enabled") && (
                      <div className="mt-4">
                        <Warning>Online Payment is off, so COD orders will be accepted without any advance.</Warning>
                      </div>
                    )}
                    {settings[PERCENT_KEY] && (
                      <PartialPercent value={settings[PERCENT_KEY].value} onChange={(value) => onChange(PERCENT_KEY, value)} />
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function TextSection({ items, onChange }) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
      {items.map((item) => {
        const field = FIELDS[item.key] || { label: item.description || item.key, multiline: true };
        const value = item.value || "";
        const isLink = field.type === "url" && /^https?:\/\//i.test(value);
        const wide = field.multiline || field.type === "url";

        return (
          <div key={item.key} className={wide ? "sm:col-span-2" : ""}>
            <label className={labelClass} htmlFor={item.key}>{field.label}</label>
            <div className="flex gap-2">
              {field.multiline ? (
                <textarea id={item.key} rows={3} value={value} onChange={(e) => onChange(item.key, e.target.value)} className={`${inputClass} resize-y`} />
              ) : (
                <input
                  id={item.key}
                  type={field.type || "text"}
                  inputMode={field.inputMode}
                  value={value}
                  onChange={(e) => onChange(item.key, e.target.value)}
                  className={inputClass}
                />
              )}
              {isLink && (
                <a
                  href={value}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${field.label} link`}
                  className="flex w-12 shrink-0 items-center justify-center rounded-xl border border-gold-400/30 bg-gold-400/10 text-gold-700 hover:bg-gold-400/20"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              )}
            </div>
            {field.help && <p className="mt-1.5 text-sm font-semibold text-ink/45">{field.help}</p>}
          </div>
        );
      })}
    </div>
  );
}

export default function SettingsForm({ initialSettings }) {
  const [settings, setSettings] = useState(initialSettings || {});
  // The values as last saved, to tell which fields have unsaved changes.
  const [saved, setSaved] = useState(initialSettings || {});
  const [activeId, setActiveId] = useState(CATEGORIES[0].id);
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState(null);

  const handleChange = (key, value) => {
    setResult(null);
    setSettings((prev) => ({ ...prev, [key]: { ...prev[key], value } }));
  };

  // Only these categories are edited here; Home and About have their own pages.
  const itemsIn = (category) =>
    Object.entries(settings)
      .filter(([, data]) => data.category === category)
      .map(([key, data]) => ({ key, ...data }));
  const changedIn = (category) => itemsIn(category).filter((item) => item.value !== saved[item.key]?.value);

  const active = CATEGORIES.find((c) => c.id === activeId);
  const items = itemsIn(activeId);
  const changed = changedIn(activeId);
  const invalid = changed.some(
    (item) =>
      (item.key === PERCENT_KEY && parsePartialPercent(item.value) === null) ||
      (item.key === PREPAID_KEY && parsePrepaidPercent(item.value) === null)
  );

  const handleSave = () => {
    setResult(null);
    startTransition(async () => {
      try {
        const results = await Promise.all(changed.map((item) => updateSiteSetting(item.key, item.value)));
        setSaved((prev) => {
          const next = { ...prev };
          changed.forEach((item, i) => {
            if (results[i].success) next[item.key] = { ...next[item.key], value: item.value };
          });
          return next;
        });
        const failed = results.find((r) => !r.success);
        setResult(failed ? { category: activeId, ok: false, text: failed.error } : { category: activeId, ok: true, text: "Saved successfully" });
      } catch {
        setResult({ category: activeId, ok: false, text: "Could not save. Please try again." });
      }
    });
  };

  const handleDiscard = () => {
    setResult(null);
    setSettings((prev) => {
      const next = { ...prev };
      changed.forEach((item) => {
        next[item.key] = saved[item.key];
      });
      return next;
    });
  };

  return (
    <div className="max-w-3xl">
      <div className="mb-5 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Settings sections">
        {CATEGORIES.map(({ id, label, icon: Icon }) => {
          const selected = id === activeId;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveId(id)}
              className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border px-4 py-2.5 text-sm font-bold transition-colors ${
                selected ? "border-ink bg-ink text-ivory shadow-md" : "border-gold-400/25 bg-white text-ink/60 hover:border-gold-400/60 hover:text-ink"
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
              {changedIn(id).length > 0 && <span className="h-2 w-2 rounded-full bg-amber-500" title="Unsaved changes" />}
            </button>
          );
        })}
      </div>

      <section className="overflow-hidden rounded-3xl border border-gold-400/25 bg-white/90 shadow-xs">
        <header className="flex items-center gap-3 border-b border-gold-400/20 bg-gold-400/5 px-5 py-4 sm:px-6">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold-400/15 text-gold-700">
            <active.icon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-ink">{active.label}</h2>
            <p className="text-sm font-semibold text-ink/50">{active.hint}</p>
          </div>
        </header>

        <div className="p-5 sm:p-6">
          {activeId === "payment" ? (
            <PaymentSection settings={settings} onChange={handleChange} />
          ) : (
            <TextSection items={items} onChange={handleChange} />
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-gold-400/20 bg-gold-400/5 px-5 py-4 sm:px-6">
          <p role="status" className="flex min-w-0 items-center gap-2 text-sm font-bold">
            {result?.category === activeId ? (
              <span className={`flex items-center gap-2 ${result.ok ? "text-emerald-700" : "text-red-600"}`}>
                {result.ok ? <Check className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
                {result.text}
              </span>
            ) : changed.length > 0 ? (
              <span className="text-amber-700">You have unsaved changes</span>
            ) : (
              <span className="text-ink/40">No changes</span>
            )}
          </p>
          <div className="ml-auto flex gap-2">
            {changed.length > 0 && (
              <button
                type="button"
                onClick={handleDiscard}
                disabled={pending}
                className="rounded-xl border border-gold-400/30 bg-white px-4 py-2.5 text-sm font-bold text-ink/60 hover:text-ink disabled:opacity-50"
              >
                Discard
              </button>
            )}
            <button
              type="button"
              onClick={handleSave}
              disabled={pending || invalid || changed.length === 0}
              className="btn-gold rounded-xl px-6 py-2.5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-40"
            >
              {pending ? "Saving…" : "Save Changes"}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
