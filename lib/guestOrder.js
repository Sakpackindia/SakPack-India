// Server-only. A guest has no account to prove an order is theirs, and order
// numbers are guessable, so the status page asks for this signature as well.
import { createHmac, timingSafeEqual } from "crypto";

export function guestOrderToken(orderNumber) {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  return createHmac("sha256", secret).update(`guest-order:${orderNumber}`).digest("base64url");
}

export function isGuestOrderToken(orderNumber, token) {
  if (typeof orderNumber !== "string" || typeof token !== "string") return false;
  const expected = Buffer.from(guestOrderToken(orderNumber));
  const given = Buffer.from(token);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

// The browser that placed a guest order remembers it in a signed, httpOnly
// cookie, so logging in there later can add the order without an email step.
export const GUEST_ORDERS_COOKIE = "guest_orders";
export const GUEST_ORDERS_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 90,
};

// Only entries whose signature checks out.
export function ordersFromCookie(value) {
  return String(value || "")
    .split("~")
    .map((entry) => entry.split(":"))
    .filter(([orderNumber, token]) => orderNumber && token && isGuestOrderToken(orderNumber, token))
    .map(([orderNumber]) => orderNumber);
}

export function cookieWithOrder(value, orderNumber) {
  return [...ordersFromCookie(value), orderNumber]
    .slice(-10)
    .map((number) => `${number}:${guestOrderToken(number)}`)
    .join("~");
}
