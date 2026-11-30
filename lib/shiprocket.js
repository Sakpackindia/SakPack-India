// Shiprocket courier-aggregator integration. Shiprocket sits on top of many
// couriers and assigns one automatically — so instead of a waybill you get
// an order/shipment id first, and an AWB code + assigned courier once
// Shiprocket books it with a courier.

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
// { order_number, payment_method, subtotal }, `address` needs { full_name,
// address_line_1, address_line_2, city, state, postal_code, phone }, and
// `orderItems` needs [{ id, variant_id, product_name, variant_name, quantity,
// line_total }].
export async function createShipment({ order, address, orderItems, weightKg, lengthCm, widthCm, heightCm }) {
  const token = await getShiprocketToken();
  const pickupLocation = process.env.SHIPROCKET_PICKUP_LOCATION;
  if (!pickupLocation) throw new Error("Shiprocket is not configured — SHIPROCKET_PICKUP_LOCATION is missing.");

  const isCod = order.payment_method === "COD";
  const orderDate = new Date().toISOString().slice(0, 16).replace("T", " ");

  const payload = {
    order_id: order.order_number,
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
    sub_total: Number(order.subtotal),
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
  const activities = trackData?.shipment_track_activities || [];

  return {
    ShipmentData: [
      {
        Shipment: {
          Status: { Status: trackData?.current_status || trackData?.shipment_status || null },
          Scans: activities.map((a) => ({
            ScanDetail: { Scan: a.activity, ScannedLocation: a.location, StatusDateTime: a.date },
          })),
        },
      },
    ],
  };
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
