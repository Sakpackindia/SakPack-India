"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Search, X, Eye, ChevronLeft, ChevronRight } from "lucide-react";
import DeleteOrderButton from "./DeleteOrderButton";
import { DEFAULT_FILTERS, filterOrders } from "./orderFilters";
import { codAmountDue } from "@/lib/constants";

const PAGE_SIZE = 20;
// sessionStorage rather than the URL: a search can contain a customer's phone
// or email, which must not end up in URLs that analytics records.
const STORAGE_KEY = "admin-orders-filters";

const STATUS_STYLES = {
  pending: "bg-ink/10 text-ink/70 border-ink/15",
  processing: "bg-gold-400/15 text-gold-700 border-gold-400/30",
  shipped: "bg-blue-400/15 text-blue-600 border-blue-400/20",
  delivered: "bg-green-400/15 text-green-600 border-green-400/20",
  cancelled: "bg-red-400/15 text-red-600 border-red-400/20",
};

const STATUS_TABS = ["all", "pending", "processing", "shipped", "delivered", "cancelled"];

const SELECTS = [
  {
    key: "shipping",
    label: "Shipping",
    options: [
      ["all", "All"],
      ["to_ship", "Not booked yet"],
      ["awaiting_awb", "Booked, no AWB"],
      ["has_awb", "AWB assigned"],
    ],
  },
  { key: "payment", label: "Payment method", options: [["all", "All"], ["COD", "COD"], ["PAYU", "Online"], ["PARTIAL", "COD + Advance"]] },
  {
    key: "paymentStatus",
    label: "Payment status",
    options: [
      ["all", "All"],
      ["pending", "Pending"],
      ["partially_paid", "Partially paid"],
      ["paid", "Paid"],
      ["failed", "Failed"],
      ["refunded", "Refunded"],
    ],
  },
  {
    key: "date",
    label: "Date",
    options: [["all", "All time"], ["today", "Today"], ["week", "Last 7 days"], ["month", "Last 30 days"]],
  },
  {
    key: "sort",
    label: "Sort by",
    options: [["newest", "Newest first"], ["oldest", "Oldest first"], ["amount_high", "Amount: high to low"], ["amount_low", "Amount: low to high"]],
  },
];

const controlClass =
  "w-full rounded-xl border border-gold-400/25 bg-white px-3 py-2.5 text-sm font-semibold text-ink focus:border-gold-400/60 focus:outline-none focus:ring-2 focus:ring-gold-400/20";
const pageButtonClass =
  "inline-flex items-center gap-1 rounded-xl border border-gold-400/30 bg-white px-3 py-2 text-sm font-semibold text-gold-700 hover:bg-gold-400/10 disabled:opacity-40";

const rupees = (value) => `₹${Number(value).toLocaleString("en-IN")}`;
// A fixed time zone keeps server and browser rendering the same date.
const orderDate = (value) =>
  new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const customerName = (o) => o.addresses?.full_name || o.profiles?.full_name || o.profiles?.email || o.guest_email || "—";
