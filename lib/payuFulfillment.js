import { createAdminClient } from "@/lib/supabase/admin";
import { verifyPayuResponseHash } from "@/lib/payu";
import { sendBrevoEmail, orderConfirmationEmailHtml } from "@/lib/brevo";
import { codAmountDue } from "@/lib/constants";

async function decrementStock(client, items) {
  for (const item of items) {
    if (!item.variant_id) continue;
    const { data: variant } = await client
      .from("product_variants")
      .select("stock_quantity")
      .eq("id", item.variant_id)
      .maybeSingle();
    if (variant) {
      await client
        .from("product_variants")
        .update({ stock_quantity: Math.max(0, variant.stock_quantity - item.quantity) })
        .eq("id", item.variant_id);
    }
  }
}

// Verifies a PayU payment result and applies it to the matching order.
// Shared by the browser-facing surl/furl redirect (app/api/payu/callback)
// and the async PayU dashboard webhook (app/api/webhooks/payu) — same
// hash verification, same idempotent update, so a payment is never applied
// twice or trusted without a valid hash, regardless of which path calls it.
export async function processPayuResult(fields) {
  const { txnid, status, mihpayid } = fields;
  const salt = process.env.PAYU_MERCHANT_SALT;

  if (!salt || !txnid) {
    return { ok: false, reason: "missing_config_or_txnid" };
  }
  if (!verifyPayuResponseHash(fields, salt)) {
    return { ok: false, reason: "invalid_hash", txnid };
  }

  const supabaseAdmin = createAdminClient();
  const { data: order, error: fetchError } = await supabaseAdmin
    .from("orders")
    // "*" so this keeps working on a database without the advance_amount column.
    .select("*, profiles(full_name, email), addresses(full_name), order_items(variant_id, quantity, product_name, line_total)")
    .eq("payu_txnid", txnid)
    .maybeSingle();

  if (fetchError || !order) {
    return { ok: false, reason: "order_not_found", txnid };
  }

  // Defense in depth: the hash already cryptographically binds `amount` to
  // this exact txnid (PayU signs it with the shared salt, so a tampered
  // amount would fail verifyPayuResponseHash above) — this second check
  // just guards against a bug in that verification ever being exploitable
  // on its own, by refusing to mark an order paid if the amount PayU
  // confirms doesn't match what we actually charged for.
  // A partial order is only charged its advance online.
  const isPartial = order.payment_method === "PARTIAL";
  const expected = Number(isPartial ? order.advance_amount : order.total_amount);
  const amountMatches = expected > 0 && Math.abs(Number(fields.amount) - expected) < 1;
  if (status === "success" && !amountMatches) {
    console.error("[PayU] Amount mismatch for txnid", txnid, "— got", fields.amount, "expected", expected);
    return { ok: false, reason: "amount_mismatch", txnid };
  }

  if (status === "success") {
    const paymentStatus = isPartial ? "partially_paid" : "paid";
    // The status condition makes this apply once, even when the redirect and
    // the webhook arrive together: only the call that changes the row goes on
    // to reduce stock and send the email.
    const { data: updated, error: updateErr } = await supabaseAdmin
      .from("orders")
      .update({
        payment_status: paymentStatus,
        order_status: "processing",
        payu_payment_id: mihpayid,
        updated_at: new Date().toISOString(),
      })
      .eq("id", order.id)
      .in("payment_status", ["pending", "failed"])
      .select("id");

    if (updateErr) {
      console.error("[PayU] DB update failed for successful payment:", updateErr.message);
    } else if (updated?.length) {
      await decrementStock(supabaseAdmin, order.order_items || []);

      const email = order.profiles?.email || order.guest_email;
      if (email) {
        try {
          await sendBrevoEmail({
            to: email,
            subject: `Order Confirmed — ${order.order_number}`,
            html: orderConfirmationEmailHtml({
              orderNumber: order.order_number,
              customerName: order.profiles?.full_name || order.addresses?.full_name || "Customer",
              items: (order.order_items || []).map((item) => ({ name: item.product_name, quantity: item.quantity, lineTotal: item.line_total })),
              totalAmount: order.total_amount,
              ...(isPartial
                ? {
                    advancePaid: order.advance_amount,
                    balanceDue: codAmountDue({ ...order, payment_status: paymentStatus }),
                  }
                : {}),
            }),
          });
        } catch (e) {
          console.error("[PayU] Order confirmation email failed:", e);
        }
      }
    }
  } else if (order.payment_status === "pending") {
    // Only downgrade a still-pending order — never overwrite an order that
    // some other call (the browser redirect or an earlier webhook) already
    // marked paid, in case a stray/out-of-order "failed" event arrives late.
    await supabaseAdmin
      .from("orders")
      .update({ payment_status: "failed", updated_at: new Date().toISOString() })
      .eq("id", order.id)
      .eq("payment_status", "pending");
  }

  return { ok: true, orderNumber: order.order_number };
}
