// Server-only. Moves guest orders into an account, but only after the person
// proves they can read that email: sign-up doesn't verify it, so a matching
// address alone would hand a stranger someone else's orders and address.
import { createHmac, timingSafeEqual } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";

export const CLAIM_LINK_MINUTES = 30;

function sign(userId, email, expires) {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  return createHmac("sha256", secret).update(`claim-orders:${userId}:${email}:${expires}`).digest("base64url");
}

export function claimLinkQuery(userId, email) {
  const expires = Date.now() + CLAIM_LINK_MINUTES * 60 * 1000;
  return new URLSearchParams({ expires: String(expires), sig: sign(userId, email, expires) }).toString();
}

export function isClaimLinkValid(userId, email, expires, signature) {
  if (!expires || !signature || !(Number(expires) > Date.now())) return false;
  const expected = Buffer.from(sign(userId, email, Number(expires)));
  const given = Buffer.from(signature);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function countGuestOrders(email) {
  const { count, error } = await createAdminClient()
    .from("orders")
    .select("id", { count: "exact", head: true })
    .is("user_id", null)
    .eq("guest_email", email.toLowerCase());
  if (error) console.error("Counting guest orders failed:", error);
  return count || 0;
}

// Call only with proof that these orders are this person's: a valid emailed link
// (all of them), or the cookie of the browser that placed them (`orderNumbers`).
// Returns how many orders were added.
export async function claimGuestOrders(userId, email, orderNumbers) {
  if (orderNumbers && !orderNumbers.length) return 0;

  const admin = createAdminClient();
  let query = admin
    .from("orders")
    .update({ user_id: userId })
    .is("user_id", null)
    .eq("guest_email", email.toLowerCase());
  if (orderNumbers) query = query.in("order_number", orderNumbers);
  const { data: orders, error } = await query.select("id, address_id");
  if (error) throw error;

  // The order page reads the address under row level security, so it moves too.
  const addressIds = (orders || []).map((o) => o.address_id).filter(Boolean);
  if (addressIds.length) {
    const { error: addressError } = await admin
      .from("addresses")
      .update({ user_id: userId })
      .is("user_id", null)
      .in("id", addressIds);
    if (addressError) console.error("Moving guest addresses failed:", addressError);
  }
  return orders?.length || 0;
}
