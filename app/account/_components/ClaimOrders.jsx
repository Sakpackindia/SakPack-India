"use client";

import { useState } from "react";
import { PackagePlus } from "lucide-react";
import { sendOrderClaimEmail } from "@/actions/guestOrders";

const NOTICES = {
  invalid: "That link has expired or belongs to another account. Please send a new one.",
  failed: "We couldn't add your orders. Please try again.",
};

export default function ClaimOrders({ pending, claimed, problem }) {
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);

  const send = async () => {
    setSending(true);
    setResult(await sendOrderClaimEmail());
    setSending(false);
  };

  const notice = claimed > 0 ? `${claimed} guest ${claimed === 1 ? "order was" : "orders were"} added to your account.` : NOTICES[problem];
  if (!pending && !notice) return null;

  return (
    <div className="mb-6 rounded-2xl border border-gold-400/40 bg-white/90 p-4 sm:p-5 shadow-sm">
      {notice && <p className="text-sm sm:text-base font-bold text-ink">{notice}</p>}
      {pending && (
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2.5 text-sm sm:text-base font-semibold text-ink/80">
            <PackagePlus className="mt-0.5 h-5 w-5 shrink-0 text-gold-600" />
            {result?.success
              ? "Check your email and open the link to add your orders."
              : "You have guest orders with this email. Confirm by email to see them here."}
          </p>
          {!result?.success && (
            <button
              type="button"
              onClick={send}
              disabled={sending}
              className="shrink-0 rounded-full bg-ink px-5 py-2.5 text-xs sm:text-sm font-black uppercase tracking-wider text-gold-300 shadow-md transition-all hover:bg-gold-400 hover:text-ink disabled:opacity-50"
            >
              {sending ? "Sending…" : "Email me the link"}
            </button>
          )}
        </div>
      )}
      {result?.error && <p className="mt-2 text-sm font-bold text-red-600">{result.error}</p>}
    </div>
  );
}