const customerLine = (o) =>
  [o.addresses?.phone || o.profiles?.phone, [o.addresses?.city, o.addresses?.postal_code].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(" · ");
const METHOD_NAMES = { COD: "COD", PAYU: "Online", PARTIAL: "COD + Advance" };
const paymentLabel = (o) => {
  const label = `${METHOD_NAMES[o.payment_method] || o.payment_method} · ${o.payment_status.replace("_", " ")}`;
  const due = o.payment_method === "PARTIAL" ? codAmountDue(o) : 0;
  return due > 0 ? `${label} · collect ${rupees(due)}` : label;
};
const shippingLabel = (o) => {
  if (o.tracking_number) return o.tracking_number;
  return o.shiprocket_order_id ? "Booked, no AWB" : "Not booked";
};

function StatusBadge({ status }) {
  return (
    <span className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wider ${STATUS_STYLES[status] || ""}`}>
      {status}
    </span>
  );
}

export default function OrdersList({ orders }) {
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [page, setPage] = useState(1);

  // Keeps the filters when coming back from an order's detail page.
  useEffect(() => {
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY));
      if (saved) setFilters({ ...DEFAULT_FILTERS, ...saved });
    } catch {
      // Storage unavailable or corrupt: start unfiltered.
    }
  }, []);

  const apply = (next) => {
    setFilters(next);
    setPage(1);
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Filtering still works without storage.
    }
  };
  const update = (key, value) => apply({ ...filters, [key]: value });

  const results = filterOrders([...orders], filters);
  // Status tab counts respect every other filter.
  const countable = filterOrders([...orders], { ...filters, status: "all" });
  const value = results.filter((o) => o.order_status !== "cancelled").reduce((sum, o) => sum + Number(o.total_amount), 0);
  const pageCount = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visible = results.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const isFiltered = Object.keys(DEFAULT_FILTERS).some((key) => filters[key] !== DEFAULT_FILTERS[key]);

  return (
    <div className="space-y-4">
      <div className="space-y-4 rounded-2xl border border-gold-400/20 bg-white/85 p-4 shadow-xs">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/40" />
          <input
            type="search"
            value={filters.query}
            onChange={(e) => update("query", e.target.value)}
            placeholder="Search order no., name, phone, email, pincode, city or AWB"
            aria-label="Search orders"
            className={`${controlClass} py-3 pl-10`}
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {STATUS_TABS.map((status) => {
            const active = filters.status === status;
            const count = status === "all" ? countable.length : countable.filter((o) => o.order_status === status).length;
            return (
              <button
                key={status}
                type="button"
                onClick={() => update("status", status)}
                aria-pressed={active}
                className={`shrink-0 rounded-full border px-4 py-1.5 text-sm font-semibold capitalize transition-colors ${
                  active ? "border-ink bg-ink text-ivory" : "border-gold-400/25 bg-white text-ink/60 hover:text-ink"
                }`}
              >
                {status} <span className={active ? "text-ivory/70" : "text-ink/40"}>({count})</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {SELECTS.map((select) => (
            <label key={select.key} className="block">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-ink/50">{select.label}</span>
              <select value={filters[select.key]} onChange={(e) => update(select.key, e.target.value)} className={controlClass}>
                {select.options.map(([optionValue, label]) => (
                  <option key={optionValue} value={optionValue}>{label}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-sm font-semibold text-ink/60">
        <p>
          Showing {results.length} of {orders.length} orders · {rupees(value)} (without cancelled)
        </p>
        {isFiltered && (
          <button type="button" onClick={() => apply(DEFAULT_FILTERS)} className="inline-flex items-center gap-1 text-red-600 hover:text-red-700">
            <X className="h-3.5 w-3.5" /> Clear filters
          </button>
        )}
      </div>

      {visible.length === 0 ? (
        <p className="rounded-[2rem] border border-gold-400/20 bg-white/85 py-12 text-center text-base font-semibold text-ink/50">
          {orders.length === 0 ? "No orders yet." : "No orders match these filters."}
        </p>
      ) : (
        <>
          {/* Table (md and up) */}
          <div className="hidden overflow-x-auto rounded-[2rem] border border-gold-400/20 bg-white/85 p-6 shadow-2xl md:block">
            <table className="w-full min-w-[900px] border-collapse text-left">
              <thead>
                <tr className="border-b border-gold-400/20 text-xs font-semibold uppercase tracking-widest text-ink/60">
                  <th className="pb-4 pl-2 font-semibold">Order</th>
                  <th className="pb-4 font-semibold">Customer</th>
                  <th className="pb-4 font-semibold">Payment</th>
                  <th className="pb-4 font-semibold">Total</th>
                  <th className="pb-4 font-semibold">Shipping</th>
                  <th className="pb-4 font-semibold">Status</th>
                  <th className="pb-4 pr-2 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gold-400/10">
                {visible.map((o) => (
                  <tr key={o.id} className="group/row transition-colors duration-300 hover:bg-ink/[0.03]">
                    <td className="whitespace-nowrap py-4 pl-2 pr-4">
                      <Link href={`/admin/orders/${o.id}`} className="text-sm font-semibold text-ink group-hover/row:text-gold-700">
                        {o.order_number}
                      </Link>
                      <p className="text-xs font-semibold text-ink/50">{orderDate(o.created_at)}</p>
                    </td>
                    <td className="py-4 pr-4">
                      <p className="text-sm font-semibold text-ink/80">{customerName(o)}</p>
                      <p className="text-xs font-semibold text-ink/50">{customerLine(o)}</p>
                    </td>
                    <td className="whitespace-nowrap py-4 pr-4 text-xs font-semibold capitalize text-ink/70">{paymentLabel(o)}</td>
                    <td className="whitespace-nowrap py-4 pr-4 text-sm font-semibold text-ink">{rupees(o.total_amount)}</td>
                    <td className={`py-4 pr-4 text-xs font-semibold ${o.tracking_number ? "select-all font-mono text-ink/80" : "text-ink/50"}`}>
                      {shippingLabel(o)}
                    </td>
                    <td className="py-4 pr-4"><StatusBadge status={o.order_status} /></td>
                    <td className="py-4 pr-2">
                      <div className="flex items-center justify-end gap-2 whitespace-nowrap">
                        <Link
                          href={`/admin/orders/${o.id}`}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-gold-400/30 bg-gold-400/10 px-3 py-1.5 text-xs font-semibold text-gold-700 hover:border-gold-300/50 hover:bg-gold-400/20"
                        >
                          <Eye className="h-3.5 w-3.5" /> View
                        </Link>
                        <DeleteOrderButton order={o} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Card list (mobile) */}
          <ul className="space-y-3 md:hidden">
            {visible.map((o) => (
              <li key={o.id}>
                <Link href={`/admin/orders/${o.id}`} className="block rounded-2xl border border-gold-400/20 bg-white/85 p-4 shadow-xs">
                  <div className="flex items-center justify-between gap-3 text-sm font-semibold text-ink">
                    <span>{o.order_number}</span>
                    <span>{rupees(o.total_amount)}</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-ink/70">{customerName(o)}</p>
                  <p className="text-xs font-semibold text-ink/50">{customerLine(o)}</p>
                  <p className="mt-1 break-all text-xs font-semibold text-ink/50">Shipping: {shippingLabel(o)}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <StatusBadge status={o.order_status} />
                    <span className="rounded-full border border-ink/10 bg-ink/5 px-2.5 py-1 text-xs font-semibold capitalize text-ink/60">
                      {paymentLabel(o)}
                    </span>
                    <span className="ml-auto text-xs font-semibold text-ink/40">{orderDate(o.created_at)}</span>
                  </div>
                </Link>
                <DeleteOrderButton order={o} className="mt-2 w-full py-2.5" />
              </li>
            ))}
          </ul>
        </>
      )}

      {pageCount > 1 && (
        <div className="flex items-center justify-center gap-4">
          <button type="button" onClick={() => setPage(currentPage - 1)} disabled={currentPage === 1} className={pageButtonClass}>
            <ChevronLeft className="h-4 w-4" /> Previous
          </button>
          <span className="text-sm font-semibold text-ink/60">Page {currentPage} of {pageCount}</span>
          <button type="button" onClick={() => setPage(currentPage + 1)} disabled={currentPage === pageCount} className={pageButtonClass}>
            Next <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
