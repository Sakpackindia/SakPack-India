"use client";

import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteOrder } from "@/actions/admin/orders";
import { useToast } from "@/context/ToastContext";

export default function DeleteOrderButton({ order, redirectToList = false, className = "" }) {
  const [pending, startTransition] = useTransition();
  const { showToast } = useToast();

  const handleDelete = () => {
    const lines = [`Delete order ${order.order_number} permanently? This cannot be undone.`];
    if (order.payment_status === "paid") {
      lines.push("This order is PAID. Its payment record will be removed and no refund is issued.");
    }
    if (order.payment_status === "partially_paid") {
      lines.push("An ADVANCE was paid online. Its payment record will be removed and no refund is issued.");
    }
    if (order.tracking_number || order.shiprocket_order_id) {
      lines.push("The Shiprocket booking will NOT be cancelled.");
    }
    lines.push("Product stock will not be added back.");
    if (!window.confirm(lines.join("\n\n"))) return;

    startTransition(async () => {
      const result = await deleteOrder(order.id, redirectToList);
      if (result?.success === false) showToast(result.error, "error");
      else showToast("Order deleted.");
    });
  };

  return (
    <button
      type="button"
      onClick={handleDelete}
      disabled={pending}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-700 transition-all duration-300 hover:border-red-400/60 hover:bg-red-500/20 disabled:opacity-50 ${className}`}
    >
      <Trash2 className="h-3.5 w-3.5" /> {pending ? "Deleting…" : "Delete"}
    </button>
  );
}
