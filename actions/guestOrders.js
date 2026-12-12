"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendBrevoEmail, claimOrdersEmailHtml } from "@/lib/brevo";
import { CLAIM_LINK_MINUTES, claimLinkQuery, countGuestOrders } from "@/lib/orderClaim";

// Stops the button being used to fill an inbox.
const RESEND_GAP_MS = 2 * 60 * 1000;

export async function sendOrderClaimEmail() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return { error: "Please log in again." };

  try {
    const email = user.email.toLowerCase();
    if (!(await countGuestOrders(email))) return { error: "There are no guest orders to add." };

    // signup_otps doubles as the "last sent" record: this email already has an
    // account, so it can't be in the middle of signing up.
    const admin = createAdminClient();
    const { data: last } = await admin.from("signup_otps").select("expires_at").eq("email", email).maybeSingle();
    if (last && new Date(last.expires_at).getTime() > Date.now()) {
      return { error: "We've just sent the link. Check your inbox, or try again in 2 minutes." };
    }
    const { error: saveError } = await admin
      .from("signup_otps")
      .upsert({ email, otp: crypto.randomUUID(), expires_at: new Date(Date.now() + RESEND_GAP_MS).toISOString() }, { onConflict: "email" });
    if (saveError) throw saveError;

    const link = `${process.env.NEXT_PUBLIC_SITE_URL}/api/claim-orders?${claimLinkQuery(user.id, email)}`;
    const result = await sendBrevoEmail({
      to: email,
      subject: "Add your orders to your Sakpack India account",
      html: claimOrdersEmailHtml(link, CLAIM_LINK_MINUTES),
    });
    if (result.error) return { error: "Couldn't send the email. Please try again." };
    return { success: true };
  } catch (e) {
    console.error("Sending order claim link failed:", e);
    return { error: "Couldn't send the email. Please try again." };
  }
}
