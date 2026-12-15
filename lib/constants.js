// Fallback brand constants (used if DB settings unavailable)
const BRAND_DEFAULTS = {
  name: "Sackpack India",
  tagline: "Style. Comfort. Confidence.",
  email: "sakpackindia@gmail.com",
  whatsappNumber: "919582083441",
  whatsappDisplay: "+91 95820 83441",
  instagram: "https://www.instagram.com/sakpackindia",
  facebook: "https://www.facebook.com/people/Sakpack-India/61594175631081/",
  youtube: "https://youtube.com/@sakpackindia",
  address: "2012, Sector 23A, Near NIMS Hospital, Faridabad, Haryana 121005",
};

export const BRAND = BRAND_DEFAULTS;

// Helper to convert DB settings to BRAND object
export function settingsToBrand(dbSettings) {
  if (!dbSettings) return BRAND;
  return {
    name: dbSettings.brand_name?.value || BRAND_DEFAULTS.name,
    tagline: dbSettings.tagline?.value || BRAND_DEFAULTS.tagline,
    email: dbSettings.email?.value || BRAND_DEFAULTS.email,
    whatsappNumber: dbSettings.whatsapp_number?.value || BRAND_DEFAULTS.whatsappNumber,
    whatsappDisplay: dbSettings.whatsapp_display?.value || BRAND_DEFAULTS.whatsappDisplay,
    instagram: dbSettings.instagram_url?.value || BRAND_DEFAULTS.instagram,
    facebook: dbSettings.facebook_url?.value || BRAND_DEFAULTS.facebook,
    youtube: dbSettings.youtube_url?.value || BRAND_DEFAULTS.youtube,
    address: dbSettings.address?.value || BRAND_DEFAULTS.address,
  };
}

