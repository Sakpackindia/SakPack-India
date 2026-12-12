import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { claimGuestOrders, isClaimLinkValid } from "@/lib/orderClaim";

// The emailed link. It does nothing unless opened while signed in to the same
// account that asked for it.
export async function GET(request) {
  const { pathname, search, searchParams } = request.nextUrl;
  const go = (path) => NextResponse.redirect(new URL(path, request.url));

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return go(`/login?redirect=${encodeURIComponent(pathname + search)}`);

  try {
    if (!isClaimLinkValid(user.id, user.email.toLowerCase(), searchParams.get("expires"), searchParams.get("sig"))) {
      return go("/account?claim=invalid");
    }
    const added = await claimGuestOrders(user.id, user.email);
    return go(`/account?claimed=${added}`);
  } catch (e) {
    console.error("Claiming guest orders failed:", e);
    return go("/account?claim=failed");
  }
}
