"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { revalidatePath, revalidateTag } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifyAdminSessionToken, COOKIE_NAME as ADMIN_COOKIE_NAME } from "@/lib/adminSession";

// A PayU order only represents a real sale once the payment callback has
// flipped it to "paid" — until then the customer may still be on PayU's
// hosted payment page, or may have abandoned/failed it entirely. COD has no
// online-payment step, so it's always a real order the moment it's placed.
// Note: kept local (not exported) — a "use server" file may only export
// async functions, and this same filter is duplicated in admin/dashboard.js.
const VISIBLE_ORDERS_FILTER = "payment_method.neq.PAYU,payment_status.eq.paid";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UNAUTHORIZED = { success: false, error: "Not authorised. Please log in again." };

// Server actions can be POSTed to from outside /admin, so the middleware check
// is not enough: every function here uses the service-role client and has to
// verify the admin session itself.
async function isAdmin() {
  const cookieStore = await cookies();
  return Boolean(await verifyAdminSessionToken(cookieStore.get(ADMIN_COOKIE_NAME)?.value));
}

export async function getAllOrdersAdmin() {
  if (!(await isAdmin())) return [];

  const supabase = createAdminClient();
  const { data } = await supabase
    .from("orders")
    .select("id, order_number, total_amount, order_status, payment_status, payment_method, tracking_number, shiprocket_order_id, courier_name, created_at, profiles ( full_name, email )")
    .or(VISIBLE_ORDERS_FILTER)
    .order("created_at", { ascending: false });

  return data || [];
}

export async function getOrderById(id) {
  if (!(await isAdmin())) return null;

  const supabase = createAdminClient();
  const { data } = await supabase
    .from("orders")
    .select(`
      id, order_number, subtotal, shipping_cost, discount_amount, coupon_discount, quantity_discount, bundle_discount, coupon_code, total_amount,
      payment_method, payment_status, order_status, created_at, payu_txnid, payu_payment_id,
      tracking_number, courier_name, shipment_status, shipped_at, shiprocket_order_id, shiprocket_shipment_id,
      profiles ( full_name, email, phone ),
      addresses ( full_name, phone, address_line_1, address_line_2, city, state, postal_code, country ),
      order_items ( id, product_name, variant_name, color_hex, price_at_purchase, quantity, line_total, products ( featured_image_url ) )
    `)
    .eq("id", id)
    .or(VISIBLE_ORDERS_FILTER)
    .maybeSingle();

  return data;
}

export async function updateOrderStatus(orderId, orderStatus) {
  if (!(await isAdmin())) return UNAUTHORIZED;

  const supabase = createAdminClient();
  const payload = { order_status: orderStatus, updated_at: new Date().toISOString() };
  if (orderStatus === "cancelled") payload.cancelled_at = new Date().toISOString();

  const { error } = await supabase.from("orders").update(payload).eq("id", orderId);
  if (error) return { success: false, error: error.message };

  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${orderId}`);
  return { success: true };
}

export async function updatePaymentStatus(orderId, paymentStatus) {
  if (!(await isAdmin())) return UNAUTHORIZED;

  const supabase = createAdminClient();
  const { error } = await supabase
    .from("orders")
    .update({ payment_status: paymentStatus, updated_at: new Date().toISOString() })
    .eq("id", orderId);

  if (error) return { success: false, error: error.message };
  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${orderId}`);
  return { success: true };
}

// Permanent. order_items rows go with it (ON DELETE CASCADE); stock, the PayU
// payment and any Shiprocket booking are left as they are.
export async function deleteOrder(orderId, redirectToList = false) {
  if (!(await isAdmin())) return UNAUTHORIZED;
  if (typeof orderId !== "string" || !UUID_PATTERN.test(orderId)) {
    return { success: false, error: "Invalid order." };
  }

  try {
    const supabase = createAdminClient();
    // The visibility filter keeps unfinished PayU payments (hidden from the
    // admin list) from being deleted while the customer is still paying.
    const { data, error } = await supabase
      .from("orders")
      .delete()
      .eq("id", orderId)
      .or(VISIBLE_ORDERS_FILTER)
      .select("id");

    if (error) {
      console.error("Delete order failed:", error);
      return { success: false, error: "Failed to delete order." };
    }
    if (!data?.length) return { success: false, error: "Order not found." };
  } catch (e) {
    console.error("Delete order failed:", e);
    return { success: false, error: "Failed to delete order." };
  }

  revalidatePath("/admin/orders");
  revalidateTag("dashboard-stats");
  // The detail page no longer has an order to show.
  if (redirectToList) redirect("/admin/orders");
  return { success: true };
}
