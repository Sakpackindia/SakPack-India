"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { updateOrderAddress } from "@/actions/admin/orders";
import { useToast } from "@/context/ToastContext";

const FIELDS = [
  { key: "full_name", label: "Full Name" },
  { key: "phone", label: "Phone", inputMode: "tel" },
  { key: "address_line_1", label: "Address Line 1", wide: true },
  { key: "address_line_2", label: "Address Line 2 (optional)", wide: true },
  { key: "city", label: "City" },
  { key: "state", label: "State" },
  { key: "postal_code", label: "Pincode", inputMode: "numeric", maxLength: 6 },
];

const inputClass =
  "w-full rounded-xl border border-gold-400/25 bg-white px-4 py-3 text-base font-semibold text-ink focus:border-gold-400/60 focus:outline-none focus:ring-2 focus:ring-gold-400/20";

export default function EditAddress({ order }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [pending, startTransition] = useTransition();
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);

  const open = () => {
    setError(null);
    setForm(Object.fromEntries(FIELDS.map((f) => [f.key, order.addresses?.[f.key] || ""])));
  };

  const handleSave = (e) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await updateOrderAddress(order.id, form);
      if (!result.success) {
        setError(result.error);
        return;
      }
      setForm(null);
      showToast("Address updated.");
      router.refresh();
    });
  };

  if (!form) {
    return (
      <button
        type="button"
        onClick={open}
        className="mt-5 inline-flex items-center gap-2 rounded-xl border border-gold-400/30 bg-gold-400/10 px-4 py-2.5 text-sm font-semibold uppercase tracking-wide text-gold-700 transition-colors hover:border-gold-300/50 hover:bg-gold-400/20"
      >
        <Pencil className="h-3.5 w-3.5" /> Edit Address
      </button>
    );
  }

  return (
    <form onSubmit={handleSave} noValidate className="mt-5 space-y-4 border-t border-gold-400/20 pt-5">
      {order.shiprocket_order_id && (
        <p className="rounded-xl border border-red-400/30 bg-red-500/5 px-4 py-3 text-sm font-semibold text-red-700">
          Shiprocket still has the old address. After saving, press Cancel Booking and ship this order again.
        </p>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <label key={f.key} className={`block ${f.wide ? "sm:col-span-2" : ""}`}>
            <span className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-ink/60">{f.label}</span>
            <input
              value={form[f.key]}
              onChange={(e) => setForm((current) => ({ ...current, [f.key]: e.target.value }))}
              inputMode={f.inputMode}
              maxLength={f.maxLength}
              className={inputClass}
            />
          </label>
        ))}
      </div>
      {error && <p className="text-sm font-semibold text-red-600">{error}</p>}
      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => setForm(null)}
          disabled={pending}
          className="rounded-xl border border-gold-400/25 bg-ivory-deep/60 px-5 py-3 text-sm font-semibold uppercase tracking-wide text-ink/60 hover:text-ink disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={pending}
          className="btn-gold rounded-xl px-6 py-3 text-sm font-semibold uppercase tracking-wide disabled:opacity-60"
        >
          {pending ? "Saving…" : "Save Address"}
        </button>
      </div>
    </form>
  );
}
