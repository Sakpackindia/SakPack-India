// Shiprocket courier-aggregator integration. Shiprocket sits on top of many
// couriers and assigns one automatically — so instead of a waybill you get
// an order/shipment id first, and an AWB code + assigned courier once
// Shiprocket books it with a courier.

import { codAmountDue } from "@/lib/constants";

const AUTH_URL = "https://apiv2.shiprocket.in/v1/external/auth/login";
const API_BASE = "https://apiv2.shiprocket.in/v1/external";

async function fetchWithTimeout(resource, options = {}) {
  const { timeout = 8000 } = options;
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);
  try {
    return await fetch(resource, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

// Shiprocket tokens are valid ~10 days; cached in-memory per server instance
// so we don't re-authenticate on every request.
let cachedToken = null;
let cachedTokenExpiry = 0;

async function getShiprocketToken() {
  const email = process.env.SHIPROCKET_EMAIL;
  const password = process.env.SHIPROCKET_PASSWORD;
  if (!email) throw new Error("Shiprocket is not configured — SHIPROCKET_EMAIL is missing.");
  if (!password) throw new Error("Shiprocket is not configured — SHIPROCKET_PASSWORD is missing.");

  if (cachedToken && Date.now() < cachedTokenExpiry) return cachedToken;

  const response = await fetchWithTimeout(AUTH_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok || !data.token) {
    throw new Error(data?.message || "Shiprocket authentication failed.");
  }

  cachedToken = data.token;
  cachedTokenExpiry = Date.now() + 9 * 24 * 60 * 60 * 1000; // refresh a day early
  return cachedToken;
}

// Shiprocket rejects an order whose lines share a SKU, and one product often
// appears twice in different sizes or colours. The catalog has no SKU column,
// so each line's SKU comes from its variant id (the order line id if the
// variant has since been deleted), with a suffix if that still repeats.
function toShiprocketItems(orderItems) {
  const seen = new Map();
  return (orderItems || []).map((item) => {
    const base = `SPK-${String(item.variant_id || item.id).replace(/-/g, "").slice(0, 12).toUpperCase()}`;
    const count = (seen.get(base) || 0) + 1;
    seen.set(base, count);

    return {
      // Size/colour in the name so whoever packs the parcel can tell lines apart.
      name: item.variant_name ? `${item.product_name} (${item.variant_name})` : item.product_name,
      sku: count > 1 ? `${base}-${count}` : base,
      units: item.quantity,
      selling_price: item.quantity ? Number(item.line_total) / item.quantity : Number(item.line_total),
    };
  });
}

// POST /orders/create/adhoc — books an order with Shiprocket. `order` needs
// { order_number, payment_method, payment_status, total_amount, advance_amount },
// `address` needs { full_name,
// address_line_1, address_line_2, city, state, postal_code, phone }, and
// `orderItems` needs [{ id, variant_id, product_name, variant_name, quantity,
// line_total }].
// `reference` is the order id Shiprocket sees; it defaults to our order number.
export async function createShipment({ order, address, orderItems, weightKg, lengthCm, widthCm, heightCm, reference }) {
  const token = await getShiprocketToken();
  const pickupLocation = process.env.SHIPROCKET_PICKUP_LOCATION;
  if (!pickupLocation) throw new Error("Shiprocket is not configured — SHIPROCKET_PICKUP_LOCATION is missing.");

  // Full total for COD, only the unpaid balance for a partial order, nothing for
  // an order already paid online.
  const amountDue = codAmountDue(order);
  const isCod = amountDue > 0;
  const orderDate = new Date().toISOString().slice(0, 16).replace("T", " ");

  const payload = {
    order_id: reference || order.order_number,
    order_date: orderDate,
    pickup_location: pickupLocation,
    comment: `Sakpack order ${order.order_number}`,
    billing_customer_name: address.full_name || "Customer",
    billing_last_name: "",
    billing_address: address.address_line_1,
    billing_address_2: address.address_line_2 || "",
    billing_city: address.city,
    billing_pincode: address.postal_code,
    billing_state: address.state,
    billing_country: "India",
    billing_email: address.email || "orders@sakpack.com",
    billing_phone: address.phone || "9999999999",
    shipping_is_billing: true,
    order_items: toShiprocketItems(orderItems),
    payment_method: isCod ? "COD" : "Prepaid",
    // On COD this is what the courier collects, so it has to include shipping
    // and COD charges and exclude discounts and any advance already paid.
    // shipping_charges / total_discount are left out so nothing gets applied on
    // top of it a second time.
    sub_total: isCod ? amountDue : Number(order.total_amount),
    length: lengthCm,
    breadth: widthCm,
    height: heightCm,
    weight: weightKg,
  };

  const response = await fetchWithTimeout(`${API_BASE}/orders/create/adhoc`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok || !data.shipment_id) {
    const errorMsg =
      (data?.errors && typeof data.errors === "object" ? Object.values(data.errors).flat().join(", ") : null) ||
      data?.message ||
      "Failed to create Shiprocket shipment.";
    throw new Error(errorMsg);
  }

  return {
    shiprocketOrderId: data.order_id ? String(data.order_id) : null,
    shipmentId: data.shipment_id ? String(data.shipment_id) : null,
    awbCode: data.awb_code || null,
    trackingUrl: data.awb_code ? `https://shiprocket.co/tracking/${data.awb_code}` : null,
    raw: data,
  };
}

// GET /courier/track/awb/:awb — live scan history once an AWB is assigned.
// Normalized to a { ShipmentData: [{ Shipment: { Status, Scans } }] } shape
// so the admin/customer tracking UI has one consistent code path to render.
export async function trackShipmentByAwb(awbCode) {
  const token = await getShiprocketToken();
  const response = await fetchWithTimeout(`${API_BASE}/courier/track/awb/${encodeURIComponent(awbCode)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.message || "Shiprocket tracking API call failed.");

  const trackData = data?.tracking_data || Object.values(data || {})[0]?.tracking_data;
  const track = trackData?.shipment_track?.[0];
  const activities = trackData?.shipment_track_activities || [];

  return {
    // tracking_data.shipment_status is a numeric code, so it is not used here.
    status: asText(track?.current_status) || asText(trackData?.current_status),
    courierName: asText(track?.courier_name),
    scans: activities.map((a) => ({
      ScanDetail: { Scan: a.activity, ScannedLocation: a.location, StatusDateTime: a.date },
    })),
  };
}

function asText(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

// Maps a Shiprocket status onto our order_status. Matches whole statuses only:
// "Undelivered" and "RTO Delivered" must not count as delivered. A cancelled
// booking is deliberately not mapped: the order can be booked again.
export function toOrderStatus(shiprocketStatus) {
  const s = (shiprocketStatus || "").trim().toLowerCase().replace(/_/g, " ");
  if (s === "delivered") return "delivered";
  if (["picked up", "shipped", "in transit", "out for delivery"].includes(s)) return "shipped";
  return null;
}

// shipment_status left on an order whose booking was cancelled from the admin,
// so the next booking knows to use a fresh Shiprocket order id.
export const BOOKING_CANCELLED = "Booking cancelled";

// Cancels a booking. Also succeeds if it was already cancelled in Shiprocket's
// own dashboard.
export async function cancelShiprocketOrder(shiprocketOrderId) {
  const current = asText((await getOrderDetails(shiprocketOrderId))?.data?.status);
  if (/^cancell?ed$/i.test(current || "")) return;

  const token = await getShiprocketToken();
  const response = await fetchWithTimeout(`${API_BASE}/orders/cancel`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ ids: [Number(shiprocketOrderId)] }),
  });
  const data = await response.json().catch(() => ({}));
  // Some failures come back as HTTP 200 with an error status_code in the body.
  if (!response.ok || Number(data?.status_code) >= 400) {
    throw new Error(data?.message || "Shiprocket could not cancel this order.");
  }
}

// The columns syncOrderFromShiprocket needs from an order row.
export const SYNC_COLUMNS = "id, order_status, shipment_status, tracking_number, shiprocket_order_id";

// Pulls the live AWB, courier and status for one booked order and saves them.
// Callers must already have checked that the requester may see this order.
export async function syncOrderFromShiprocket(adminClient, order) {
  let awbCode = order.tracking_number || null;
  let courierName = null;
  let status = null;
  let scans = [];

  // No AWB yet: check whether a courier has been assigned since.
  if (!awbCode) {
    const data = (await getOrderDetails(order.shiprocket_order_id))?.data;
    // `shipments` is an object for one shipment and an array when split.
    const shipment = Array.isArray(data?.shipments) ? data.shipments[0] : data?.shipments;
    const awb = shipment?.awb || shipment?.awb_code || data?.last_mile_awb || data?.awb_code || data?.awb;
    awbCode = awb ? String(awb) : null;
    courierName = asText(shipment?.courier) || asText(shipment?.courier_name) || asText(data?.courier_name);
    status = asText(data?.status);
  }

  if (awbCode) {
    try {
      const tracked = await trackShipmentByAwb(awbCode);
      status = tracked.status || status;
      courierName = tracked.courierName || courierName;
      scans = tracked.scans;
    } catch (err) {
      // A just-assigned AWB may have no tracking yet; still save the AWB.
      if (order.tracking_number) throw err;
      console.warn("Shiprocket tracking not available yet:", err.message);
    }
  }

  const now = new Date().toISOString();
  const update = { updated_at: now };
  if (status) update.shipment_status = status;
  if (courierName) update.courier_name = `Shiprocket (${courierName})`;
  if (awbCode && awbCode !== order.tracking_number) {
    update.tracking_number = awbCode;
    update.tracking_url = `https://shiprocket.co/tracking/${awbCode}`;
  }

  // Delivered and cancelled are final; a sync never moves an order out of them.
  const nextStatus = toOrderStatus(status);
  if (nextStatus && nextStatus !== order.order_status && !["delivered", "cancelled"].includes(order.order_status)) {
    update.order_status = nextStatus;
  }

  const { error } = await adminClient.from("orders").update(update).eq("id", order.id);
  if (error) throw new Error(error.message);

  const changed = Boolean(
    update.tracking_number || update.order_status || (status && status !== order.shipment_status)
  );
  return { changed, awbCode, status, scans };
}

// GET /orders/show/:id — used when we don't have an AWB yet, to check
// whether Shiprocket has since assigned a courier + AWB to this order.
export async function getOrderDetails(shiprocketOrderId) {
  const token = await getShiprocketToken();
  const response = await fetchWithTimeout(`${API_BASE}/orders/show/${encodeURIComponent(shiprocketOrderId)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.message || "Shiprocket order lookup failed.");
  return data;
}

// GET /courier/serviceability — checks whether any courier on our Shiprocket
// account delivers to a pincode (and whether COD is available there), used
// by the storefront's pre-purchase pincode checker.
export async function checkServiceability(deliveryPincode) {
  const token = await getShiprocketToken();
  const pickupPincode = process.env.SHIPROCKET_PICKUP_PINCODE;
  if (!pickupPincode) throw new Error("Shiprocket is not configured — SHIPROCKET_PICKUP_PINCODE is missing.");

  const response = await fetchWithTimeout(
    `${API_BASE}/courier/serviceability/?pickup_postcode=${encodeURIComponent(pickupPincode)}&delivery_postcode=${encodeURIComponent(deliveryPincode)}&cod=0&weight=0.5`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.message || "Shiprocket serviceability check failed.");

  const couriers = data?.data?.available_courier_companies || [];
  return {
    isServiceable: couriers.length > 0,
    codAvailable: couriers.some((c) => c.cod === 1 || c.is_cod === 1),
  };
}
