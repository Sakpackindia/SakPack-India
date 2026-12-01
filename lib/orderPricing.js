// Server-only. The cart lives in the browser, so nothing in it can be trusted
// for money: every line is rebuilt here from the database.

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_LINES = 50;
const MAX_QUANTITY = 100;

// Returns { items, priceUpdates } or { error }. `priceUpdates` maps variantId to
// the current price for lines whose cart price is out of date.
export async function priceCartItems(admin, cartItems) {
  if (!Array.isArray(cartItems) || cartItems.length === 0) return { error: "Your cart is empty." };
  const invalid = { error: "Your bag has an invalid item. Please remove it and add it again." };
  if (cartItems.length > MAX_LINES) return { error: "Too many items in one order." };

  for (const item of cartItems) {
    const quantity = item?.quantity;
    if (!UUID_PATTERN.test(String(item?.variantId)) || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
      return invalid;
    }
  }

  const ids = [...new Set(cartItems.map((item) => item.variantId))];
  const [variantResult, bundleResult] = await Promise.all([
    admin
      .from("product_variants")
      .select("id, product_id, variant_name, color, color_hex, price, is_active, products ( name, is_active )")
      .in("id", ids),
    admin.from("bundle_items").select("variant_id").eq("is_active", true).in("variant_id", ids),
  ]);
  if (variantResult.error) {
    console.error("Pricing cart failed:", variantResult.error);
    return { error: "Could not check prices. Please try again." };
  }

  const variants = new Map((variantResult.data || []).map((v) => [v.id, v]));
  const bundleEligible = new Set((bundleResult.data || []).map((row) => row.variant_id));
  const priceUpdates = {};
  const items = [];

  for (const item of cartItems) {
    const variant = variants.get(item.variantId);
    if (!variant || !variant.is_active || !variant.products?.is_active) {
      const name = typeof item.name === "string" ? item.name.slice(0, 100) : "An item";
      return { error: `"${name}" is no longer available. Please remove it from your bag.` };
    }
    const price = Number(variant.price);
    if (Number(item.price) !== price) priceUpdates[variant.id] = price;

    items.push({
      variantId: variant.id,
      productId: variant.product_id,
      name: variant.products.name,
      variantName: [variant.color, variant.variant_name].filter(Boolean).join(" / "),
      colorHex: variant.color_hex || null,
      price,
      quantity: item.quantity,
      // Bundle pricing only for products that are actually in the bundle.
      bundleGroupId:
        typeof item.bundleGroupId === "string" && bundleEligible.has(variant.id) ? item.bundleGroupId : undefined,
    });
  }

  return { items, priceUpdates };
}
