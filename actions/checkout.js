"use server";

import { createClient } from "@/lib/supabase/server";
import {
  SHIPPING_DEFAULTS,
  calculateQuantityDiscount,
  calculateBundleDiscount,
  nonBundleCartQuantity,
  calculateAdvanceAmount,
  calculatePrepaidDiscount,
  hasCodCharge,
} from "@/lib/constants";
import { isCodEnabled, isOnlinePaymentEnabled, isPartialPaymentEnabled, getPartialPaymentPercent, getPrepaidDiscountPercent } from "@/actions/settings";
import { createAdminClient } from "@/lib/supabase/admin";
import { priceCartItems } from "@/lib/orderPricing";
import { getQuantityDiscountSettings } from "@/actions/admin/quantityDiscount";
import { getBundleSettings } from "@/actions/bundle";
import { isPayuEnabled as isPayuConfigured, getPayuActionUrl, generatePayuHash } from "@/lib/payu";
import { sendBrevoEmail, orderConfirmationEmailHtml } from "@/lib/brevo";
import { cookies } from "next/headers";
import { guestOrderToken, cookieWithOrder, GUEST_ORDERS_COOKIE, GUEST_ORDERS_COOKIE_OPTIONS } from "@/lib/guestOrder";

const PAYMENT_METHODS = ["COD", "PAYU", "PARTIAL"];
// Unpaid orders a guest can place per phone number or email in 24 hours.
const GUEST_COD_LIMIT = 3;

function validateEmail(input) {
  const email = typeof input === "string" ? input.trim().toLowerCase() : "";
  return email.length <= 254 && /^[^\s@|]+@[^\s@|]+\.[^\s@|]+$/.test(email) ? email : null;
}

// Plain COD costs a stranger nothing, so it is capped for guests. Returns why
// this order can't be placed, or null.
async function guestCodProblem(admin, email, phone) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const recent = () =>
    admin
      .from("orders")
      .select("id, addresses!inner(phone)", { count: "exact", head: true })
      .is("user_id", null)
      .eq("payment_method", "COD")
      .gte("created_at", since);
  const results = await Promise.all([recent().eq("guest_email", email), recent().eq("addresses.phone", phone)]);

  if (results.some((r) => r.error)) {
    console.error("Guest order limit check failed:", results.find((r) => r.error).error);
    return "Guest checkout is unavailable right now. Please log in to place your order.";
  }
  return results.some((r) => r.count >= GUEST_COD_LIMIT)
    ? "Too many Cash on Delivery orders today. Please log in or pay online."
    : null;
}

function validateAddress(input) {
  const text = (key) => (typeof input?.[key] === "string" ? input[key].trim().slice(0, 200) : "");
  const address = {
    fullName: text("fullName"),
    phone: text("phone"),
    addressLine1: text("addressLine1"),
    addressLine2: text("addressLine2"),
    city: text("city"),
    state: text("state"),
    postalCode: text("postalCode"),
  };
  const valid =
    address.fullName.length >= 3 &&
    /^[6-9][0-9]{9}$/.test(address.phone) &&
    address.addressLine1 &&
    address.city &&
    address.state &&
    /^[0-9]{6}$/.test(address.postalCode);
  return valid ? address : null;
}

// Why the chosen method can't be used right now, or null if it can.
//
// "COD" and "PARTIAL" are both Cash on Delivery: when the admin asks for an
// advance (and it can be collected online) COD orders must be PARTIAL, otherwise
// they must be plain COD. The server decides, so the advance can't be skipped.
async function paymentMethodProblem(method) {
  if (!PAYMENT_METHODS.includes(method)) return "Please choose a payment method.";
  const onlineAvailable = isPayuConfigured() && (await isOnlinePaymentEnabled());

  if (method === "PAYU") {
    return onlineAvailable ? null : "Online payment is currently unavailable. Please choose Cash on Delivery.";
  }
  if (!(await isCodEnabled())) return "Cash on Delivery is currently unavailable. Please pay online instead.";

  const needsAdvance = onlineAvailable && (await isPartialPaymentEnabled());
  if (needsAdvance !== (method === "PARTIAL")) {
    return "Cash on Delivery terms have just changed. Please refresh the page and place the order again.";
  }
  return null;
}

async function sendOrderConfirmationEmail({ email, customerName, orderNumber, items, totalAmount }) {
  if (!email) return;
  try {
    await sendBrevoEmail({
      to: email,
      subject: `Order Confirmed — ${orderNumber}`,
      html: orderConfirmationEmailHtml({ orderNumber, customerName, items, totalAmount }),
    });
  } catch (e) {
    console.error("Order confirmation email failed:", e);
  }
}

export async function isPayuEnabled() {
  return isPayuConfigured();
}

