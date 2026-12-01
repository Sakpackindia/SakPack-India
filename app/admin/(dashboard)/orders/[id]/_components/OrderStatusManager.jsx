"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateOrderStatus, updatePaymentStatus } from "@/actions/admin/orders";

const ORDER_STATUSES = ["pending", "processing", "shipped", "delivered", "cancelled"];
const PAYMENT_STATUSES = ["pending", "paid", "failed", "refunded"];
// "paid" on a partial order means the balance was collected too. "pending" and
// "failed" are left out: they would hide an order whose advance has arrived.
const PARTIAL_PAYMENT_STATUSES = ["partially_paid", "paid", "refunded"];

const STATUS_STYLES = {
  pending: "text-ink/70",
  processing: "text-gold-600",
  shipped: "text-blue-600",
  delivered: "text-green-600",
  cancelled: "text-red-600",
  paid: "text-green-600",
  partially_paid: "text-gold-600",
  failed: "text-red-600",
  refunded: "text-blue-600",
};

const selectClass =
  "w-full rounded-xl border border-gold-400/20 bg-ivory-deep/60 px-4 py-3 text-base sm:text-lg font-bold capitalize text-ink transition-colors duration-300 focus:border-gold-400/40 focus:outline-none focus:ring-2 focus:ring-gold-400/20 hover:border-gold-400/30 disabled:opacity-50";
const labelClass = "mb-1.5 block text-xs sm:text-sm font-extrabold uppercase tracking-wider text-ink/60";

export default function OrderStatusManager({ order }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const paymentStatuses = order.payment_method === "PARTIAL" ? PARTIAL_PAYMENT_STATUSES : PAYMENT_STATUSES;

  const handleOrderStatus = (e) => {
    startTransition(async () => {
      await updateOrderStatus(order.id, e.target.value);
      router.refresh();
    });
  };

  const handlePaymentStatus = (e) => {
    startTransition(async () => {
      await updatePaymentStatus(order.id, e.target.value);
      router.refresh();
    });
  };

  return (
    <div className="space-y-4">
      <div>
        <label className={labelClass}>Order Status</label>
        <select
          defaultValue={order.order_status}
          onChange={handleOrderStatus}
          disabled={pending}
          className={`${selectClass} ${STATUS_STYLES[order.order_status] || ""}`}
        >
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s} className="bg-white capitalize text-ink">{s}</option>
          ))}
        </select>
      </div>
      <div>
        <label className={labelClass}>Payment Status</label>
        <select
          defaultValue={order.payment_status}
          onChange={handlePaymentStatus}
          disabled={pending}
          className={`${selectClass} ${STATUS_STYLES[order.payment_status] || ""}`}
        >
          {paymentStatuses.map((s) => (
            <option key={s} value={s} className="bg-white capitalize text-ink">{s.replace("_", " ")}</option>
          ))}
        </select>
      </div>
      {pending && <p className="text-base text-gold-600/70">Updating…</p>}
    </div>
  );
}
