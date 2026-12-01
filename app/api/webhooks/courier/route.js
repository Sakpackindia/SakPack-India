import { createAdminClient } from "@/lib/supabase/admin";
import { toOrderStatus } from "@/lib/shiprocket";

// Shiprocket pushes order/shipment status changes here as they happen, so
// the order-detail pages can reflect live status without anyone manually
// clicking "Refresh". Register this URL (https://<domain>/api/webhooks/courier)
// in the Shiprocket dashboard's webhook settings, with SHIPROCKET_WEBHOOK_SECRET
// pasted as the token — Shiprocket's "Auth Token Type" dropdown there picks
// which header it arrives in (we accept either "Authorization" or
// "x-api-key" so either dropdown choice works without a code change).
// Named "courier" rather than "shiprocket" because Shiprocket's own webhook
// URL field rejects any URL containing "shiprocket"/"kartrocket"/"sr"/"kr"
// with an "Address is not allowed" error.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-api-key",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};

export async function GET() {
  return Response.json({ status: "active" }, { headers: corsHeaders });
}

export async function OPTIONS() {
  return new Response(null, { status: 200, headers: corsHeaders });
}

export async function POST(request) {
  // Shiprocket's own "Test Webhook" button sends a POST with an empty body —
  // request.json() throws on that, which used to surface as a raw error
  // instead of the friendly "test ping received" the dashboard expects.
  const rawBody = await request.text();
  if (!rawBody || rawBody.trim() === "") {
    return Response.json({ success: true, message: "Webhook endpoint is active." }, { headers: corsHeaders });
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return Response.json({ success: false, error: "Invalid JSON body." }, { status: 400, headers: corsHeaders });
  }

  // Shiprocket's own "Test Webhook" button in the dashboard sends a payload
  // with none of these identifiers — let that through without a secret check
  // so the test button works, same as it does with no order to update.
  // `sr_order_id` is Shiprocket's own id (our shiprocket_order_id). `order_id`
  // is the reference we sent when booking, but is still tried as an id in case
  // a payload carries it there.
  const srOrderId = payload.sr_order_id ? String(payload.sr_order_id) : null;
  const orderRef = payload.order_id ? String(payload.order_id) : null;
  const shiprocketShipmentId = payload.shipment_id ? String(payload.shipment_id) : null;
  const awbCode = payload.awb || payload.awb_code ? String(payload.awb || payload.awb_code) : null;
  const isTestPing = !srOrderId && !orderRef && !shiprocketShipmentId && !awbCode;

  if (!isTestPing) {
    const expectedKey = process.env.SHIPROCKET_WEBHOOK_SECRET;
    const authHeader = request.headers.get("authorization") || "";
    const providedKey = request.headers.get("x-api-key") || authHeader.replace(/^Bearer\s+/i, "");
    if (!expectedKey || providedKey !== expectedKey) {
      return Response.json({ success: false, error: "Invalid or missing webhook secret." }, { status: 401, headers: corsHeaders });
    }
  }

  if (isTestPing) {
    return Response.json({ success: true, message: "Test ping received." }, { headers: corsHeaders });
  }

  // A return shipment travels back to us; its "Delivered" is not a delivery.
  if (Number(payload.is_return) === 1) {
    return Response.json({ success: true, message: "Return shipment; ignored." }, { headers: corsHeaders });
  }

  const admin = createAdminClient();

  const lookups = [
    ["shiprocket_order_id", srOrderId],
    ["shiprocket_order_id", orderRef],
    ["shiprocket_shipment_id", shiprocketShipmentId],
    ["tracking_number", awbCode],
  ];
  let order = null;
  for (const [column, value] of lookups) {
    if (!value) continue;
    const { data, error } = await admin
      .from("orders")
      .select("id, order_status, tracking_number")
      .eq(column, value)
      .limit(1)
      .maybeSingle();
    if (error) {
      console.error("Courier webhook: order lookup failed:", error);
      return Response.json({ success: false }, { status: 500, headers: corsHeaders });
    }
    order = data;
    if (order) break;
  }

  // Shiprocket's own "Test Webhook" button sends a sample payload with a
  // fake order_id that will never match a real order — responding with an
  // error status here (as opposed to a plain "no-op") is what made their
  // dashboard report the test as failed. Real webhooks for orders we don't
  // recognize (deleted, wrong store, etc.) should be silently accepted too —
  // Shiprocket has nothing useful to do with a failure response either way.
  if (!order) return Response.json({ success: true, message: "No matching order; ignored." }, { headers: corsHeaders });

  const currentStatus = String(payload.current_status || payload.shipment_status || payload.status || "") || null;
  const courierName = payload.courier_name || null;
  const orderStatus = toOrderStatus(currentStatus);

  // Delivered and cancelled are final, and a late event must not undo a delivery.
  if (order.order_status === "delivered" && orderStatus !== "delivered") {
    return Response.json({ success: true, message: "Already delivered; ignored." }, { headers: corsHeaders });
  }

  const update = { updated_at: new Date().toISOString() };
  if (currentStatus) update.shipment_status = currentStatus;
  if (orderStatus && !["delivered", "cancelled"].includes(order.order_status)) update.order_status = orderStatus;
  if (awbCode && !order.tracking_number) {
    update.tracking_number = awbCode;
    update.tracking_url = `https://shiprocket.co/tracking/${awbCode}`;
  }
  if (courierName) update.courier_name = `Shiprocket (${courierName})`;

  const { error } = await admin.from("orders").update(update).eq("id", order.id);
  if (error) {
    console.error("Courier webhook: order update failed:", error);
    return Response.json({ success: false }, { status: 500, headers: corsHeaders });
  }

  return Response.json({ success: true }, { headers: corsHeaders });
}