async function resolveCoupon(supabase, code, subtotal) {
  if (!code) return { discountAmount: 0, couponCode: null };

  const { data: coupon } = await supabase
    .from("coupons")
    .select("*")
    // Escaped so "%" or "_" in a typed code can't match some other coupon.
    .ilike("code", String(code).replace(/[\\%_]/g, "\\$&"))
    .eq("is_active", true)
    .maybeSingle();

  if (!coupon) return { error: "Invalid or expired coupon code." };
  if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
    return { error: "This coupon has expired." };
  }
  if (subtotal < Number(coupon.min_purchase)) {
    return { error: `This coupon requires a minimum order of ₹${Number(coupon.min_purchase).toLocaleString("en-IN")}.` };
  }

  const discountAmount =
    coupon.type === "percent"
      ? Math.round((subtotal * Number(coupon.value)) / 100)
      : Number(coupon.value);

  return { discountAmount: Math.min(discountAmount, subtotal), couponCode: coupon.code };
}

export async function validateCoupon(code, subtotal) {
  const supabase = await createClient();
  const result = await resolveCoupon(supabase, code, subtotal);
  if (result.error) return { valid: false, error: result.error };
  return { valid: true, discountAmount: result.discountAmount };
}

export async function processCheckout(addressInput, cartItems, paymentMethod, couponCode) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Guests can order too; the email is all we have to reach them.
  const guestEmail = user ? null : validateEmail(addressInput?.email);
  if (!user && !guestEmail) {
    return { success: false, error: "Please enter a valid email address.", requiresEmail: true };
  }

  const problem = await paymentMethodProblem(paymentMethod);
  if (problem) return { success: false, error: problem };

  const shipTo = validateAddress(addressInput);
  if (!shipTo) return { success: false, error: "Please check your shipping address." };

  // Orders are written with the service-role client: customers can't insert
  // orders themselves, so totals and payment status can only come from here.
  const admin = createAdminClient();

  // 1. Prices and product details come from the database, not the browser.
  const priced = await priceCartItems(admin, cartItems);
  if (priced.error) return { success: false, error: priced.error };
  if (Object.keys(priced.priceUpdates).length) {
    return {
      success: false,
      error: "Some prices have changed. Your bag is updated — please check the total and place the order again.",
      priceUpdates: priced.priceUpdates,
    };
  }
  const items = priced.items;

  // 2. Totals
  const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);

  const { data: settingsRow } = await supabase.from("settings").select("shipping").eq("id", 1).maybeSingle();
  const shipping = settingsRow?.shipping || SHIPPING_DEFAULTS;

  const shippingCost = subtotal >= (shipping.free_threshold ?? SHIPPING_DEFAULTS.free_threshold)
    ? 0
    : shipping.flat_rate ?? SHIPPING_DEFAULTS.flat_rate;
  const codCost = hasCodCharge(paymentMethod) ? shipping.cod_charge ?? SHIPPING_DEFAULTS.cod_charge : 0;

  const couponResult = await resolveCoupon(supabase, couponCode, subtotal);
  if (couponResult.error) {
    return { success: false, error: couponResult.error };
  }
  const couponDiscount = couponResult.discountAmount || 0;

  // Automatic discount based on total cart quantity — always recomputed
  // server-side from the live rules, independent of any coupon code.
  const [quantityDiscountSettings, bundleSettings] = await Promise.all([getQuantityDiscountSettings(), getBundleSettings()]);
  const quantityDiscount = calculateQuantityDiscount(nonBundleCartQuantity(items), quantityDiscountSettings);
  const bundleDiscount = calculateBundleDiscount(items, bundleSettings);

  const discountAmount = couponDiscount + quantityDiscount + bundleDiscount;

  // Paying the full amount online earns an extra percentage off the goods.
  // Only that method gets it: COD and the COD advance are not prepaid.
  const prepaidDiscount =
    paymentMethod === "PAYU" ? calculatePrepaidDiscount(subtotal - discountAmount, await getPrepaidDiscountPercent()) : 0;

  const totalAmount = Math.max(0, subtotal + shippingCost + codCost - discountAmount - prepaidDiscount);

  const isOnline = paymentMethod !== "COD";
  const advanceAmount =
    paymentMethod === "PARTIAL" ? calculateAdvanceAmount(totalAmount, await getPartialPaymentPercent()) : 0;
  if (paymentMethod === "PARTIAL" && (advanceAmount < 1 || advanceAmount >= totalAmount)) {
    return { success: false, error: "Partial payment isn't available for this order amount." };
  }

  if (!user && paymentMethod === "COD") {
    const limited = await guestCodProblem(admin, guestEmail, shipTo.phone);
    if (limited) return { success: false, error: limited };
  }

  // 3. Save the shipping address (reuse existing latest address if present)
  const { data: existingAddress } = user
    ? await supabase
        .from("addresses")
        .select("id")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle()
    : { data: null };

  // A guest has no session for row level security to match, so their address
  // is written with the service-role client.
  const addressClient = user ? supabase : admin;
  const addressPayload = {
    user_id: user?.id ?? null,
    full_name: shipTo.fullName,
    phone: shipTo.phone,
    address_line_1: shipTo.addressLine1,
    address_line_2: shipTo.addressLine2 || null,
    city: shipTo.city,
    state: shipTo.state,
    postal_code: shipTo.postalCode,
    country: "India",
    is_default: Boolean(user),
  };

  let addressId;
  if (existingAddress) {
    await addressClient.from("addresses").update(addressPayload).eq("id", existingAddress.id);
    addressId = existingAddress.id;
  } else {
    const { data: newAddress, error: addressError } = await addressClient
      .from("addresses")
      .insert(addressPayload)
      .select("id")
      .single();
    if (addressError || !newAddress) {
      console.error("Save address failed:", addressError);
      return { success: false, error: "Failed to save address." };
    }
    addressId = newAddress.id;
  }

  // 4. Create the order
  const orderNumber = `SPK-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 1000)
    .toString()
    .padStart(3, "0")}`;
  const txnid = orderNumber.replace(/-/g, "");

  const { data: order, error: orderError } = await admin
    .from("orders")
    .insert({
      order_number: orderNumber,
      user_id: user?.id ?? null,
      // Only sent for guests, so signed-in orders don't depend on the column.
      ...(guestEmail ? { guest_email: guestEmail } : {}),
      address_id: addressId,
      subtotal,
      shipping_cost: shippingCost + codCost,
      discount_amount: discountAmount + prepaidDiscount,
      coupon_discount: couponDiscount,
      quantity_discount: quantityDiscount,
      bundle_discount: bundleDiscount,
      coupon_code: couponResult.couponCode || null,
      total_amount: totalAmount,
      payment_method: paymentMethod,
      payment_status: "pending",
      order_status: "pending",
      ...(isOnline ? { payu_txnid: txnid } : {}),
      // Only sent for partial orders, so other methods don't depend on the column.
      ...(advanceAmount ? { advance_amount: advanceAmount } : {}),
    })
    .select("id, order_number")
    .single();

  if (orderError || !order) {
    console.error("Create order failed:", orderError);
    return { success: false, error: "Failed to create order." };
  }

  const orderItems = items.map((item) => ({
    order_id: order.id,
    product_id: item.productId,
    variant_id: item.variantId,
    product_name: item.name,
    variant_name: item.variantName,
    color_hex: item.colorHex,
    price_at_purchase: item.price,
    quantity: item.quantity,
    line_total: item.price * item.quantity,
  }));

  const { error: itemsError } = await admin.from("order_items").insert(orderItems);
  if (itemsError) {
    console.error("Save order items failed:", itemsError);
    // Never leave an order without items behind.
    await admin.from("orders").delete().eq("id", order.id);
    return { success: false, error: "Failed to save order items." };
  }

  if (!user) {
    const jar = await cookies();
    jar.set(GUEST_ORDERS_COOKIE, cookieWithOrder(jar.get(GUEST_ORDERS_COOKIE)?.value, order.order_number), GUEST_ORDERS_COOKIE_OPTIONS);
  }

  // 5. Online (full or advance): hand over to PayU. Stock and the email follow
  // once the payment is confirmed (lib/payuFulfillment.js).
  if (isOnline) {
    try {
      const key = process.env.PAYU_MERCHANT_KEY;
      const salt = process.env.PAYU_MERCHANT_SALT;
      const amount = (advanceAmount || totalAmount).toFixed(2);
      const productinfo = advanceAmount ? "Sakpack Order Advance" : "Sakpack Order";
      const firstname = shipTo.fullName;
      const email = user?.email || guestEmail || "guest@sakpack.com";
      const phone = shipTo.phone;
      const callbackUrl = `${process.env.NEXT_PUBLIC_SITE_URL}/api/payu/callback`;

      const hash = generatePayuHash({ key, txnid, amount, productinfo, firstname, email }, salt);

      return {
        success: true,
        isPayu: true,
        payuActionUrl: getPayuActionUrl(),
        payuFields: {
          key,
          txnid,
          amount,
          productinfo,
          firstname,
          email,
          phone,
          surl: callbackUrl,
          furl: callbackUrl,
          hash,
        },
        orderId: order.id,
        orderNumber: order.order_number,
      };
    } catch (e) {
      console.error("PayU order creation failed:", e);
      return { success: false, error: "Failed to start online payment. Please try again." };
    }
  }

  // product_variants only has a public read RLS policy, so stock is updated
  // with the service-role client.
  await decrementStock(admin, items);

  await sendOrderConfirmationEmail({
    email: user?.email || guestEmail,
    customerName: shipTo.fullName,
    orderNumber: order.order_number,
    items: items.map((item) => ({ name: item.name, quantity: item.quantity, lineTotal: item.price * item.quantity })),
    totalAmount,
  });

  return {
    success: true,
    isPayu: false,
    orderId: order.id,
    orderNumber: order.order_number,
    ...(user ? {} : { guestToken: guestOrderToken(order.order_number) }),
  };
}

async function decrementStock(client, items) {
  for (const item of items) {
    if (!item.variantId) continue;
    const { data: variant } = await client
      .from("product_variants")
      .select("stock_quantity")
      .eq("id", item.variantId)
      .maybeSingle();
    if (variant) {
      await client
        .from("product_variants")
        .update({ stock_quantity: Math.max(0, variant.stock_quantity - item.quantity) })
        .eq("id", item.variantId);
    }
  }
}