export function whatsappLink(message, brandInfo = BRAND) {
  const text = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/${brandInfo.whatsappNumber}${text}`;
}

export const SHIPPING_DEFAULTS = {
  flat_rate: 79,
  free_threshold: 1499,
  cod_charge: 40,
};

// Partial payment: a share of the order total is paid online at checkout and the
// rest to the courier on delivery. The admin sets the percentage in Site
// Settings; this is the value until they do.
export const DEFAULT_PARTIAL_PERCENT = 20;

// A whole number from 1 to 99, or null. 0 and 100 would just be COD and full
// online payment.
export function parsePartialPercent(value) {
  const text = String(value ?? "").trim();
  const percent = /^\d{1,2}$/.test(text) ? Number(text) : 0;
  return percent >= 1 ? percent : null;
}

// Prepaid discount: a percentage off for paying the full amount online. The
// admin sets it in Site Settings; 0 switches it off.
export const DEFAULT_PREPAID_PERCENT = 5;
export const MAX_PREPAID_PERCENT = 50;

// A whole number from 0 to 50, or null when it isn't one.
export function parsePrepaidPercent(value) {
  const text = String(value ?? "").trim();
  if (!/^\d{1,2}$/.test(text)) return null;
  const percent = Number(text);
  return percent <= MAX_PREPAID_PERCENT ? percent : null;
}

// `amount` is the goods after the coupon and other discounts, without shipping.
export function calculatePrepaidDiscount(amount, percent) {
  return Math.round((Math.max(0, Number(amount)) * percent) / 100);
}

// Saved inside discount_amount, so it is whatever the other discounts don't explain.
export function prepaidDiscountOf(order) {
  if (order.payment_method !== "PAYU") return 0;
  const others = ["coupon_discount", "quantity_discount", "bundle_discount"].reduce((sum, key) => sum + (Number(order[key]) || 0), 0);
  return Math.max(0, Math.round(((Number(order.discount_amount) || 0) - others) * 100) / 100);
}

export function calculateAdvanceAmount(total, percent) {
  return Math.round((Number(total) * percent) / 100);
}

// The COD fee applies whenever the courier has money to collect.
export function hasCodCharge(paymentMethod) {
  return paymentMethod === "COD" || paymentMethod === "PARTIAL";
}

// What is still to be collected from the customer on delivery. A partial order
// marked "paid" has had its balance collected already.
export function codAmountDue(order) {
  const total = Number(order.total_amount) || 0;
  if (order.payment_method === "COD") return total;
  if (order.payment_method === "PARTIAL" && order.payment_status !== "paid") {
    return Math.max(0, Math.round((total - (Number(order.advance_amount) || 0)) * 100) / 100);
  }
  return 0;
}

export function paymentMethodLabel(method) {
  if (method === "COD") return "Cash on Delivery";
  if (method === "PARTIAL") return "Cash on Delivery (Advance Paid Online)";
  return "Online (PayU)";
}

// Used when a product variant hasn't had weight_grams filled in yet, and as
// the default parcel dimensions offered (editable) in the admin's India
// Post booking panel — a small padded box big enough for a perfume bottle.
export const DEFAULT_PACKAGE = {
  itemWeightGrams: 150,
  packagingOverheadGrams: 50,
  lengthCm: 12,
  breadthCm: 9,
  heightCm: 6,
};

export const QUANTITY_DISCOUNT_DEFAULTS = {
  enabled: true,
  tiers: [
    { min_quantity: 1, discount: 0 },
    { min_quantity: 2, discount: 40 },
    { min_quantity: 3, discount: 70 },
    { min_quantity: 4, discount: 100 },
    { min_quantity: 5, discount: 120 },
  ],
};

export const BUNDLE_DEFAULTS = {
  enabled: false,
  bottle_count: 4,
  fixed_price: null,
  title: "Build Your Own Bundle",
  subtitle: "Pick any 4 bottles and create your own set.",
  banner_image_url: null,
};

// Bundle items are added to the cart at their own catalog price, tagged
// with a shared bundleGroupId. If a group's total quantity matches the
// configured bottle_count exactly, its total collapses to fixed_price —
// this returns the rupee discount that represents, summed across any
// complete bundle groups in the cart. Shared between server (order totals)
// and client (cart/checkout display) so both always agree.
export function calculateBundleDiscount(items, bundleSettings) {
  if (!bundleSettings?.enabled || !bundleSettings?.fixed_price || !items?.length) return 0;

  const groups = {};
  for (const item of items) {
    if (!item.bundleGroupId) continue;
    if (!groups[item.bundleGroupId]) groups[item.bundleGroupId] = [];
    groups[item.bundleGroupId].push(item);
  }

  let discount = 0;
  for (const groupItems of Object.values(groups)) {
    const totalQty = groupItems.reduce((sum, i) => sum + i.quantity, 0);
    if (totalQty !== bundleSettings.bottle_count) continue;
    const naturalSum = groupItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
    discount += Math.max(0, naturalSum - bundleSettings.fixed_price);
  }
  return discount;
}

// Bundle items already get their own bundle-price discount, so they're
// excluded here — otherwise a completed bundle would double-dip into the
// separate bulk/quantity discount tiers too.
export function nonBundleCartQuantity(items) {
  return (items || []).filter((i) => !i.bundleGroupId).reduce((sum, i) => sum + i.quantity, 0);
}

// Given the total item quantity in a cart, returns the flat rupee discount
// that applies — the highest tier whose min_quantity the cart qualifies for.
// Shared between the server (order totals) and client (cart/checkout display)
// so both always agree on the same number.
export function calculateQuantityDiscount(totalQuantity, quantityDiscount) {
  if (!quantityDiscount?.enabled || !quantityDiscount?.tiers?.length || totalQuantity <= 0) {
    return 0;
  }
  const sorted = [...quantityDiscount.tiers].sort((a, b) => a.min_quantity - b.min_quantity);
  let discount = 0;
  for (const tier of sorted) {
    if (totalQuantity >= tier.min_quantity) discount = tier.discount;
  }
  return discount;
}
